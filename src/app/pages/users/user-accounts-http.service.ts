import { HttpClient, HttpContext } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import type { PlatformRole } from '@core/auth/roles'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
import { OwnerDetails, UserAccountsApi } from './user-accounts-api.types'

/**
 * PROPOSED `SuperAdmin/Users/Owners/{id}`, `SuperAdmin/Users/{id}/ResetPassword`
 * and `SuperAdmin/Users/{id}/PlatformRole`. Errors are kept (no global toast):
 * the page shows its own message from `error.code`.
 */
@Injectable({ providedIn: 'root' })
export class UserAccountsHttpService implements UserAccountsApi {
  private readonly http = inject(HttpClient)

  getOwner(id: string): Observable<OwnerDetails> {
    return this.http
      .get<Result<OwnerDetails>>(
        apiUrl(`SuperAdmin/Users/Owners/${encodeURIComponent(id)}`),
        { context: this.context() }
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
        catchError(this.fail)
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

  private readonly fail = (e: unknown): Observable<never> =>
    throwError(() => toApiError(e))
}
