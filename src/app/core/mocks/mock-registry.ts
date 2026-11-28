import { Injector, inject } from '@angular/core'
import type { AuthApi } from '../auth/auth-api.types'
import type { NotificationsApi } from '../notifications/notifications-api.types'

/**
 * The only door to the mock dev tools and the mock auth service. Production
 * code reaches it from the header component, `app.config.ts` and the
 * `AUTH_API` token. The `dev` and `production` builds replace this file with
 * `mock-registry.noop.ts` (angular.json fileReplacements).
 */

/** Call from an app initializer (injection context), only when `environment.useMocks`. */
export async function installMockDevTools(): Promise<void> {
  const injector = inject(Injector)
  const { installMockDevTools: install } =
    await import('./dev/install-mock-dev-tools')
  install(injector)
}

/** Resolves the mock admin switch component class, or `null` when absent. */
export async function loadMockAdminSwitch(): Promise<unknown | null> {
  // Stub until FE-T305 adds core/mocks/dev/mock-admin-switch/.
  return null
}

/** Resolves the mock auth service, or `null` when mocks are not built in. */
export async function loadMockAuthApi(
  injector: Injector
): Promise<AuthApi | null> {
  const { AuthMockService } = await import('../auth/mock/auth-mock.service')
  return injector.get(AuthMockService)
}

/** Resolves the mock notifications service, or `null` when mocks are not built in. */
export async function loadMockNotificationsApi(
  injector: Injector
): Promise<NotificationsApi | null> {
  const { NotificationsMockService } =
    await import('../notifications/mock/notifications-mock.service')
  return injector.get(NotificationsMockService)
}
