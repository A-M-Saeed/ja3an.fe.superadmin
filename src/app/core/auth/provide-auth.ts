import {
  EnvironmentProviders,
  Injector,
  effect,
  inject,
  provideEnvironmentInitializer,
  untracked
} from '@angular/core'
import { NotificationsStore } from '../notifications/notifications.store'
import { AuthService } from './auth.service'

/**
 * Restores the session from the `sa_*` keys at startup and keeps the
 * notifications store alive while a session exists (it resets and refreshes
 * itself when the signed-in user changes). Realtime is added elsewhere.
 */
export function provideAuth(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const auth = inject(AuthService)
    const injector = inject(Injector)
    auth.restoreSession()
    effect(() => {
      if (auth.isAuthenticated()) {
        untracked(() => injector.get(NotificationsStore))
      }
    })
  })
}
