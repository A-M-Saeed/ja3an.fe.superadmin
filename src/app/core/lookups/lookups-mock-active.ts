import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the lookups run against the mock. Imports neither
 * implementation. Specs override it.
 */
export const LOOKUPS_MOCK_ACTIVE = new InjectionToken<boolean>(
  'LookupsSimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
