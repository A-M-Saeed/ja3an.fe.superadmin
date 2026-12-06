import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockUsersApi } from '@core/mocks/mock-registry'
import {
  PlanSummary,
  SignUpSeries,
  UsersApi,
  UsersPage,
  UsersQuery,
  UsersSummary
} from './users-api.types'
import { UsersHttpService } from './users-http.service'
import { USERS_MOCK_ACTIVE } from './users-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyUsersApi implements UsersApi {
  private readonly api$: Observable<UsersApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockUsersApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getSummary(fromDay: string, toDay: string): Observable<UsersSummary> {
    return this.api$.pipe(switchMap((api) => api.getSummary(fromDay, toDay)))
  }

  getPlanSummary(): Observable<PlanSummary> {
    return this.api$.pipe(switchMap((api) => api.getPlanSummary()))
  }

  getSignUps(fromDay: string, toDay: string): Observable<SignUpSeries> {
    return this.api$.pipe(switchMap((api) => api.getSignUps(fromDay, toDay)))
  }

  search(query: UsersQuery): Observable<UsersPage> {
    return this.api$.pipe(switchMap((api) => api.search(query)))
  }
}

export const USERS_API = new InjectionToken<UsersApi>('USERS_API', {
  providedIn: 'root',
  factory: () =>
    inject(USERS_MOCK_ACTIVE)
      ? new LazyUsersApi(inject(Injector))
      : inject(UsersHttpService)
})
