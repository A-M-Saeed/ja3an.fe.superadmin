import { inject } from '@angular/core'
import { CanActivateFn, Router } from '@angular/router'
import { AuthService } from '../auth.service'
import { isPlatformUser } from '../roles'

/**
 * A platform role must be present, else the user is signed out and sent to the
 * login page with the staff-only message. Client check only; the backend
 * enforces access.
 */
export const platformGuard: CanActivateFn = () => {
  const auth = inject(AuthService)
  if (isPlatformUser(auth.roles())) return true
  auth.denyNonPlatform()
  return inject(Router).createUrlTree(['/login'])
}
