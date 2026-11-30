import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the restaurants revenue page runs against the mock. Imports
 * neither implementation. Specs override it.
 */
export const RESTAURANTS_REVENUE_MOCK_ACTIVE = new InjectionToken<boolean>(
  'RestaurantsRevenueSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
