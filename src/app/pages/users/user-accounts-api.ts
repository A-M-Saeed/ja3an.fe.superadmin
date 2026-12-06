import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import type { PlatformRole } from '@core/auth/roles'
import { ApiError } from '@core/http/api-error'
import { loadMockUserAccountsApi } from '@core/mocks/mock-registry'
import { OwnerDetails, UserAccountsApi } from './user-accounts-api.types'
import { UserAccountsHttpService } from './user-accounts-http.service'
import { USERS_MOCK_ACTIVE } from './users-mock-active'

/** Loads the mock through the registry on the first call (no-op in prod). */
class LazyUserAccountsApi implements UserAccountsApi {
  private readonly api$: Observable<UserAccountsApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockUserAccountsApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getOwner(id: string): Observable<OwnerDetails> {
    return this.api$.pipe(switchMap((api) => api.getOwner(id)))
  }

  resetPassword(id: string): Observable<void> {
    return this.api$.pipe(switchMap((api) => api.resetPassword(id)))
  }

  changePlatformRole(id: string, role: PlatformRole): Observable<void> {
    return this.api$.pipe(switchMap((api) => api.changePlatformRole(id, role)))
  }
}

export const USER_ACCOUNTS_API = new InjectionToken<UserAccountsApi>(
  'USER_ACCOUNTS_API',
  {
    providedIn: 'root',
    factory: () =>
      inject(USERS_MOCK_ACTIVE)
        ? new LazyUserAccountsApi(inject(Injector))
        : inject(UserAccountsHttpService)
  }
)
