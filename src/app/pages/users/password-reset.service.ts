import { Injectable, computed, inject, signal } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import { firstValueFrom } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { resolveErrorKey } from '@shared/components/error-key'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { USER_ACCOUNTS_API } from './user-accounts-api'

export type PasswordResetOutcome = 'done' | 'cancelled' | 'failed'

/**
 * Reset password for an owner, restaurant staff or a platform user: confirm, call, then a
 * success or failure toast. The backend sends an email link (never a
 * temporary password). `busy` is true while a call is in flight so a Reset button
 * can be disabled. Each user is independent: two rows can be in flight at once.
 */
@Injectable({ providedIn: 'root' })
export class PasswordResetService {
  private readonly api = inject(USER_ACCOUNTS_API)
  private readonly confirmDialog = inject(ConfirmService)
  private readonly toaster = inject(ToasterService)
  private readonly transloco = inject(TranslocoService)

  private readonly _inFlightIds = signal<readonly string[]>([])
  /** Every user whose reset call is running (rows are independent). */
  readonly inFlightIds = this._inFlightIds.asReadonly()
  /** The first user whose reset is running, or `null`. */
  readonly inFlightId = computed(() => this._inFlightIds()[0] ?? null)
  readonly busy = computed(() => this._inFlightIds().length > 0)
  private readonly confirming = new Set<string>()

  /** True while this user's own reset (confirm or call) is running. */
  isInFlight(id: string): boolean {
    return this._inFlightIds().includes(id) || this.confirming.has(id)
  }

  async reset(id: string, name: string): Promise<PasswordResetOutcome> {
    if (this.isInFlight(id)) return 'cancelled'
    this.confirming.add(id)
    let accepted: boolean
    try {
      accepted = await this.confirmDialog.confirm({
        header: 'USERS.resetPassword.title',
        message: 'USERS.resetPassword.confirm',
        params: { name },
        acceptLabel: 'USERS.resetPassword.action'
      })
    } finally {
      this.confirming.delete(id)
    }
    if (!accepted) return 'cancelled'
    this._inFlightIds.update((ids) => [...ids, id])
    try {
      await firstValueFrom(this.api.resetPassword(id))
      this.toaster.success('USERS.resetPassword.success')
      return 'done'
    } catch (e) {
      this.toaster.error(resolveErrorKey(this.transloco, toApiError(e).code))
      return 'failed'
    } finally {
      this._inFlightIds.update((ids) => ids.filter((x) => x !== id))
    }
  }
}
