import { Observable, Subject, firstValueFrom, of, throwError } from 'rxjs'
import type { RefreshValue } from './auth-api.types'
import {
  RefreshHost,
  refreshTokens,
  resetTokenRefreshState
} from './token-refresh'

function makeHost(over: Partial<RefreshHost> = {}) {
  let stored: string | null = 'r0'
  const host: RefreshHost & { stored: () => string | null } = {
    stored: () => stored,
    currentRefreshToken: () => stored,
    refreshToken: jest.fn((): Observable<RefreshValue> =>
      of({ accessToken: 'a1', refreshToken: 'r1' })
    ),
    setTokens: jest.fn((_a: string, r: string) => {
      stored = r
    }),
    adoptStoredTokens: jest.fn(),
    expireSession: jest.fn(),
    ...over
  }
  return host
}

interface Locks {
  request: (name: string, cb: () => Promise<void>) => Promise<void>
}

function setLocks(locks: Locks | undefined) {
  Object.defineProperty(navigator, 'locks', {
    value: locks,
    configurable: true
  })
}

describe('refreshTokens', () => {
  afterEach(() => {
    resetTokenRefreshState()
    setLocks(undefined)
  })

  it('runs one refresh for concurrent callers (single flight)', async () => {
    const gate = new Subject<RefreshValue>()
    const host = makeHost({ refreshToken: jest.fn(() => gate) })
    const results = [
      firstValueFrom(refreshTokens(host)),
      firstValueFrom(refreshTokens(host)),
      firstValueFrom(refreshTokens(host))
    ]
    gate.next({ accessToken: 'a1', refreshToken: 'r1' })
    gate.complete()
    expect(await Promise.all(results)).toEqual([true, true, true])
    expect(host.refreshToken).toHaveBeenCalledTimes(1)
    expect(host.setTokens).toHaveBeenCalledWith('a1', 'r1')
  })

  it('serialises through the Web Lock when available', async () => {
    const names: string[] = []
    setLocks({
      request: (name, cb) => {
        names.push(name)
        return cb()
      }
    })
    const host = makeHost()
    expect(await firstValueFrom(refreshTokens(host))).toBe(true)
    expect(names).toEqual(['ja3an-superadmin-token-refresh'])
  })

  it('falls back to a plain refresh without Web Locks', async () => {
    setLocks(undefined)
    const host = makeHost()
    expect(await firstValueFrom(refreshTokens(host))).toBe(true)
    expect(host.refreshToken).toHaveBeenCalledTimes(1)
  })

  it('takes the tokens another tab refreshed without calling the endpoint', async () => {
    let stored = 'r0'
    setLocks({
      request: (_n, cb) => {
        stored = 'r-from-other-tab'
        return cb()
      }
    })
    const host = makeHost({ currentRefreshToken: () => stored })
    expect(await firstValueFrom(refreshTokens(host))).toBe(true)
    expect(host.refreshToken).not.toHaveBeenCalled()
    expect(host.adoptStoredTokens).toHaveBeenCalled()
  })

  it('keeps the session on a network failure', async () => {
    const host = makeHost({
      refreshToken: () => throwError(() => ({ status: 0, code: 'Network' }))
    })
    expect(await firstValueFrom(refreshTokens(host))).toBe(false)
    expect(host.expireSession).not.toHaveBeenCalled()
  })

  it('keeps the session on a server failure', async () => {
    const host = makeHost({
      refreshToken: () => throwError(() => ({ status: 500 }))
    })
    expect(await firstValueFrom(refreshTokens(host))).toBe(false)
    expect(host.expireSession).not.toHaveBeenCalled()
  })

  it.each([408, 429, 404, 422])(
    'keeps the session on a transient %i',
    async (status) => {
      const host = makeHost({
        refreshToken: () => throwError(() => ({ status }))
      })
      expect(await firstValueFrom(refreshTokens(host))).toBe(false)
      expect(host.expireSession).not.toHaveBeenCalled()
    }
  )

  it.each([400, 401, 403])('ends the session on %i', async (status) => {
    const host = makeHost({
      refreshToken: () => throwError(() => ({ status }))
    })
    expect(await firstValueFrom(refreshTokens(host))).toBe(false)
    expect(host.expireSession).toHaveBeenCalledTimes(1)
  })

  it('ends the session on an auth failure', async () => {
    const host = makeHost({
      refreshToken: () => throwError(() => ({ status: 401 }))
    })
    expect(await firstValueFrom(refreshTokens(host))).toBe(false)
    expect(host.expireSession).toHaveBeenCalledTimes(1)
  })

  it('ends the session when the response has no access token', async () => {
    const host = makeHost({
      refreshToken: () => of({ accessToken: '', refreshToken: '' })
    })
    expect(await firstValueFrom(refreshTokens(host))).toBe(false)
    expect(host.expireSession).toHaveBeenCalledTimes(1)
  })

  it('releases after settling so a later refresh starts fresh', async () => {
    const host = makeHost()
    await firstValueFrom(refreshTokens(host))
    await firstValueFrom(refreshTokens(host))
    expect(host.refreshToken).toHaveBeenCalledTimes(2)
  })

  it('releases when the request is cancelled without a result', async () => {
    const never = new Subject<RefreshValue>()
    const host = makeHost({ refreshToken: jest.fn(() => never) })
    const first = firstValueFrom(refreshTokens(host))
    never.complete()
    expect(await first).toBe(false)
    const second = makeHost()
    expect(await firstValueFrom(refreshTokens(second))).toBe(true)
  })
})
