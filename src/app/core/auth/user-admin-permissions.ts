import { Injectable, computed, inject } from '@angular/core'
import { AuthService } from './auth.service'
import {
  ResetTargetKind,
  canChangePlatformRoles,
  resetPasswordDecision
} from './user-admin-rules'

/**
 * The one place the pages ask "may the signed-in admin do this?". The rules
 * live in `user-admin-rules` (shared with the mock); this only feeds them
 * the current session.
 */
@Injectable({ providedIn: 'root' })
export class UserAdminPermissions {
  private readonly auth = inject(AuthService)

  /** Shows the role select on the platform staff page. */
  readonly canChangeRoles = computed(() =>
    canChangePlatformRoles(this.auth.permissions())
  )

  canResetPassword(targetId: string, targetKind: ResetTargetKind): boolean {
    return (
      resetPasswordDecision({
        actorId: this.auth.userId(),
        actorRoles: this.auth.roles(),
        targetId,
        targetKind
      }) === 'allowed'
    )
  }

  isSelf(userId: string): boolean {
    return !!userId && this.auth.userId() === userId
  }
}
