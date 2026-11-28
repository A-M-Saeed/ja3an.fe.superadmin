import {
  DestroyRef,
  EnvironmentProviders,
  Injector,
  effect,
  inject,
  provideEnvironmentInitializer,
  untracked
} from '@angular/core'
import { Subscription } from 'rxjs'
import { NOTIFICATIONS_REALTIME } from '../notifications/notifications-realtime'
import { NotificationsStore } from '../notifications/notifications.store'
import { AuthService } from './auth.service'

/**
 * Restores the session from the `sa_*` keys at startup. While a session
 * exists it keeps the notifications store alive and runs the notifications
 * realtime source (restarted when the user id changes); logout stops it (the
 * store resets itself when the user id goes away).
 */
export function provideAuth(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const auth = inject(AuthService)
    const injector = inject(Injector)
    let realtimeStarted = false

    let pingSub: Subscription | null = null

    const stopRealtime = (): void => {
      pingSub?.unsubscribe()
      pingSub = null
      if (!realtimeStarted) return
      realtimeStarted = false
      untracked(() => injector.get(NOTIFICATIONS_REALTIME).stop())
    }

    auth.restoreSession()
    effect(() => {
      const signedIn = auth.isAuthenticated()
      const userId = auth.userId()
      if (signedIn && userId) {
        untracked(() => {
          const store = injector.get(NotificationsStore)
          const realtime = injector.get(NOTIFICATIONS_REALTIME)
          // Any inbox change refreshes the badge and the latest list (the
          // store coalesces, so the real service's own refresh is harmless).
          pingSub?.unsubscribe()
          pingSub = realtime.ping$.subscribe(() => store.refresh())
          realtimeStarted = true
          realtime.start()
        })
      } else {
        stopRealtime()
      }
    })

    const ended = auth.sessionEnded$.subscribe(stopRealtime)
    inject(DestroyRef).onDestroy(() => {
      ended.unsubscribe()
      pingSub?.unsubscribe()
      pingSub = null
    })
  })
}
