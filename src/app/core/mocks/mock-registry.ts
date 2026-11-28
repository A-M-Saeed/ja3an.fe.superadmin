import { Injector, inject } from '@angular/core'

/**
 * The only door to the mock dev tools. Production code reaches it from the
 * header component and `app.config.ts` only. The `dev` and `production` builds
 * replace this file with `mock-registry.noop.ts` (angular.json fileReplacements).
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
