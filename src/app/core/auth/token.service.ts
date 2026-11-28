import { Injectable } from '@angular/core'
import type { LoginValue } from './auth-api.types'
import { STORAGE_KEYS } from '../storage/storage-keys'

/** `sa_user`: the login value without the tokens (they have their own keys). */
export type SessionUser = Omit<LoginValue, 'accessToken' | 'refreshToken'>

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage unavailable: the session lasts for this page load only
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // nothing to clear
  }
}

function jwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1]
  if (!part) return null
  try {
    let b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    b64 += '='.repeat((4 - (b64.length % 4)) % 4)
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const json: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return json !== null && typeof json === 'object'
      ? (json as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function isSessionUser(v: unknown): v is SessionUser {
  if (v === null || typeof v !== 'object') return false
  const { roles, permissions } = v as Record<string, unknown>
  const strings = (a: unknown) =>
    Array.isArray(a) && a.every((x) => typeof x === 'string')
  return strings(roles) && (permissions === undefined || strings(permissions))
}

/**
 * The only reader and writer of `sa_token`, `sa_refresh` and `sa_user`
 * (plain values, no encryption). `sa_lang` and `sa_theme` are never touched.
 */
@Injectable({ providedIn: 'root' })
export class TokenService {
  getAccessToken(): string | null {
    return read(STORAGE_KEYS.token)
  }

  getRefreshToken(): string | null {
    return read(STORAGE_KEYS.refresh)
  }

  getUser(): SessionUser | null {
    const raw = read(STORAGE_KEYS.user)
    if (!raw) return null
    try {
      const v: unknown = JSON.parse(raw)
      return isSessionUser(v) ? v : null
    } catch {
      return null
    }
  }

  setTokens(accessToken: string, refreshToken: string): void {
    write(STORAGE_KEYS.token, accessToken)
    write(STORAGE_KEYS.refresh, refreshToken)
  }

  /** Stores the session and returns the `sa_user` part of it. */
  setSession(value: LoginValue): SessionUser {
    const { accessToken, refreshToken, ...user } = value
    this.setTokens(accessToken, refreshToken)
    write(STORAGE_KEYS.user, JSON.stringify(user))
    return user
  }

  /** Removes the session keys only; `sa_lang` and `sa_theme` stay. */
  clearSession(): void {
    remove(STORAGE_KEYS.token)
    remove(STORAGE_KEYS.refresh)
    remove(STORAGE_KEYS.user)
  }

  /** Expiry of `token` in epoch milliseconds, or `null` when unreadable. */
  expiryOf(token: string): number | null {
    const exp = jwtPayload(token)?.['exp']
    return typeof exp === 'number' ? exp * 1000 : null
  }

  /** True only when the token carries an `exp` that has passed. */
  isExpired(token: string, now = Date.now()): boolean {
    const exp = this.expiryOf(token)
    return exp !== null && exp <= now
  }

  /** The `sub` claim (the mock identity comes from it only). */
  subOf(token: string | null): string | null {
    if (!token) return null
    const sub = jwtPayload(token)?.['sub']
    return typeof sub === 'string' && sub !== '' ? sub : null
  }
}
