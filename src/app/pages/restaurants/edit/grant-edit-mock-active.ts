import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the grant edit calls run against the mock. Imports neither
 * implementation. Specs override it.
 */
export const GRANT_EDIT_MOCK_ACTIVE = new InjectionToken<boolean>(
  'GrantEditSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
