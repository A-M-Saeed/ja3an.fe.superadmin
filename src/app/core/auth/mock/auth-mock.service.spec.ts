import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { installMockStateReset } from '../../mocks/testing/reset-mock-state'
import { provideZeroLatencyMocks } from '../../mocks/testing/mock-test-providers'
import { mockStore } from '../../mocks/mock-store'
import { AUTH_API } from '../auth-api'
import type { AuthApi, LoginRequest } from '../auth-api.types'
import { AuthMockService } from './auth-mock.service'
import {
  buildMockSession,
  MOCK_ACCOUNTS,
  MOCK_ADMINS,
  MOCK_EMAIL_DOMAIN,
  MOCK_FAILURE_ACCOUNTS,
  MOCK_RESTAURANT_OWNER
} from './auth-mock.data'
import { AuthService } from '../auth.service'
import { TokenService } from '../token.service'
import { USE_MOCKS } from '../../mocks/use-mocks'

const req = (userName: string, password = ''): LoginRequest => ({
  userName,
  password,
  rememberMe: false,
  recaptchaToken: ''
})

describe('AuthMockService', () => {
  installMockStateReset()
  let svc: AuthMockService
  let tokens: TokenService

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(AuthMockService)
    tokens = TestBed.inject(TokenService)
  })

  describe('account table', () => {
    it('has exactly 3 platform admins and 1 restaurant owner', () => {
      expect(MOCK_ADMINS).toHaveLength(3)
      expect(MOCK_ACCOUNTS).toHaveLength(4)
      expect(MOCK_ACCOUNTS.slice(3)).toEqual([MOCK_RESTAURANT_OWNER])
      expect(MOCK_ADMINS.map((x) => x.name)).toEqual([
        'Admin One',
        'Admin Two',
        'Admin Three'
      ])
      expect(MOCK_ADMINS.map((x) => x.roles[0])).toEqual([
        'SystemOwner',
        'SystemAdmin',
        'SystemSupport'
      ])
      expect(MOCK_RESTAURANT_OWNER.roles).toEqual(['RestaurantOwner'])
    })

    it('has no customer or multi-role account anywhere', () => {
      const everything = JSON.stringify([
        MOCK_ACCOUNTS,
        MOCK_FAILURE_ACCOUNTS
      ]).toLowerCase()
      expect(everything).not.toContain('customer')
      expect(everything).not.toContain('multi')
      expect(MOCK_ACCOUNTS.some((x) => x.roles.includes('User'))).toBe(false)
    })

    it('uses unique mock-domain emails and fixed passwords', () => {
      const all = [...MOCK_ACCOUNTS, ...MOCK_FAILURE_ACCOUNTS]
      const emails = all.map((x) => x.email)
      expect(new Set(emails).size).toBe(emails.length)
      expect(emails.every((e) => e.endsWith(MOCK_EMAIL_DOMAIN))).toBe(true)
      expect(all.every((x) => x.password.length >= 8)).toBe(true)
    })
  })

  describe('login by email and password', () => {
    it.each(MOCK_ACCOUNTS.map((acc) => [acc.name, acc] as const))(
      'signs in %s with the right credentials (real value shape)',
      async (_name, acc) => {
        const v = await firstValueFrom(svc.login(req(acc.email, acc.password)))
        expect(v.userId).toBe(acc.id)
        expect(v.name).toBe(acc.name)
        expect(v.email).toBe(acc.email)
        expect(v.roles).toEqual(acc.roles)
        expect(tokens.subOf(v.accessToken)).toBe(acc.id)
      }
    )

    it('matches the email case-insensitively and trimmed', async () => {
      const a = MOCK_ADMINS[1]
      const v = await firstValueFrom(
        svc.login(req('  ' + a.email.toUpperCase() + ' ', a.password))
      )
      expect(v.userId).toBe(a.id)
    })

    it('rejects a wrong password with LoginFailed 401', async () => {
      const a = MOCK_ADMINS[0]
      const wrong = ['', 'wrong', a.password.toLowerCase(), a.password + ' ']
      for (const bad of wrong) {
        await expect(
          firstValueFrom(svc.login(req(a.email, bad)))
        ).rejects.toMatchObject({ status: 401, code: 'LoginFailed' })
      }
    })

    it('rejects an unknown email with LoginFailed 401', async () => {
      await expect(
        firstValueFrom(svc.login(req('nobody' + MOCK_EMAIL_DOMAIN, 'x')))
      ).rejects.toMatchObject({ status: 401, code: 'LoginFailed' })
    })

    it('no longer accepts arbitrary input, empty input or short keys', async () => {
      const attempts = [
        ['', ''],
        ['admin-a', 'password'],
        ['admin.one', MOCK_ADMINS[0].password],
        ['customer', 'password'],
        ['restaurant-owner', 'password']
      ]
      for (const [u, pw] of attempts) {
        await expect(
          firstValueFrom(svc.login(req(u, pw)))
        ).rejects.toMatchObject({ status: 401, code: 'LoginFailed' })
      }
    })

    it.each(
      MOCK_FAILURE_ACCOUNTS.map((f) => [f.email, f.code, f.password] as const)
    )('%s fails with 401 %s on the right password', async (email, code, pw) => {
      await expect(
        firstValueFrom(svc.login(req(email, pw)))
      ).rejects.toMatchObject({ status: 401, code })
      await expect(
        firstValueFrom(svc.login(req(email, 'wrong')))
      ).rejects.toMatchObject({ status: 401, code: 'LoginFailed' })
    })
  })

  describe('through AuthService', () => {
    beforeEach(() => {
      TestBed.resetTestingModule()
      TestBed.configureTestingModule({
        providers: [
          provideZeroLatencyMocks(),
          { provide: USE_MOCKS, useValue: true }
        ]
      })
    })

    it('refuses the restaurant owner: no session, token revoked', async () => {
      const auth = TestBed.inject(AuthService)
      await expect(
        firstValueFrom(
          auth.login(
            req(MOCK_RESTAURANT_OWNER.email, MOCK_RESTAURANT_OWNER.password)
          )
        )
      ).rejects.toMatchObject({ code: 'StaffOnly' })
      expect(auth.isAuthenticated()).toBe(false)
      expect(localStorage.getItem('sa_token')).toBeNull()
      expect(localStorage.getItem('sa_refresh')).toBeNull()
      const revoked = mockStore<string[]>('auth.revoked').get() ?? []
      expect(revoked).toHaveLength(1)
      expect(revoked[0]).toContain(MOCK_RESTAURANT_OWNER.id)
    })

    it('signs Admin One in with a session', async () => {
      const auth = TestBed.inject(AuthService)
      await firstValueFrom(
        auth.login(req(MOCK_ADMINS[0].email, MOCK_ADMINS[0].password))
      )
      expect(auth.isAuthenticated()).toBe(true)
      expect(auth.displayName()).toBe('Admin One')
    })
  })

  it('refresh returns new tokens for the same account', async () => {
    const s = buildMockSession(MOCK_ADMINS[2].id)
    const r = await firstValueFrom(svc.refreshToken(s.refreshToken))
    expect(r.refreshToken).not.toBe(s.refreshToken)
    expect(tokens.subOf(r.accessToken)).toBe(MOCK_ADMINS[2].id)
  })

  it('refresh rejects an unknown or revoked token', async () => {
    await expect(
      firstValueFrom(svc.refreshToken('garbage'))
    ).rejects.toMatchObject({ status: 401 })
    const s = buildMockSession(MOCK_ADMINS[0].id)
    await firstValueFrom(svc.revokeToken(s.refreshToken))
    await expect(
      firstValueFrom(svc.refreshToken(s.refreshToken))
    ).rejects.toMatchObject({ status: 401 })
  })

  it('records a revoked token in sa.mock.auth.revoked', async () => {
    await firstValueFrom(svc.revokeToken('t1'))
    expect(mockStore<string[]>('auth.revoked').get()).toEqual(['t1'])
    expect(localStorage.getItem('sa.mock.auth.revoked')).toBe('["t1"]')
  })

  it('ignores the unauthenticated and forbidden flags', async () => {
    localStorage.setItem('sa.mock.unauthenticated', 'true')
    localStorage.setItem('sa.mock.forbidden', 'true')
    const v = await firstValueFrom(
      svc.login(req(MOCK_ADMINS[0].email, MOCK_ADMINS[0].password))
    )
    await firstValueFrom(svc.refreshToken(v.refreshToken))
    await firstValueFrom(svc.revokeToken(v.refreshToken))
  })
})

describe('AUTH_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    const api: AuthApi = TestBed.inject(AUTH_API)
    const v = await firstValueFrom(
      api.login(req(MOCK_ADMINS[2].email, MOCK_ADMINS[2].password))
    )
    expect(v.userId).toBe(MOCK_ADMINS[2].id)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(AUTH_API).constructor.name).toBe('AuthHttpService')
  })
})
