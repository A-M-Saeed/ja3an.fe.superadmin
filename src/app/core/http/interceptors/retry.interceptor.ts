import {
  HttpErrorResponse,
  HttpEvent,
  HttpEventType,
  HttpInterceptorFn,
  HttpRequest
} from '@angular/common/http'
import {
  Observable,
  defer,
  merge,
  mergeMap,
  retry,
  takeWhile,
  throwError,
  timer
} from 'rxjs'
import {
  DEFAULT_TIMEOUT_MS,
  LONG_TIMEOUT,
  LONG_TIMEOUT_MS,
  SKIP_RETRY
} from '../http-context'

const RETRY_COUNT = 2
const RETRY_DELAY_MS = 1000

function isRetryable(req: HttpRequest<unknown>, err: unknown): boolean {
  if (req.context.get(SKIP_RETRY)) return false
  if (req.method !== 'GET' && req.method !== 'HEAD') return false
  return (
    err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 500)
  )
}

/**
 * Timeout (15 s, or 60 s with `LONG_TIMEOUT`) per attempt: expiry becomes an
 * `HttpErrorResponse` with status 0 (`ApiError` code `Network`).
 */
function withTimeout(
  req: HttpRequest<unknown>,
  source: Observable<HttpEvent<unknown>>
): Observable<HttpEvent<unknown>> {
  const ms = req.context.get(LONG_TIMEOUT)
    ? LONG_TIMEOUT_MS
    : DEFAULT_TIMEOUT_MS
  const expired = timer(ms).pipe(
    mergeMap(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 0,
            statusText: 'Timeout',
            url: req.url
          })
      )
    )
  )
  // The timer stops with the response: the `Sent` event must not end it.
  return merge(source, expired).pipe(
    takeWhile((e) => e.type !== HttpEventType.Response, true)
  )
}

/**
 * `retry({count: 2})` after 1 s, only for GET and HEAD on status >= 500 or 0
 * (a timeout counts as 0), unless `SKIP_RETRY`. State-changing methods are
 * never retried (constitution III).
 */
export const retryInterceptor: HttpInterceptorFn = (req, next) =>
  defer(() => withTimeout(req, next(req))).pipe(
    // `defer`: every attempt runs the inner interceptors again, so the auth
    // interceptor adds the current token.
    retry({
      count: RETRY_COUNT,
      delay: (err) =>
        isRetryable(req, err) ? timer(RETRY_DELAY_MS) : throwError(() => err)
    })
  )
