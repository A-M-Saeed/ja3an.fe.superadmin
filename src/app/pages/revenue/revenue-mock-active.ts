import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the revenue page runs against the mock. Imports neither
 * implementation. Specs override it.
 */
export const REVENUE_MOCK_ACTIVE = new InjectionToken<boolean>(
  'RevenueSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
