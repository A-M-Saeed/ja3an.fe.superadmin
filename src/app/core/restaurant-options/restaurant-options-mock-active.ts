import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the restaurant options run against the mock. Imports neither
 * implementation. Specs override it.
 */
export const RESTAURANT_OPTIONS_MOCK_ACTIVE = new InjectionToken<boolean>(
  'RestaurantOptionsSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
