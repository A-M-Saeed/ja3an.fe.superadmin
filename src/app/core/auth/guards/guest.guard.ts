import { inject } from '@angular/core'
import { CanActivateFn, Router } from '@angular/router'
import { AuthService } from '../auth.service'
import { sanitizeReturnUrl } from '../safe-return-url'

/** Signed in: leave the login page for the safe `returnUrl` or `/revenue`. */
export const guestGuard: CanActivateFn = (route) => {
  if (!inject(AuthService).isAuthenticated()) return true
  const router = inject(Router)
  return router.parseUrl(
    sanitizeReturnUrl(route.queryParamMap.get('returnUrl'))
  )
}
