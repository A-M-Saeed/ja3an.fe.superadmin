import { InjectionToken, inject } from '@angular/core'
import { USE_MOCKS } from '@core/mocks/use-mocks'

/**
 * True when the data quality page runs against the mock. Imports neither
 * implementation. Specs override it.
 */
export const DATA_QUALITY_MOCK_ACTIVE = new InjectionToken<boolean>(
  'DataQualitySimulated',
  { providedIn: 'root', factory: () => inject(USE_MOCKS) }
)
