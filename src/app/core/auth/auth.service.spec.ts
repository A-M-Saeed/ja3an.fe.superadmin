import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { Observable, firstValueFrom, of, throwError } from 'rxjs'
import { ApiError } from '../http/api-error'
import { AUTH_API } from './auth-api'
import type { AuthApi, LoginRequest, LoginValue } from './auth-api.types'
import { AuthService } from './auth.service'
import { loginErrorKey } from './login-error'

function jwt(sub: string): string {
  const b = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
  return `${b({ alg: 'none' })}.${b({ sub })}.x`
}

function value(roles: string[], sub = 'user-1'): LoginValue {
  return {
    accessToken: jwt(sub),
    refreshToken: `refresh-${sub}`,
    expiresIn: 3600,
    refreshExpiresIn: 7200,
    userId: sub,
    name: 'Mona',
    email: 'mona@x.test',
    imageUrl: null,
    roles,
    permissions: ['PlatformAdministration']
  }
}

const request: LoginRequest = {
  userName: 'u',
  password: 'p',
  rememberMe: false,
  recaptchaToken: ''
}

describe('AuthService', () => {
  let api: jest.Mocked<AuthApi>
  let navigate: jest.SpyInstance

  function create(): AuthService {
    TestBed.configureTestingModule({
      providers: [{ provide: AUTH_API, useValue: api }]
    })
    navigate = jest
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true)
    return TestBed.inject(AuthService)
  }

  beforeEach(() => {
    localStorage.clear()
    api = {
      login: jest.fn(),
      refreshToken: jest.fn(),
      revokeToken: jest.fn<Observable<void>, [string]>(() =>
        of(undefined as void)
      )
    }
  })

  describe('login', () => {
    it('gives a platform user a session', async () => {
      api.login.mockReturnValue(of(value(['SystemAdmin'])))
      const auth = create()
      await firstValueFrom(auth.login(request))
      expect(auth.isAuthenticated()).toBe(true)
      expect(auth.roles()).toEqual(['SystemAdmin'])
      expect(auth.displayName()).toBe('Mona')
      expect(localStorage.getItem('sa_token')).toBeTruthy()
      expect(api.revokeToken).not.toHaveBeenCalled()
    })

    it.each([['User'], ['RestaurantOwner']])(
      'refuses a %s, revokes the token and stores nothing',
      async (role) => {
        const v = value([role])
        api.login.mockReturnValue(of(v))
        const auth = create()
        await expect(firstValueFrom(auth.login(request))).rejects.toMatchObject(
          { code: 'StaffOnly' }
        )
        expect(api.revokeToken).toHaveBeenCalledWith(v.refreshToken)
        expect(auth.isAuthenticated()).toBe(false)
        expect(localStorage.getItem('sa_token')).toBeNull()
        expect(localStorage.getItem('sa_refresh')).toBeNull()
        expect(localStorage.getItem('sa_user')).toBeNull()
      }
    )

    it('still refuses when the revoke fails', async () => {
      api.login.mockReturnValue(of(value(['User'])))
      api.revokeToken.mockReturnValue(throwError(() => new Error('down')))
      const auth = create()
      await expect(firstValueFrom(auth.login(request))).rejects.toMatchObject({
        code: 'StaffOnly'
      })
    })

    it('maps legacy Admin to SystemOwner', async () => {
      api.login.mockReturnValue(of(value(['Admin'])))
      const auth = create()
      await firstValueFrom(auth.login(request))
      expect(auth.roles()).toEqual(['SystemOwner'])
      expect(JSON.parse(localStorage.getItem('sa_user') ?? '{}').roles).toEqual(
        ['SystemOwner']
      )
    })

    it.each([
      ['LoginFailed', 'AUTH.loginFailed'],
      ['AccountDisabled', 'AUTH.accountDisabled'],
      ['EmailNotVerified', 'AUTH.emailNotVerified'],
      ['UserNotActive', 'AUTH.userNotActive'],
      ['DashboardNotAllowed', 'AUTH.dashboardNotAllowed'],
      ['StaffOnly', 'AUTH.staffOnly'],
      ['Network', 'AUTH.networkError'],
      ['Whatever', 'AUTH.unknownError']
    ])('maps the %s failure to %s', async (code, key) => {
      const err = new ApiError({ status: 401, code })
      api.login.mockReturnValue(throwError(() => err))
      const auth = create()
      let caught: unknown
      try {
        await firstValueFrom(auth.login(request))
      } catch (e) {
        caught = e
      }
      expect(loginErrorKey(caught)).toBe(key)
      expect(auth.isAuthenticated()).toBe(false)
    })
  })

  describe('session', () => {
    it('setSession rewrites the sa_* keys and the userId and accessToken signals', () => {
      const auth = create()
      auth.setSession(value(['SystemOwner'], 'admin-a'))
      expect(auth.userId()).toBe('admin-a')
      const tokenA = auth.accessToken()
      auth.setSession(value(['SystemAdmin'], 'admin-b'))
      expect(auth.userId()).toBe('admin-b')
      expect(auth.accessToken()).not.toBe(tokenA)
      expect(localStorage.getItem('sa_token')).toBe(auth.accessToken())
      expect(localStorage.getItem('sa_refresh')).toBe('refresh-admin-b')
      expect(JSON.parse(localStorage.getItem('sa_user') ?? '{}').userId).toBe(
        'admin-b'
      )
    })

    it('restores a stored platform session and drops a non-platform one', () => {
      let auth = create()
      auth.setSession(value(['SystemSupport']))
      TestBed.resetTestingModule()
      auth = create()
      expect(auth.isAuthenticated()).toBe(true)

      localStorage.clear()
      auth.setSession(value(['User']))
      TestBed.resetTestingModule()
      auth = create()
      expect(auth.isAuthenticated()).toBe(false)
      expect(localStorage.getItem('sa_token')).toBeNull()
    })

    it('userId falls back to the stored user id when the token has no sub', () => {
      const auth = create()
      const b = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
      auth.setSession({
        ...value(['SystemOwner'], 'stored-id'),
        accessToken: `${b({ alg: 'none' })}.${b({})}.x`
      })
      expect(auth.userId()).toBe('stored-id')
    })

    it('userId prefers the token sub over the stored user id', () => {
      const auth = create()
      auth.setSession({
        ...value(['SystemOwner'], 'token-sub'),
        userId: 'stored-id'
      })
      expect(auth.userId()).toBe('token-sub')
    })

    it('displayName falls back to the email', () => {
      const auth = create()
      auth.setSession({ ...value(['SystemOwner']), name: '' })
      expect(auth.displayName()).toBe('mona@x.test')
    })
  })

  describe('logout', () => {
    it('revokes without blocking, clears sa_* keys, keeps sa_lang, goes to /login', () => {
      localStorage.setItem('sa_lang', 'en')
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      auth.logout()
      expect(api.revokeToken).toHaveBeenCalledWith('refresh-user-1')
      expect(auth.isAuthenticated()).toBe(false)
      expect(Object.keys(localStorage)).toEqual(['sa_lang'])
      expect(navigate).toHaveBeenCalledWith(['/login'])
      expect(auth.sessionExpired()).toBe(false)
    })

    it('protected pages are unreachable afterwards', () => {
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      auth.logout()
      expect(auth.isAuthenticated()).toBe(false)
      expect(auth.accessToken()).toBeNull()
      expect(auth.userId()).toBeNull()
    })

    it('does not fail when the revoke fails', () => {
      api.revokeToken.mockReturnValue(throwError(() => new Error('down')))
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      expect(() => auth.logout()).not.toThrow()
    })
  })

  describe('forced sign-out', () => {
    it('expireSession awaits the hooks before the dialog and the redirect', async () => {
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      const order: string[] = []
      let release!: () => void
      auth.registerSessionEndHook(
        () =>
          new Promise<void>((r) => {
            release = () => {
              order.push('hook')
              r()
            }
          })
      )
      navigate.mockImplementation(() => {
        order.push('navigate')
        return Promise.resolve(true)
      })
      const done = auth.expireSession()
      await Promise.resolve()
      expect(auth.sessionExpired()).toBe(false)
      expect(auth.isAuthenticated()).toBe(true)
      expect(navigate).not.toHaveBeenCalled()
      release()
      await done
      expect(order).toEqual(['hook', 'navigate'])
      expect(auth.sessionExpired()).toBe(true)
      expect(auth.isAuthenticated()).toBe(false)
      expect(navigate).toHaveBeenCalledWith(['/login'])
    })

    it('signOutForbidden awaits the hooks before the sign-out', async () => {
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      let release!: () => void
      auth.registerSessionEndHook(() => new Promise<void>((r) => (release = r)))
      const done = auth.signOutForbidden()
      await Promise.resolve()
      expect(auth.isAuthenticated()).toBe(true)
      release()
      await done
      expect(auth.isAuthenticated()).toBe(false)
      expect(auth.notice()).toBe('staffOnly')
      expect(auth.sessionExpired()).toBe(false)
      expect(navigate).toHaveBeenCalledWith(['/login'])
    })

    it('a failing hook does not keep the user signed in; a removed hook is not run', async () => {
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      const removed = jest.fn()
      auth.registerSessionEndHook(removed)()
      auth.registerSessionEndHook(() => Promise.reject(new Error('x')))
      await auth.expireSession()
      expect(removed).not.toHaveBeenCalled()
      expect(auth.isAuthenticated()).toBe(false)
    })

    it('runs once when called twice, and not at all without a session', async () => {
      const auth = create()
      const hook = jest.fn()
      auth.registerSessionEndHook(hook)
      await auth.expireSession()
      expect(hook).not.toHaveBeenCalled()
      auth.setSession(value(['SystemOwner']))
      await Promise.all([auth.expireSession(), auth.signOutForbidden()])
      expect(hook).toHaveBeenCalledTimes(1)
    })

    it('a new session clears the expired flag and the notice', async () => {
      const auth = create()
      auth.setSession(value(['SystemOwner']))
      await auth.expireSession()
      expect(auth.sessionExpired()).toBe(true)
      auth.setSession(value(['SystemOwner']))
      expect(auth.sessionExpired()).toBe(false)
    })
  })
})
