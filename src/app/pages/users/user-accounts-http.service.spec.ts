import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import {
  KEEP_HTTP_ERROR,
  LONG_TIMEOUT,
  SKIP_RETRY
} from '@core/http/http-context'
import { UserAccountsHttpService } from './user-accounts-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

describe('UserAccountsHttpService', () => {
  let svc: UserAccountsHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(UserAccountsHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const expectUrl = (suffix: string) =>
    http.expectOne((r) => r.url.endsWith(suffix))

  it('GETs Owners/{id} and keeps the error', async () => {
    const owner = {
      id: 'o1',
      roles: ['RestaurantOwner'],
      restaurants: [{ id: 'r1', isActive: true, isPaid: true }],
      isBlocked: false
    }
    const p = firstValueFrom(svc.getOwner('o1'))
    const req = expectUrl('SuperAdmin/Users/Owners/o1')
    expect(req.request.method).toBe('GET')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    req.flush(ok(owner))
    expect(await p).toEqual(owner)
  })

  it('POSTs {id}/ResetPassword', async () => {
    const p = firstValueFrom(svc.resetPassword('u1'))
    const req = expectUrl('SuperAdmin/Users/u1/ResetPassword')
    expect(req.request.method).toBe('POST')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(null))
    await expect(p).resolves.toBeUndefined()
  })

  it('ResetPassword keeps the plain context (no long timeout)', async () => {
    const p = firstValueFrom(svc.resetPassword('u1'))
    const req = expectUrl('SuperAdmin/Users/u1/ResetPassword')
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(false)
    req.flush(ok(null))
    await p
  })

  it('ResetPassword 503 becomes ApiError code 503 (not Server)', async () => {
    const p = firstValueFrom(svc.resetPassword('u1'))
    expectUrl('SuperAdmin/Users/u1/ResetPassword').flush(
      { type: 'x', title: 'Service Unavailable', status: 503 },
      { status: 503, statusText: 'Service Unavailable' }
    )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(503)
    expect(e.code).toBe('503')
  })

  it('ResetPassword 503 already turned into ApiError Server by the interceptor becomes code 503', async () => {
    jest
      .spyOn(TestBed.inject(HttpClient), 'post')
      .mockReturnValue(
        throwError(() => new ApiError({ status: 503, code: 'Server' }))
      )
    const e = (await firstValueFrom(svc.resetPassword('u1')).catch(
      (x: unknown) => x
    )) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(503)
    expect(e.code).toBe('503')
  })

  it('ResetPassword 409 NoIdentityAccount keeps its Result code', async () => {
    const p = firstValueFrom(svc.resetPassword('u1'))
    expectUrl('SuperAdmin/Users/u1/ResetPassword').flush(
      {
        isFailure: true,
        isSuccess: false,
        error: { code: 'SuperAdmin.Users.NoIdentityAccount', message: '' },
        validationErrors: [],
        hasValidationErrors: false,
        value: null
      },
      { status: 409, statusText: 'Conflict' }
    )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e.code).toBe('SuperAdmin.Users.NoIdentityAccount')
  })

  it('PUTs {id}/PlatformRole with the role body', async () => {
    const p = firstValueFrom(svc.changePlatformRole('u1', 'SystemAdmin'))
    const req = expectUrl('SuperAdmin/Users/u1/PlatformRole')
    expect(req.request.method).toBe('PUT')
    expect(req.request.body).toEqual({ role: 'SystemAdmin' })
    req.flush(ok(null))
    await expect(p).resolves.toBeUndefined()
  })

  it('decodes a failed Result body into an ApiError with its code', async () => {
    const p = firstValueFrom(svc.changePlatformRole('u1', 'SystemAdmin'))
    expectUrl('SuperAdmin/Users/u1/PlatformRole').flush(
      {
        value: null,
        isSuccess: false,
        isFailure: true,
        error: {
          code: 'SuperAdmin.Users.LastSystemOwner',
          message: 'SuperAdmin.Users.LastSystemOwner'
        },
        validationErrors: [],
        hasValidationErrors: false
      },
      { status: 409, statusText: 'Conflict' }
    )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e.status).toBe(409)
    expect(e.code).toBe('SuperAdmin.Users.LastSystemOwner')
  })
})
