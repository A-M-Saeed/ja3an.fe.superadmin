import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockDataQualityApi } from '@core/mocks/mock-registry'
import type { RevenueQuery } from '../revenue/revenue-api.types'
import {
  DataQualityApi,
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueDataQuality
} from './data-quality-api.types'
import { DataQualityHttpService } from './data-quality-http.service'
import { DATA_QUALITY_MOCK_ACTIVE } from './data-quality-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyDataQualityApi implements DataQualityApi {
  private readonly api$: Observable<DataQualityApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockDataQualityApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality> {
    return this.api$.pipe(switchMap((api) => api.getDataQuality(query)))
  }

  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage> {
    return this.api$.pipe(
      switchMap((api) => api.getDataQualityItems(code, query))
    )
  }
}

export const DATA_QUALITY_API = new InjectionToken<DataQualityApi>(
  'DATA_QUALITY_API',
  {
    providedIn: 'root',
    factory: () =>
      inject(DATA_QUALITY_MOCK_ACTIVE)
        ? new LazyDataQualityApi(inject(Injector))
        : inject(DataQualityHttpService)
  }
)
