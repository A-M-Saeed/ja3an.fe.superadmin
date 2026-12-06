import { TestBed } from '@angular/core/testing'
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlSegment,
  UrlTree,
  convertToParamMap
} from '@angular/router'
import { AUTH_API } from '../auth-api'
import type { AuthApi, LoginValue } from '../auth-api.types'
import { AuthService } from '../auth.service'
import { authGuard } from './auth.guard'
import { guestGuard } from './guest.guard'
import { platformGuard } from './platform.guard'
import { of } from 'rxjs'

function jwt(sub: string): string {
  const b = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
  return `${b({ alg: 'none' })}.${b({ sub })}.x`
}

function login(roles: string[]): LoginValue {
  return {
    accessToken: jwt('u1'),
    refreshToken: 'r1',
    expiresIn: 3600,
    refreshExpiresIn: 7200,
    userId: 'u1',
    name: 'U',
    email: 'u@x.test',
    imageUrl: null,
    roles,
    permissions: []
  }
}

describe('auth guards', () => {
  let auth: AuthService
  let router: Router
  const revoke = jest.fn(() => of(undefined))

  beforeEach(() => {
    localStorage.clear()
    revoke.mockClear()
    const api: AuthApi = {
      login: jest.fn(),
      refreshToken: jest.fn(),
      revokeToken: revoke
    }
    TestBed.configureTestingModule({
      providers: [{ provide: AUTH_API, useValue: api }]
    })
    auth = TestBed.inject(AuthService)
    router = TestBed.inject(Router)
  })

  const run = <T>(fn: () => T) => TestBed.runInInjectionContext(fn)
  const route = (returnUrl?: string) =>
    ({
      queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {})
    }) as ActivatedRouteSnapshot

  it('authGuard lets a signed-in user through', () => {
    auth.setSession(login(['SystemOwner']))
    expect(run(() => authGuard({} as never, []))).toBe(true)
  })

  it('authGuard redirects to /login with the returnUrl', () => {
    const result = run(() =>
      authGuard({} as never, [
        new UrlSegment('support-requests', {}),
        new UrlSegment('abc', {})
      ])
    ) as UrlTree
    expect(result.toString()).toBe(
      router
        .createUrlTree(['/login'], {
          queryParams: { returnUrl: '/support-requests/abc' }
        })
        .toString()
    )
  })

  it('guestGuard lets an anonymous user see the login page', () => {
    expect(run(() => guestGuard(route(), {} as RouterStateSnapshot))).toBe(true)
  })

  it('guestGuard sends a signed-in user to the sanitised returnUrl', () => {
    auth.setSession(login(['SystemAdmin']))
    const to = (url?: string) =>
      (
        run(() => guestGuard(route(url), {} as RouterStateSnapshot)) as UrlTree
      ).toString()
    expect(to('/users?page=2')).toBe('/users?page=2')
    expect(to('https://evil.example')).toBe('/revenue')
    expect(to('//evil.example')).toBe('/revenue')
    expect(to()).toBe('/revenue')
  })

  it('platformGuard lets platform staff through', () => {
    auth.setSession(login(['SystemSupport']))
    expect(run(() => platformGuard({} as never, {} as never))).toBe(true)
  })

  it('platformGuard signs out a non-platform session with the staff-only notice', () => {
    auth.setSession(login(['RestaurantOwner']))
    const result = run(() => platformGuard({} as never, {} as never))
    expect((result as UrlTree).toString()).toBe('/login')
    expect(auth.isAuthenticated()).toBe(false)
    expect(auth.notice()).toBe('staffOnly')
    expect(localStorage.getItem('sa_token')).toBeNull()
    expect(revoke).toHaveBeenCalledWith('r1')
  })
})
