import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest
} from '@angular/common/http'
import { inject } from '@angular/core'
import { Observable, catchError, switchMap, throwError } from 'rxjs'
import { AuthService } from '../../auth/auth.service'
import { ToasterService } from '../../../shared/services/toaster.service'
import { toApiError } from '../api-error'
import { isLoginUrl, isRefreshUrl, isRevokeUrl } from '../auth-urls'
import { KEEP_HTTP_ERROR } from '../http-context'

/**
 * Converts every failure to `ApiError` and owns the session fallout:
 * - 401 (not on the login, refresh or revoke URL): one single-flight refresh,
 *   then ONE replay; a failed refresh or a second 401 ends the session.
 * - 403 permission denial (no `error.code`): signs out through
 *   `signOutForbidden()`. A 403 `Result` body with a code never signs out.
 * - 401 on the login URL and a 304 pass through untouched.
 * - status 0 and 5xx show a generic toast unless `KEEP_HTTP_ERROR` is set.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService)
  const toaster = inject(ToasterService)

  const toast = (err: HttpErrorResponse): void => {
    if (req.context.get(KEEP_HTTP_ERROR)) return
    if (err.status === 0) toaster.error('ERRORS.Network')
    else if (err.status >= 500) toaster.error('ERRORS.Server')
  }

  const handle = (
    err: unknown,
    request: HttpRequest<unknown>,
    replayed: boolean
  ): Observable<HttpEvent<unknown>> => {
    if (!(err instanceof HttpErrorResponse)) {
      return throwError(() => toApiError(err))
    }
    if (err.status === 304) return throwError(() => err)

    if (err.status === 401) {
      if (isLoginUrl(request.url)) return throwError(() => err)
      if (isRefreshUrl(request.url) || isRevokeUrl(request.url)) {
        return throwError(() => toApiError(err))
      }
      if (replayed) {
        void auth.expireSession()
        return throwError(() => toApiError(err))
      }
      return auth
        .refresh()
        .pipe(
          switchMap((refreshed) =>
            refreshed ? replay(request) : throwError(() => toApiError(err))
          )
        )
    }

    const apiError = toApiError(err)
    if (err.status === 403 && apiError.code === 'Forbidden') {
      void auth.signOutForbidden()
    }
    toast(err)
    return throwError(() => apiError)
  }

  // The auth interceptor sits inside this one, so the replay carries the
  // refreshed token.
  const replay = (
    request: HttpRequest<unknown>
  ): Observable<HttpEvent<unknown>> =>
    next(request).pipe(catchError((e: unknown) => handle(e, request, true)))

  return next(req).pipe(catchError((e: unknown) => handle(e, req, false)))
}
