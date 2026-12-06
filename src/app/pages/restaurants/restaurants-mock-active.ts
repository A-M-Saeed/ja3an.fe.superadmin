import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the restaurants directory runs against the mock. Imports neither
 * implementation. Specs override it.
 */
export const RESTAURANTS_MOCK_ACTIVE = new InjectionToken<boolean>(
  'RestaurantsSimulated',
  {
    providedIn: 'root',
    factory: () => inject(USE_MOCKS)
  }
)
