import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockRestaurantsRevenueApi } from '@core/mocks/mock-registry'
import {
  DashboardQuery,
  HeatmapResult,
  OperationsResult,
  OverviewResult,
  RestaurantsRankingResult,
  RestaurantsRevenueApi,
  TopItemsResult
} from './restaurants-revenue-api.types'
import { RestaurantsRevenueHttpService } from './restaurants-revenue-http.service'
import { RESTAURANTS_REVENUE_MOCK_ACTIVE } from './restaurants-revenue-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyRestaurantsRevenueApi implements RestaurantsRevenueApi {
  private readonly api$: Observable<RestaurantsRevenueApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockRestaurantsRevenueApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getOverview(query: DashboardQuery): Observable<OverviewResult> {
    return this.api$.pipe(switchMap((api) => api.getOverview(query)))
  }

  getOperations(query: DashboardQuery): Observable<OperationsResult> {
    return this.api$.pipe(switchMap((api) => api.getOperations(query)))
  }

  getHeatmap(query: DashboardQuery): Observable<HeatmapResult> {
    return this.api$.pipe(switchMap((api) => api.getHeatmap(query)))
  }

  getTopItems(query: DashboardQuery): Observable<TopItemsResult> {
    return this.api$.pipe(switchMap((api) => api.getTopItems(query)))
  }

  getRestaurantsRanking(
    query: DashboardQuery
  ): Observable<RestaurantsRankingResult> {
    return this.api$.pipe(switchMap((api) => api.getRestaurantsRanking(query)))
  }
}

export const RESTAURANTS_REVENUE_API =
  new InjectionToken<RestaurantsRevenueApi>('RESTAURANTS_REVENUE_API', {
    providedIn: 'root',
    factory: () =>
      inject(RESTAURANTS_REVENUE_MOCK_ACTIVE)
        ? new LazyRestaurantsRevenueApi(inject(Injector))
        : inject(RestaurantsRevenueHttpService)
  })
