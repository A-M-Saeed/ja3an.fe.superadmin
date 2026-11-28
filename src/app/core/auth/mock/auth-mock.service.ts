import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { ApiError } from '../../http/api-error'
import { mockGuard } from '../../mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '../../mocks/mock-latency'
import { unauthenticated } from '../../mocks/mock-responses'
import { mockStore } from '../../mocks/mock-store'
import type {
  AuthApi,
  LoginRequest,
  LoginValue,
  RefreshValue
} from '../auth-api.types'
import {
  MOCK_FAILURE_ACCOUNTS,
  accountIdOfMockRefresh,
  buildMockSession,
  mockAccountById,
  mockAccountByUserName
} from './auth-mock.data'

/** Mock login failures are a 401 with a `Result` body, like the real ones. */
function loginFailure(code: string): ApiError {
  return new ApiError({ status: 401, code, message: code })
}

/**
 * Mock auth. The failure flags `sa.mock.unauthenticated` and
 * `sa.mock.forbidden` do not apply here (area `auth`), so the user can always
 * sign back in. Revoked refresh tokens are recorded in `sa.mock.auth.revoked`.
 */
@Injectable({ providedIn: 'root' })
export class AuthMockService implements AuthApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private readonly revoked = mockStore<string[]>('auth.revoked')

  login(request: LoginRequest): Observable<LoginValue> {
    return respond(() => {
      mockGuard('auth', 'User.Login')
      const name = request.userName.trim().toLowerCase()
      const failure = MOCK_FAILURE_ACCOUNTS[name]
      if (failure) throw loginFailure(failure)
      const account = mockAccountByUserName(request.userName)
      if (!account) throw loginFailure('LoginFailed')
      return buildMockSession(account.id)
    }, this.latency)
  }

  refreshToken(refreshToken: string): Observable<RefreshValue> {
    return respond(() => {
      mockGuard('auth', 'User.refreshToken')
      const id = accountIdOfMockRefresh(refreshToken)
      const account = id ? mockAccountById(id) : undefined
      if (!account || (this.revoked.get() ?? []).includes(refreshToken)) {
        throw unauthenticated()
      }
      const session = buildMockSession(account.id)
      return {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken
      }
    }, this.latency)
  }

  revokeToken(refreshToken: string): Observable<void> {
    return respond(() => {
      mockGuard('auth', 'User.revokeToken')
      this.revoked.update((cur) => [...(cur ?? []), refreshToken])
    }, this.latency)
  }
}
