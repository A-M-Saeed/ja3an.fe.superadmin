import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { isRevokeUrl } from '../http/auth-urls'
import { apiUrl } from '../http/api-url'
import { AuthHttpService } from './auth-http.service'

describe('AuthHttpService', () => {
  let svc: AuthHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(AuthHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('revokeToken POSTs the url-encoded token in the query string, no body', async () => {
    const token = 'a b+c/d=e&f'
    const p = firstValueFrom(svc.revokeToken(token))
    const req = http.expectOne((r) => r.url.includes('User/revokeToken'))
    expect(req.request.method).toBe('POST')
    expect(req.request.url).toBe(
      `${apiUrl('User/revokeToken')}?refreshToken=${encodeURIComponent(token)}`
    )
    expect(req.request.url).toContain('a%20b%2Bc%2Fd%3De%26f')
    expect(req.request.body).toBeNull()
    expect(isRevokeUrl(req.request.url)).toBe(true)
    req.flush({ isSuccess: true })
    await expect(p).resolves.toBeUndefined()
  })

  it('refreshToken still posts form data', async () => {
    const p = firstValueFrom(svc.refreshToken('r1'))
    const req = http.expectOne(apiUrl('User/refreshToken'))
    expect(req.request.body).toBeInstanceOf(FormData)
    expect((req.request.body as FormData).get('refreshToken')).toBe('r1')
    req.flush({
      value: { token: 't', refreshToken: 'r2' },
      isSuccess: true,
      isFailure: false,
      error: {},
      validationErrors: [],
      hasValidationErrors: false
    })
    await p
  })
})
