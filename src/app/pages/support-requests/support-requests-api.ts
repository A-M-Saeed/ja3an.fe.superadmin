import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockGrantsApi } from '@core/mocks/mock-registry'
import {
  ChangesPage,
  Grant,
  GrantsAllPage,
  GrantsAllQuery,
  GrantsApi,
  GrantsNew
} from './support-requests-api.types'
import { GrantsHttpService } from './support-requests-http.service'
import { GRANTS_MOCK_ACTIVE } from './support-requests-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyGrantsApi implements GrantsApi {
  private readonly api$: Observable<GrantsApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockGrantsApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getNew(): Observable<GrantsNew> {
    return this.api$.pipe(switchMap((api) => api.getNew()))
  }

  getAll(query: GrantsAllQuery): Observable<GrantsAllPage> {
    return this.api$.pipe(switchMap((api) => api.getAll(query)))
  }

  getGrant(id: string): Observable<Grant> {
    return this.api$.pipe(switchMap((api) => api.getGrant(id)))
  }

  start(id: string, version: number): Observable<Grant> {
    return this.api$.pipe(switchMap((api) => api.start(id, version)))
  }

  takeOver(
    id: string,
    version: number,
    expectedHolderId: string
  ): Observable<Grant> {
    return this.api$.pipe(
      switchMap((api) => api.takeOver(id, version, expectedHolderId))
    )
  }

  complete(id: string, version: number): Observable<Grant> {
    return this.api$.pipe(switchMap((api) => api.complete(id, version)))
  }

  getChanges(
    id: string,
    pageNumber?: number,
    pageSize?: number
  ): Observable<ChangesPage> {
    return this.api$.pipe(
      switchMap((api) => api.getChanges(id, pageNumber, pageSize))
    )
  }
}

/** Picks the mock (lazy, through the registry) or the HTTP service by flag. */
export function createGrantsApi(): GrantsApi {
  return inject(GRANTS_MOCK_ACTIVE)
    ? new LazyGrantsApi(inject(Injector))
    : inject(GrantsHttpService)
}

/** Also provided on the shell route: the support-requests and edit routes share it. */
export const GRANTS_API = new InjectionToken<GrantsApi>('GRANTS_API', {
  providedIn: 'root',
  factory: createGrantsApi
})
