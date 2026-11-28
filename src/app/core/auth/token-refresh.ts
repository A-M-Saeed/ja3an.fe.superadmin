import { Observable, ReplaySubject, finalize } from 'rxjs'
import { TOKEN_REFRESH_LOCK_NAME } from '../storage/storage-keys'
import type { RefreshValue } from './auth-api.types'

/** What a refresh attempt needs from the session owner (`AuthService`). */
export interface RefreshHost {
  currentRefreshToken(): string | null
  refreshToken(): Observable<RefreshValue>
  setTokens(accessToken: string, refreshToken: string): void
  /** Another tab already refreshed: take the tokens it stored. */
  adoptStoredTokens(): void
  /** The refresh was refused: end the session. */
  expireSession(): unknown
}

// The single in-flight refresh. Every 401 waits on it, so a burst costs one
// `User/refreshToken` call.
let refreshInFlight: ReplaySubject<boolean> | null = null

function isAuthFailure(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status
  // 408, 429 and other 4xx are transient: the session is kept.
  return status === 400 || status === 401 || status === 403
}

/**
 * Runs at most one refresh at a time (across tabs too, under a Web Lock) and
 * reports the outcome to every waiting caller: `true` = tokens replaced,
 * `false` = no new tokens. A network or server failure keeps the session
 * (the caller fails and can retry); an auth failure (400, 401, 403) or a response
 * without an access token ends it through `expireSession()`.
 *
 * The subscription is detached from the caller that triggered it, so a
 * cancelled request cannot leave the in-flight marker set.
 */
export function refreshTokens(host: RefreshHost): Observable<boolean> {
  if (refreshInFlight) return refreshInFlight.asObservable()

  const result = new ReplaySubject<boolean>(1)
  refreshInFlight = result
  const startedWith = host.currentRefreshToken()

  const settle = (refreshed: boolean) => {
    if (refreshInFlight === result) refreshInFlight = null
    result.next(refreshed)
    result.complete()
  }

  // Resolves when this tab is done, which releases the lock for the next tab.
  const refresh = () =>
    new Promise<void>((done) => {
      const stored = host.currentRefreshToken()
      if (stored && stored !== startedWith) {
        host.adoptStoredTokens()
        settle(true)
        done()
        return
      }
      host
        .refreshToken()
        .pipe(
          finalize(() => {
            settle(false)
            done()
          })
        )
        .subscribe({
          next: (value) => {
            if (value?.accessToken) {
              host.setTokens(
                value.accessToken,
                value.refreshToken || (stored ?? '')
              )
              settle(true)
            } else {
              void host.expireSession()
              settle(false)
            }
          },
          error: (err: unknown) => {
            if (isAuthFailure(err)) void host.expireSession()
            settle(false)
          }
        })
    })

  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (locks) {
    locks.request(TOKEN_REFRESH_LOCK_NAME, refresh).catch(() => settle(false))
  } else {
    void refresh()
  }
  return result.asObservable()
}

/** Test hook: forgets an in-flight refresh. */
export function resetTokenRefreshState(): void {
  refreshInFlight = null
}
