import { Injectable, computed, inject, signal } from '@angular/core'
import { Router } from '@angular/router'
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  defaultIfEmpty,
  of,
  switchMap,
  throwError
} from 'rxjs'
import { AUTH_API } from './auth-api'
import type { LoginRequest, LoginValue, RefreshValue } from './auth-api.types'
import { staffOnlyError } from './login-error'
import { isPlatformUser, normalizeRoles } from './roles'
import { RefreshHost, refreshTokens } from './token-refresh'
import { SessionUser, TokenService } from './token.service'

/** Why the user was signed out; the login page shows the matching message. */
export type SessionNotice = 'staffOnly'

/** Runs before a forced sign-out; may wait (for example on a dialog). */
export type SessionEndHook = () => void | Promise<void>

@Injectable({ providedIn: 'root' })
export class AuthService implements RefreshHost {
  private readonly api = inject(AUTH_API)
  private readonly tokens = inject(TokenService)
  private readonly router = inject(Router)

  private readonly _user = signal<SessionUser | null>(null)
  private readonly _accessToken = signal<string | null>(null)
  private readonly _sessionExpired = signal(false)
  private readonly _notice = signal<SessionNotice | null>(null)
  private readonly hooks = new Set<SessionEndHook>()
  private ending: Promise<void> | null = null

  readonly user = this._user.asReadonly()
  readonly accessToken = this._accessToken.asReadonly()
  readonly isAuthenticated = computed(
    () => !!this._accessToken() && !!this._user()
  )
  readonly roles = computed(() => this._user()?.roles ?? [])
  readonly permissions = computed(() => this._user()?.permissions ?? [])
  readonly displayName = computed(() => {
    const u = this._user()
    return u?.name?.trim() || u?.email || ''
  })
  /**
   * The `sub` claim of the access token (the mock identity comes from it),
   * falling back to the stored session user's id when the token has none.
   */
  readonly userId = computed(
    () => this.tokens.subOf(this._accessToken()) ?? this._user()?.userId ?? null
  )

  /** True after the session ended because it could not be renewed. */
  readonly sessionExpired = this._sessionExpired.asReadonly()
  /** Set when the user was signed out for a reason the login page explains. */
  readonly notice = this._notice.asReadonly()
  /** Emits after every session clear (logout, forced sign-out, expiry). */
  readonly sessionEnded$ = new Subject<void>()

  constructor() {
    this.restoreSession()
  }

  /** Reads the `sa_*` keys; a stored session of a non-platform user is dropped. */
  restoreSession(): void {
    const token = this.tokens.getAccessToken()
    const user = this.tokens.getUser()
    if (token && user && isPlatformUser(user.roles)) {
      this._user.set(user)
      this._accessToken.set(token)
    } else {
      this.tokens.clearSession()
      this._user.set(null)
      this._accessToken.set(null)
    }
  }

  /**
   * Signs in. A non-platform account gets no session: its token is revoked
   * (best effort), nothing is stored and the call rejects with the
   * `StaffOnly` error.
   */
  login(request: LoginRequest): Observable<LoginValue> {
    return this.api.login(request).pipe(
      switchMap((value) => {
        if (isPlatformUser(value.roles)) {
          this.setSession(value)
          return of(value)
        }
        return this.api.revokeToken(value.refreshToken).pipe(
          catchError(() => of(undefined)),
          defaultIfEmpty(undefined),
          switchMap(() => throwError(() => staffOnlyError()))
        )
      })
    )
  }

  /**
   * The single public writer of the session: writes the `sa_*` keys and the
   * session signals. Used by `login()` and by the mock admin switch.
   */
  setSession(value: LoginValue): void {
    const next: LoginValue = { ...value, roles: normalizeRoles(value.roles) }
    const user = this.tokens.setSession(next)
    this._user.set(user)
    this._accessToken.set(next.accessToken)
    this._sessionExpired.set(false)
    this._notice.set(null)
  }

  /** Signs out at the user's request: no confirmation, never blocks. */
  logout(): void {
    this.revokeStoredRefreshToken()
    this.clearSession()
    void this.router.navigate(['/login'])
  }

  /**
   * The signed-in user holds no platform role: revoke, clear and set the
   * staff-only notice. Does not navigate; the caller (a guard) redirects.
   */
  denyNonPlatform(): void {
    this.revokeStoredRefreshToken()
    this.clearSession()
    this._notice.set('staffOnly')
  }

  /**
   * A 403 permission denial: waits for the session end hooks, then signs out
   * with the staff-only message.
   */
  signOutForbidden(): Promise<void> {
    return this.endSession(() => {
      this.clearSession()
      this._notice.set('staffOnly')
    })
  }

  /**
   * The session cannot be renewed: waits for the session end hooks, then
   * clears the session, raises `sessionExpired` (the dialog reads it) and
   * navigates to `/login`.
   */
  expireSession(): Promise<void> {
    return this.endSession(() => {
      this.clearSession()
      this._sessionExpired.set(true)
    })
  }

  /** Called by the session expired dialog when the user dismisses it. */
  acknowledgeSessionExpired(): void {
    this._sessionExpired.set(false)
  }

  /** Called by the login page once it has shown the notice. */
  clearNotice(): void {
    this._notice.set(null)
  }

  /** Registers a hook that runs before every forced sign-out; returns its remover. */
  registerSessionEndHook(hook: SessionEndHook): () => void {
    this.hooks.add(hook)
    return () => this.hooks.delete(hook)
  }

  /** Single-flight refresh shared by every caller; see `refreshTokens`. */
  refresh(): Observable<boolean> {
    return refreshTokens(this)
  }

  /** The access token as stored (shared across tabs); what interceptors send. */
  currentAccessToken(): string | null {
    return this.tokens.getAccessToken()
  }

  // RefreshHost
  currentRefreshToken(): string | null {
    return this.tokens.getRefreshToken()
  }

  refreshToken(): Observable<RefreshValue> {
    const stored = this.tokens.getRefreshToken()
    return stored
      ? this.api.refreshToken(stored)
      : throwError(() => ({ status: 401 }))
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.tokens.setTokens(accessToken, refreshToken)
    this._accessToken.set(accessToken)
  }

  adoptStoredTokens(): void {
    this._accessToken.set(this.tokens.getAccessToken())
  }

  private endSession(finish: () => void): Promise<void> {
    if (this.ending) return this.ending
    if (!this.isAuthenticated()) return Promise.resolve()
    this.ending = (async () => {
      try {
        await this.runHooks()
        finish()
        await this.router.navigate(['/login'])
      } finally {
        this.ending = null
      }
    })()
    return this.ending
  }

  private async runHooks(): Promise<void> {
    for (const hook of [...this.hooks]) {
      try {
        await hook()
      } catch {
        // a failing hook must not keep the user signed in
      }
    }
  }

  private revokeStoredRefreshToken(): void {
    const stored = this.tokens.getRefreshToken()
    if (stored) {
      this.api
        .revokeToken(stored)
        .pipe(catchError(() => EMPTY))
        .subscribe()
    }
  }

  private clearSession(): void {
    this.tokens.clearSession()
    this._user.set(null)
    this._accessToken.set(null)
    this.sessionEnded$.next()
  }
}
