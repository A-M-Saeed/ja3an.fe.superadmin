import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '../mocks/use-mocks'

/**
 * True when auth runs against the mock. Imports neither implementation, so
 * eager code can read it. Specs override it.
 */
export const AUTH_MOCK_ACTIVE = new InjectionToken<boolean>(
  'AUTH_MOCK_ACTIVE',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
