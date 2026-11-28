import {
  HttpClient,
  provideHttpClient,
  withInterceptors
} from '@angular/common/http'
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { AuthService } from '../../auth/auth.service'
import { apiUrl } from '../api-url'
import { authInterceptor } from './auth.interceptor'
import { retryInterceptor } from './retry.interceptor'

describe('authInterceptor', () => {
  let http: HttpClient
  let backend: HttpTestingController
  let token: string | null

  beforeEach(() => {
    jest.useFakeTimers()
    token = 'tok-1'
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([retryInterceptor, authInterceptor])
        ),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentAccessToken: () => token } }
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  afterEach(() => {
    backend.verify()
    jest.useRealTimers()
  })

  it('adds the bearer token', () => {
    http.get(apiUrl('Users/Search')).subscribe()
    const req = backend.expectOne(apiUrl('Users/Search'))
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok-1')
    req.flush({})
  })

  it('adds no header without a token', () => {
    token = null
    http.get(apiUrl('Users/Search')).subscribe()
    const req = backend.expectOne(apiUrl('Users/Search'))
    expect(req.request.headers.has('Authorization')).toBe(false)
    req.flush({})
  })

  it('adds no bearer to non-API URLs (assets, other origins)', () => {
    http.get('/assets/i18n/ar.json').subscribe()
    http.get('https://other.example.com/api/x').subscribe()
    for (const url of [
      '/assets/i18n/ar.json',
      'https://other.example.com/api/x'
    ]) {
      const req = backend.expectOne(url)
      expect(req.request.headers.has('Authorization')).toBe(false)
      req.flush({})
    }
  })

  // Revoke is skipped on purpose (hardening beyond the task text).
  it('skips the login, refresh and revoke URLs', () => {
    http.post(apiUrl('User/Login'), {}).subscribe()
    http.post(apiUrl('User/refreshToken'), {}).subscribe()
    http.post(apiUrl('User/revokeToken'), {}).subscribe()
    for (const path of [
      'User/Login',
      'User/refreshToken',
      'User/revokeToken'
    ]) {
      const req = backend.expectOne(apiUrl(path))
      expect(req.request.headers.has('Authorization')).toBe(false)
      req.flush({})
    }
  })

  it('a retry carries the token current at that attempt', () => {
    http.get(apiUrl('Users/Search')).subscribe()
    backend
      .expectOne(apiUrl('Users/Search'))
      .flush(null, { status: 500, statusText: 'x' })
    token = 'tok-2'
    jest.advanceTimersByTime(1000)
    const retried = backend.expectOne(apiUrl('Users/Search'))
    expect(retried.request.headers.get('Authorization')).toBe('Bearer tok-2')
    retried.flush({})
  })
})
