import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import { Subscription, firstValueFrom } from 'rxjs'
import type { PlatformRole } from '@core/auth/roles'
import { toApiError } from '@core/http/api-error'
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from '@core/http/api-paging'
import { resolveErrorKey } from '@shared/components/error-key'
import { connectResource, createResource } from '@shared/models/resource'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { USER_ACCOUNTS_API } from '../users/user-accounts-api'
import { USERS_API } from '../users/users-api'
import { UsersPage, UsersQuery } from '../users/users-api.types'

export type RoleChangeOutcome = 'done' | 'cancelled' | 'failed'

/**
 * Platform staff (SystemOwner, SystemAdmin, SystemSupport): the paged list
 * and the role change (confirm, call, toast, reload). Password reset lives in
 * the shared `PasswordResetService`.
 */
@Injectable()
export class PlatformStaffStore {
  private readonly users = inject(USERS_API)
  private readonly accounts = inject(USER_ACCOUNTS_API)
  private readonly confirmDialog = inject(ConfirmService)
  private readonly toaster = inject(ToasterService)
  private readonly transloco = inject(TranslocoService)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _pageNumber = signal(1)
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE)
  private readonly _roleBusyId = signal<string | null>(null)
  private tableSub: Subscription | null = null

  readonly table = createResource<UsersPage>()
  readonly pageNumber = this._pageNumber.asReadonly()
  readonly pageSize = this._pageSize.asReadonly()
  /** The user whose role change is in flight, or `null`. */
  readonly roleBusyId = this._roleBusyId.asReadonly()
  readonly rows = computed(() => this.table().data?.items ?? [])
  readonly totalCount = computed(() => this.table().data?.totalCount ?? 0)

  constructor() {
    this.destroyRef.onDestroy(() => this.tableSub?.unsubscribe())
    this.load()
  }

  retry(): void {
    this.load()
  }

  setPage(pageNumber: number): void {
    const next = Math.max(1, Math.floor(pageNumber) || 1)
    if (next === this._pageNumber()) return
    this._pageNumber.set(next)
    this.load()
  }

  /** Only 10, 20 or 50; a change goes back to page 1. */
  setPageSize(size: number): void {
    if (!PAGE_SIZES.includes(size as 10) || size === this._pageSize()) return
    this._pageSize.set(size)
    this._pageNumber.set(1)
    this.load()
  }

  /**
   * Asks to confirm, then changes the role. A failure (own role, last
   * SystemOwner, no permission) shows its message and reloads the list so the
   * select shows the real role again.
   */
  async changeRole(
    id: string,
    name: string,
    role: PlatformRole,
    roleLabel: string
  ): Promise<RoleChangeOutcome> {
    if (this._roleBusyId() !== null) return 'cancelled'
    const accepted = await this.confirmDialog.confirm({
      header: 'USERS.platformStaff.changeRoleTitle',
      message: 'USERS.platformStaff.changeRoleConfirm',
      params: { name, role: roleLabel }
    })
    if (!accepted) return 'cancelled'
    this._roleBusyId.set(id)
    try {
      await firstValueFrom(this.accounts.changePlatformRole(id, role))
      this.toaster.success('USERS.platformStaff.roleChanged')
      return 'done'
    } catch (e) {
      this.toaster.error(resolveErrorKey(this.transloco, toApiError(e).code))
      return 'failed'
    } finally {
      this._roleBusyId.set(null)
      this.load()
    }
  }

  private load(): void {
    const query: UsersQuery = {
      userType: 'PlatformUser',
      pageNumber: this._pageNumber(),
      pageSize: this._pageSize()
    }
    this.tableSub = connectResource(this.table, this.users.search(query))
  }
}
