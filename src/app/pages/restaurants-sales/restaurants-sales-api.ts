import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockRestaurantsSalesApi } from '@core/mocks/mock-registry'
import {
  RestaurantsSalesApi,
  SalesRequest,
  SalesResult
} from './restaurants-sales-api.types'
import { SalesDashboardHttpService } from './restaurants-sales-http.service'
import { RESTAURANTS_SALES_MOCK_ACTIVE } from './restaurants-sales-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyRestaurantsSalesApi implements RestaurantsSalesApi {
  private readonly api$: Observable<RestaurantsSalesApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockRestaurantsSalesApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getSales(request: SalesRequest): Observable<SalesResult> {
    return this.api$.pipe(switchMap((api) => api.getSales(request)))
  }
}

export const RESTAURANTS_SALES_API = new InjectionToken<RestaurantsSalesApi>(
  'RESTAURANTS_SALES_API',
  {
    providedIn: 'root',
    factory: () =>
      inject(RESTAURANTS_SALES_MOCK_ACTIVE)
        ? new LazyRestaurantsSalesApi(inject(Injector))
        : inject(SalesDashboardHttpService)
  }
)
