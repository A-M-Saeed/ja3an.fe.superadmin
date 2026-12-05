import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import {
  ApiError,
  apiErrorFromResult,
  isResultBody,
  toApiError
} from '../http/api-error'
import { Result, unwrap } from '../http/api-result'
import { apiUrl } from '../http/api-url'
import {
  AuthApi,
  LOGIN_FAILURE_CODES,
  LoginRequest,
  LoginValue,
  RefreshValue
} from './auth-api.types'

/**
 * Login failures are HTTP 401 with a `Result` body (the message is an i18n key
 * such as `LoginFailed`); `toApiError` would drop that body for a 401.
 */
function toLoginError(err: unknown): ApiError {
  if (
    err instanceof HttpErrorResponse &&
    err.status === 401 &&
    isResultBody(err.error)
  ) {
    const decoded = apiErrorFromResult(err.error, 401)
    const known = LOGIN_FAILURE_CODES.find(
      (c) => c === decoded.code || c === decoded.message
    )
    return known
      ? new ApiError({ status: 401, code: known, message: known })
      : decoded
  }
  return toApiError(err)
}

@Injectable({ providedIn: 'root' })
export class AuthHttpService implements AuthApi {
  private readonly http = inject(HttpClient)

  login(request: LoginRequest): Observable<LoginValue> {
    const body = new FormData()
    body.append('userName', request.userName)
    body.append('password', request.password)
    body.append('rememberMe', String(request.rememberMe))
    body.append('recaptchaToken', request.recaptchaToken)
    return this.http.post<Result<LoginValue>>(apiUrl('User/Login'), body).pipe(
      map(unwrap),
      catchError((e: unknown) => throwError(() => toLoginError(e)))
    )
  }

  refreshToken(refreshToken: string): Observable<RefreshValue> {
    return this.http
      .post<Result<RefreshValue>>(
        apiUrl('User/refreshToken'),
        this.form(refreshToken)
      )
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  /** The backend binds `refreshToken` from the query string (no body). */
  revokeToken(refreshToken: string): Observable<void> {
    return this.http
      .post<Result<unknown>>(
        `${apiUrl('User/revokeToken')}?refreshToken=${encodeURIComponent(refreshToken)}`,
        null
      )
      .pipe(
        map(() => undefined),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  private form(refreshToken: string): FormData {
    const body = new FormData()
    body.append('refreshToken', refreshToken)
    return body
  }
}
