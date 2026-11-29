import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the restaurants sales page runs against the mock. Imports neither
 * implementation. Specs override it.
 */
export const RESTAURANTS_SALES_MOCK_ACTIVE = new InjectionToken<boolean>(
  'RestaurantsSalesSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
