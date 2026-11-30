import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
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
