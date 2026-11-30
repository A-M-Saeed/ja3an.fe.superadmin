import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockRevenueApi } from '@core/mocks/mock-registry'
import {
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueApi,
  RevenueDataQuality,
  RevenueQuery,
  RevenueSeries,
  RevenueSummary
} from './revenue-api.types'
import { RevenueHttpService } from './revenue-http.service'
import { REVENUE_MOCK_ACTIVE } from './revenue-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyRevenueApi implements RevenueApi {
  private readonly api$: Observable<RevenueApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockRevenueApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getSummary(query: RevenueQuery): Observable<RevenueSummary> {
    return this.api$.pipe(switchMap((api) => api.getSummary(query)))
  }

  getSeries(query: RevenueQuery): Observable<RevenueSeries> {
    return this.api$.pipe(switchMap((api) => api.getSeries(query)))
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

export const REVENUE_API = new InjectionToken<RevenueApi>('REVENUE_API', {
  providedIn: 'root',
  factory: () =>
    inject(REVENUE_MOCK_ACTIVE)
      ? new LazyRevenueApi(inject(Injector))
      : inject(RevenueHttpService)
})
