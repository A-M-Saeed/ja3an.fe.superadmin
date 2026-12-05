import { HttpErrorResponse } from '@angular/common/http'
import type { ApiFieldError, ApiHolder } from '../http/api-error'
import type { Result } from '../http/api-result'
import { mockNow } from './mock-clock'

/** Mock-only: the single implementation of every mock response shape. */

export function ok<T>(value: T): Result<T> {
  return {
    value,
    isSuccess: true,
    isFailure: false,
    error: {} as Result<T>['error'],
    validationErrors: [],
    hasValidationErrors: false
  }
}

/** The failed `Result<T>` body. */
export function failBody<T = unknown>(
  code: string,
  validationErrors: ApiFieldError[] = [],
  value?: T,
  message: string = code
): Result<T> {
  return {
    value: value as T,
    isSuccess: false,
    isFailure: true,
    error: { code, message },
    validationErrors,
    hasValidationErrors: validationErrors.length > 0
  }
}

const MOCK_URL = 'mock://api'

function httpError(status: number, error: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error, url: MOCK_URL })
}

/**
 * A failed response to throw: an `HttpErrorResponse` with the contract status
 * and a `Result` body (400, 404, 409; `value.holder` when `value` carries it),
 * decoded by the real `toApiError`.
 */
export function fail<T = unknown>(
  code: string,
  status: number,
  validationErrors?: ApiFieldError[],
  value?: T,
  message?: string
): HttpErrorResponse {
  return httpError(status, failBody(code, validationErrors, value, message))
}

/** 409 conflict body carrying `value.holder`. */
export function failWithHolder(
  code: string,
  holder: ApiHolder,
  status = 409
): HttpErrorResponse {
  return fail(code, status, [], { holder })
}

/** 401: empty body (the session-expired path). */
export function unauthenticated(): HttpErrorResponse {
  return httpError(401, null)
}

/** 403: the permission-denial body, NOT a `Result`. */
export function forbidden(
  permission = 'PlatformAdministration',
  message = 'Forbidden'
): HttpErrorResponse {
  return httpError(403, {
    error: 'Forbidden',
    permission,
    message,
    timestamp: formatInstant(mockNow(), '+00:00')
  })
}

/** 500: ProblemDetails (`detail` is never read by the browser). */
export function serverError(): HttpErrorResponse {
  return httpError(500, {
    type: 'https://tools.ietf.org/html/rfc9110#section-15.6.1',
    title: 'An error occurred while processing your request.',
    status: 500,
    detail: 'mock failure'
  })
}

/** Status 0: no response (network failure). */
export function networkError(): HttpErrorResponse {
  return httpError(0, null)
}

// There is NO 304 marker. A mock with an ETag keeps its last body and returns
// it itself when the sent `If-None-Match` matches.

export type InstantOffset = '+00:00' | '+02:00'

function formatInstant(ms: number, offset: InstantOffset): string {
  const shifted = new Date(ms + (offset === '+02:00' ? 2 * 3_600_000 : 0))
  return shifted.toISOString().replace(/Z$/, offset)
}

let toggle = false

/** ISO instant with an explicit offset, alternating `+00:00` and `+02:00`. */
export function instant(ms: number): string {
  toggle = !toggle
  return formatInstant(ms, toggle ? '+00:00' : '+02:00')
}

/** Test hook: the next `instant()` is `+00:00` again. */
export function resetInstantAlternation(): void {
  toggle = false
}
