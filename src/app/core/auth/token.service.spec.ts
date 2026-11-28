import { TestBed } from '@angular/core/testing'
import type { LoginValue } from './auth-api.types'
import { TokenService } from './token.service'

function jwt(payload: object): string {
  const enc = (o: object) =>
    btoa(unescape(encodeURIComponent(JSON.stringify(o))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
  return `${enc({ alg: 'none' })}.${enc(payload)}.sig`
}

const value: LoginValue = {
  accessToken: jwt({ sub: 'user-1' }),
  refreshToken: 'refresh-1',
  expiresIn: 3600,
  refreshExpiresIn: 7200,
  userId: 'user-1',
  name: 'Name',
  email: 'n@x.test',
  imageUrl: null,
  roles: ['SystemOwner'],
  permissions: ['PlatformAdministration']
}

describe('TokenService', () => {
  let svc: TokenService

  beforeEach(() => {
    localStorage.clear()
    svc = TestBed.inject(TokenService)
  })

  it('writes only sa_token, sa_refresh and sa_user', () => {
    svc.setSession(value)
    const keys = Object.keys(localStorage).sort()
    expect(keys).toEqual(['sa_refresh', 'sa_token', 'sa_user'])
    expect(localStorage.getItem('sa_token')).toBe(value.accessToken)
    expect(localStorage.getItem('sa_refresh')).toBe('refresh-1')
  })

  it.each([
    ['roles a string', { roles: 'SystemOwner' }],
    ['roles null', { roles: null }],
    ['roles a number', { roles: 5 }],
    ['roles with a non-string', { roles: ['A', 1] }],
    ['permissions a string', { roles: ['A'], permissions: 'x' }],
    ['a number', 5]
  ])('getUser returns null for malformed sa_user (%s)', (_n, stored) => {
    localStorage.setItem('sa_user', JSON.stringify(stored))
    expect(svc.getUser()).toBeNull()
  })

  it('getUser accepts a user without permissions', () => {
    localStorage.setItem('sa_user', JSON.stringify({ roles: ['A'] }))
    expect(svc.getUser()).toEqual({ roles: ['A'] })
  })

  it('keeps the tokens out of sa_user', () => {
    svc.setSession(value)
    const user = svc.getUser()
    expect(user).toEqual(expect.objectContaining({ userId: 'user-1' }))
    expect(user).not.toHaveProperty('accessToken')
    expect(user).not.toHaveProperty('refreshToken')
  })

  it('clearSession keeps sa_lang and sa_theme', () => {
    localStorage.setItem('sa_lang', 'en')
    localStorage.setItem('sa_theme', 'light')
    svc.setSession(value)
    svc.clearSession()
    expect(Object.keys(localStorage).sort()).toEqual(['sa_lang', 'sa_theme'])
    expect(svc.getAccessToken()).toBeNull()
    expect(svc.getUser()).toBeNull()
  })

  it('reads sub and expiry from the JWT', () => {
    const t = jwt({ sub: 'abc', exp: 2_000_000_000, name: 'اسم' })
    expect(svc.subOf(t)).toBe('abc')
    expect(svc.expiryOf(t)).toBe(2_000_000_000_000)
    expect(svc.isExpired(t, 1_000)).toBe(false)
    expect(svc.isExpired(t, 3_000_000_000_000)).toBe(true)
  })

  it('returns null for an unreadable token', () => {
    expect(svc.subOf('nope')).toBeNull()
    expect(svc.subOf(null)).toBeNull()
    expect(svc.expiryOf('a.b.c')).toBeNull()
    expect(svc.isExpired('nope')).toBe(false)
  })

  it('survives unavailable storage', () => {
    const get = jest
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('blocked')
      })
    const set = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('blocked')
      })
    expect(svc.getAccessToken()).toBeNull()
    expect(() => svc.setSession(value)).not.toThrow()
    get.mockRestore()
    set.mockRestore()
  })
})
