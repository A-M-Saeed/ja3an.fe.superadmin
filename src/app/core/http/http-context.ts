import { HttpContextToken } from '@angular/common/http'

/**
 * Set by calls that show their own failure (dashboard cards, tables, edit
 * saves): the error interceptor then shows no global toast. The error is still
 * converted to `ApiError` and rethrown.
 */
export const KEEP_HTTP_ERROR = new HttpContextToken<boolean>(() => false)

/** The call does not move the global progress bar (for example polling). */
export const SKIP_LOADER = new HttpContextToken<boolean>(() => false)

/** The call is never retried automatically (the user's Retry replaces it). */
export const SKIP_RETRY = new HttpContextToken<boolean>(() => false)

/** Translation key of a success toast; `null` (default) keeps the call silent. */
export const SHOW_SUCCESS_TOAST = new HttpContextToken<string | null>(
  () => null
)

/** Slow call (cold path): the timeout is 60 s instead of the default 15 s. */
export const LONG_TIMEOUT = new HttpContextToken<boolean>(() => false)

export const DEFAULT_TIMEOUT_MS = 15_000
export const LONG_TIMEOUT_MS = 60_000
