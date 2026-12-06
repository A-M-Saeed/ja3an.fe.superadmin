import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the support requests pages run against the mock. Imports neither
 * implementation. Specs override it.
 */
export const GRANTS_MOCK_ACTIVE = new InjectionToken<boolean>(
  'GrantsSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
