import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockLookupsApi } from '@core/mocks/mock-registry'
import { Lookups, LookupsApi } from './lookups-api.types'
import { LookupsHttpService } from './lookups-http.service'
import { LOOKUPS_MOCK_ACTIVE } from './lookups-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyLookupsApi implements LookupsApi {
  private readonly api$: Observable<LookupsApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockLookupsApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getLookups(): Observable<Lookups> {
    return this.api$.pipe(switchMap((api) => api.getLookups()))
  }
}

/** Picks the mock (lazy, through the registry) or the HTTP service by flag. */
export function createLookupsApi(): LookupsApi {
  return inject(LOOKUPS_MOCK_ACTIVE)
    ? new LazyLookupsApi(inject(Injector))
    : inject(LookupsHttpService)
}

/** Also provided on the shell route so P5 and P6 share one instance. */
export const LOOKUPS_API = new InjectionToken<LookupsApi>('LOOKUPS_API', {
  providedIn: 'root',
  factory: createLookupsApi
})
