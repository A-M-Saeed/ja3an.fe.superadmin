import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { installMockStateReset } from '../../mocks/testing/reset-mock-state'
import { provideZeroLatencyMocks } from '../../mocks/testing/mock-test-providers'
import { mockStore } from '../../mocks/mock-store'
import { AUTH_API } from '../auth-api'
import type { AuthApi, LoginRequest } from '../auth-api.types'
import { AuthMockService } from './auth-mock.service'
import { buildMockSession, MOCK_ADMINS } from './auth-mock.data'
import { TokenService } from '../token.service'
import { USE_MOCKS } from '../../mocks/use-mocks'

const req = (userName: string): LoginRequest => ({
  userName,
  password: '',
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

  it('logs in admin A by default with the real value shape', async () => {
    const v = await firstValueFrom(svc.login(req('')))
    expect(v.userId).toBe(MOCK_ADMINS[0].id)
    expect(v.roles).toEqual(['SystemOwner'])
    expect(v.email.endsWith('@mock.ja3an.test')).toBe(true)
    expect(tokens.subOf(v.accessToken)).toBe(MOCK_ADMINS[0].id)
  })

  it('logs in a customer and the three admins by key or email', async () => {
    expect((await firstValueFrom(svc.login(req('customer')))).roles).toEqual([
      'User'
    ])
    const b = await firstValueFrom(svc.login(req('Admin-B@mock.ja3an.test')))
    expect(b.userId).toBe(MOCK_ADMINS[1].id)
    expect(b.roles).toEqual(['SystemAdmin'])
  })

  it.each([
    ['disabled', 'AccountDisabled'],
    ['unverified', 'EmailNotVerified'],
    ['inactive', 'UserNotActive'],
    ['not-allowed', 'DashboardNotAllowed'],
    ['nobody', 'LoginFailed']
  ])('fails %s with 401 %s', async (name, code) => {
    await expect(firstValueFrom(svc.login(req(name)))).rejects.toMatchObject({
      status: 401,
      code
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
    const v = await firstValueFrom(svc.login(req('')))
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
    const v = await firstValueFrom(api.login(req('admin-c')))
    expect(v.userId).toBe(MOCK_ADMINS[2].id)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(AUTH_API).constructor.name).toBe('AuthHttpService')
  })
})
