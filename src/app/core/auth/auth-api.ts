import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '../http/api-error'
import { loadMockAuthApi } from '../mocks/mock-registry'
import {
  AuthApi,
  LoginRequest,
  LoginValue,
  RefreshValue
} from './auth-api.types'
import { AUTH_MOCK_ACTIVE } from './auth-mock-active'
import { AuthHttpService } from './auth-http.service'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry. The dev and production builds swap the
 * registry for a no-op, so the mock never reaches those bundles (research R1).
 */
class LazyAuthApi implements AuthApi {
  private readonly api$: Observable<AuthApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockAuthApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  login(request: LoginRequest): Observable<LoginValue> {
    return this.api$.pipe(switchMap((api) => api.login(request)))
  }

  refreshToken(refreshToken: string): Observable<RefreshValue> {
    return this.api$.pipe(switchMap((api) => api.refreshToken(refreshToken)))
  }

  revokeToken(refreshToken: string): Observable<void> {
    return this.api$.pipe(switchMap((api) => api.revokeToken(refreshToken)))
  }
}

export const AUTH_API = new InjectionToken<AuthApi>('AUTH_API', {
  providedIn: 'root',
  factory: () =>
    inject(AUTH_MOCK_ACTIVE)
      ? new LazyAuthApi(inject(Injector))
      : inject(AuthHttpService)
})
