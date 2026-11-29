import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the users page runs against the mock. Imports neither
 * implementation. Specs override it.
 */
export const USERS_MOCK_ACTIVE = new InjectionToken<boolean>('UsersSimulated', {
  providedIn: 'root',
  factory: () => inject(USE_MOCKS)
})
