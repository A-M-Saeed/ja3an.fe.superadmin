import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockRestaurantsApi } from '@core/mocks/mock-registry'
import { RestaurantDetails } from './restaurant-details.types'
import { Financials } from './restaurant-financials.types'
import {
  RestaurantsApi,
  RestaurantsPage,
  RestaurantsQuery
} from './restaurants-api.types'
import { RestaurantsHttpService } from './restaurants-http.service'
import { RESTAURANTS_MOCK_ACTIVE } from './restaurants-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyRestaurantsApi implements RestaurantsApi {
  private readonly api$: Observable<RestaurantsApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockRestaurantsApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getList(query: RestaurantsQuery): Observable<RestaurantsPage> {
    return this.api$.pipe(switchMap((api) => api.getList(query)))
  }

  getDetails(id: string): Observable<RestaurantDetails> {
    return this.api$.pipe(switchMap((api) => api.getDetails(id)))
  }

  getFinancials(
    id: string,
    fromDay: string,
    toDay: string
  ): Observable<Financials> {
    return this.api$.pipe(
      switchMap((api) => api.getFinancials(id, fromDay, toDay))
    )
  }
}

export const RESTAURANTS_API = new InjectionToken<RestaurantsApi>(
  'RESTAURANTS_API',
  {
    providedIn: 'root',
    factory: () =>
      inject(RESTAURANTS_MOCK_ACTIVE)
        ? new LazyRestaurantsApi(inject(Injector))
        : inject(RestaurantsHttpService)
  }
)
