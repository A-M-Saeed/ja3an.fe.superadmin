import {
  HttpClient,
  HttpContext,
  HttpErrorResponse
} from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import type { PlatformRole } from '@core/auth/roles'
import { ApiError, toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import {
  KEEP_HTTP_ERROR,
  LONG_TIMEOUT,
  SKIP_RETRY
} from '@core/http/http-context'
import {
  OwnerDetails,
  USER_ACCOUNT_ERROR,
  UserAccountsApi
} from './user-accounts-api.types'

/**
 * PROPOSED `SuperAdmin/Users/Owners/{id}`, `SuperAdmin/Users/{id}/ResetPassword`
 * and `SuperAdmin/Users/{id}/PlatformRole`. Errors are kept (no global toast):
 * the page shows its own message from `error.code`. `Owners/{id}` carries Kill
 * Bill figures (can take over 15 s, a failure is a 500): long timeout, no
 * automatic retry.
 */
@Injectable({ providedIn: 'root' })
export class UserAccountsHttpService implements UserAccountsApi {
  private readonly http = inject(HttpClient)

  getOwner(id: string): Observable<OwnerDetails> {
    return this.http
      .get<Result<OwnerDetails>>(
        apiUrl(`SuperAdmin/Users/Owners/${encodeURIComponent(id)}`),
        {
          context: this.context().set(LONG_TIMEOUT, true).set(SKIP_RETRY, true)
        }
      )
      .pipe(map(unwrap), catchError(this.fail))
  }

  resetPassword(id: string): Observable<void> {
    return this.http
      .post<Result<void>>(
        apiUrl(`SuperAdmin/Users/${encodeURIComponent(id)}/ResetPassword`),
        {},
        { context: this.context() }
      )
      .pipe(
        map((res) => {
          unwrap(res)
        }),
        catchError(this.failReset)
      )
  }

  changePlatformRole(id: string, role: PlatformRole): Observable<void> {
    return this.http
      .put<Result<void>>(
        apiUrl(`SuperAdmin/Users/${encodeURIComponent(id)}/PlatformRole`),
        { role },
        { context: this.context() }
      )
      .pipe(
        map((res) => {
          unwrap(res)
        }),
        catchError(this.fail)
      )
  }

  private context(): HttpContext {
    return new HttpContext().set(KEEP_HTTP_ERROR, true)
  }

  /**
   * A 503 here means the reset email could not be sent (`error.code` `503`);
   * `toApiError` would turn every 5xx into `Server`, so it is kept apart.
   */
  private readonly failReset = (e: unknown): Observable<never> =>
    // In the app the error interceptor has already turned the 5xx into an
    // `ApiError` (code `Server`); in isolation it is still an HttpErrorResponse.
    (e instanceof HttpErrorResponse || e instanceof ApiError) &&
    e.status === 503
      ? throwError(
          () =>
            new ApiError({
              status: 503,
              code: USER_ACCOUNT_ERROR.resetEmailUnavailable
            })
        )
      : this.fail(e)

  private readonly fail = (e: unknown): Observable<never> =>
    throwError(() => toApiError(e))
}
