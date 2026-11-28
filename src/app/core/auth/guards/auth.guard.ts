import { inject } from '@angular/core'
import { CanMatchFn, Router } from '@angular/router'
import { AuthService } from '../auth.service'

/** Not signed in: go to `/login` and remember where the user wanted to go. */
export const authGuard: CanMatchFn = (_route, segments) => {
  if (inject(AuthService).isAuthenticated()) return true
  const router = inject(Router)
  const target =
    router.getCurrentNavigation()?.extractedUrl.toString() ??
    '/' + segments.map((s) => s.path).join('/')
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: target }
  })
}
