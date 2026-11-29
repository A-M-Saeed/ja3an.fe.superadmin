import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockRestaurantOptionsApi } from '@core/mocks/mock-registry'
import {
  BranchOption,
  RestaurantOption,
  RestaurantOptionsApi
} from './restaurant-options-api.types'
import { RestaurantOptionsHttpService } from './restaurant-options-http.service'
import { RESTAURANT_OPTIONS_MOCK_ACTIVE } from './restaurant-options-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyRestaurantOptionsApi implements RestaurantOptionsApi {
  private readonly api$: Observable<RestaurantOptionsApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockRestaurantOptionsApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getOptions(): Observable<RestaurantOption[]> {
    return this.api$.pipe(switchMap((api) => api.getOptions()))
  }

  getBranches(restaurantId: string): Observable<BranchOption[]> {
    return this.api$.pipe(switchMap((api) => api.getBranches(restaurantId)))
  }
}

/** Picks the mock (lazy, through the registry) or the HTTP service by flag. */
export function createRestaurantOptionsApi(): RestaurantOptionsApi {
  return inject(RESTAURANT_OPTIONS_MOCK_ACTIVE)
    ? new LazyRestaurantOptionsApi(inject(Injector))
    : inject(RestaurantOptionsHttpService)
}

/** Also provided on the shell route so P3, P4 and P5 share one instance. */
export const RESTAURANT_OPTIONS_API = new InjectionToken<RestaurantOptionsApi>(
  'RESTAURANT_OPTIONS_API',
  { providedIn: 'root', factory: createRestaurantOptionsApi }
)
