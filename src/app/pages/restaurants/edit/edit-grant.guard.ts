import { inject } from '@angular/core'
import { CanActivateFn, Router, UrlTree } from '@angular/router'
import { catchError, map, of } from 'rxjs'
import { ServerClock } from '@core/time/server-clock.service'
import { ToasterService } from '@shared/services/toaster.service'
import { isExpired } from '@pages/support-requests/grant-rules'
import { GRANTS_API } from '@pages/support-requests/support-requests-api'

/**
 * Allows `/restaurants/:restaurantId/edit/:grantId` only when the grant is
 * InProgress, the caller is the holder (`permissions.canContinue`), it is not expired
 * by the SERVER clock and `grant.restaurant.id === :restaurantId`.
 *
 * Otherwise it redirects to the read-only details of the grant's restaurant
 * (`/restaurants/:id`, or `/support-requests` when the grant is missing or
 * cannot be loaded). The reason is a warning toast through `ToasterService`
 * (the root `p-toast` outlets live outside the router, so it survives the
 * redirect); the keys are `RESTAURANTS.edit.guard.*`.
 */
export const editGrantGuard: CanActivateFn = (route) => {
  const router = inject(Router)
  const toaster = inject(ToasterService)
  const clock = inject(ServerClock)
  const restaurantId = route.paramMap.get('restaurantId')
  const grantId = route.paramMap.get('grantId')

  const deny = (reason: string, restaurant: string | null): UrlTree => {
    toaster.warning(`RESTAURANTS.edit.guard.${reason}`)
    return router.createUrlTree(
      restaurant ? ['/restaurants', restaurant] : ['/support-requests']
    )
  }

  if (!restaurantId || !grantId) return deny('unavailable', null)

  return inject(GRANTS_API)
    .getGrant(grantId)
    .pipe(
      map((grant) => {
        clock.sync(grant.serverNow)
        const own = grant.restaurant?.id ?? null
        if (own !== restaurantId) return deny('restaurantMismatch', own)
        if (isExpired(grant, clock.nowMs())) return deny('expired', own)
        if (grant.status !== 'InProgress') return deny('notInProgress', own)
        if (!grant.permissions.canContinue) return deny('notHolder', own)
        return true
      }),
      catchError(() => of(deny('unavailable', null)))
    )
}
