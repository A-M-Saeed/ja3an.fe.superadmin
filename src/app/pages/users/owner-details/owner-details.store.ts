import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import { Subscription } from 'rxjs'
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from '@core/http/api-paging'
import { connectResource, createResource } from '@shared/models/resource'
import { USER_ACCOUNTS_API } from '../user-accounts-api'
import { OwnerDetails, USER_ACCOUNT_ERROR } from '../user-accounts-api.types'
import { USERS_API } from '../users-api'
import { UsersPage, UsersQuery } from '../users-api.types'

/**
 * One owner and the staff working under him. The owner (name, roles, the
 * restaurants he owns) and the staff table load, fail and retry on their own.
 * Bind it with `load(id)` from the route param.
 */
@Injectable()
export class OwnerDetailsStore {
  private readonly accounts = inject(USER_ACCOUNTS_API)
  private readonly users = inject(USERS_API)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _ownerId = signal<string | null>(null)
  private readonly _pageNumber = signal(1)
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE)
  private ownerSub: Subscription | null = null
  private staffSub: Subscription | null = null

  readonly ownerId = this._ownerId.asReadonly()
  readonly owner = createResource<OwnerDetails>()
  readonly staff = createResource<UsersPage>()
  readonly pageNumber = this._pageNumber.asReadonly()
  readonly pageSize = this._pageSize.asReadonly()

  readonly notFound = computed(
    () =>
      this.owner().status === 'error' &&
      this.owner().errorCode === USER_ACCOUNT_ERROR.notFound
  )
  readonly ownerFailed = computed(
    () => this.owner().status === 'error' && !this.notFound()
  )
  readonly staffRows = computed(() => this.staff().data?.items ?? [])
  readonly staffTotal = computed(() => this.staff().data?.totalCount ?? 0)

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.ownerSub?.unsubscribe()
      this.staffSub?.unsubscribe()
    })
  }

  /** Binds the store to an owner and loads it; the same id is a no-op. */
  load(id: string): void {
    if (id === this._ownerId()) return
    this._ownerId.set(id)
    this._pageNumber.set(1)
    this.owner.set({ status: 'idle', data: null, errorCode: null })
    this.staff.set({ status: 'idle', data: null, errorCode: null })
    this.loadOwner()
    this.loadStaff()
  }

  retryOwner(): void {
    this.loadOwner()
  }

  retryStaff(): void {
    this.loadStaff()
  }

  setPage(pageNumber: number): void {
    const next = Math.max(1, Math.floor(pageNumber) || 1)
    if (next === this._pageNumber()) return
    this._pageNumber.set(next)
    this.loadStaff()
  }

  /** Only 10, 20 or 50; a change goes back to page 1. */
  setPageSize(size: number): void {
    if (!PAGE_SIZES.includes(size as 10) || size === this._pageSize()) return
    this._pageSize.set(size)
    this._pageNumber.set(1)
    this.loadStaff()
  }

  private loadOwner(): void {
    const id = this._ownerId()
    if (!id) return
    this.ownerSub = connectResource(this.owner, this.accounts.getOwner(id))
  }

  private loadStaff(): void {
    const id = this._ownerId()
    if (!id) return
    const query: UsersQuery = {
      userType: 'RestaurantStaff',
      ownerId: id,
      pageNumber: this._pageNumber(),
      pageSize: this._pageSize()
    }
    this.staffSub = connectResource(this.staff, this.users.search(query))
  }
}
