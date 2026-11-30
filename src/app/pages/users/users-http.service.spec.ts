import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import {
  KEEP_HTTP_ERROR,
  LONG_TIMEOUT,
  SKIP_RETRY
} from '@core/http/http-context'
import { UsersHttpService } from './users-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

const page = { items: [], pageNumber: 1, pageSize: 20, totalCount: 0 }

describe('UsersHttpService', () => {
  let svc: UsersHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(UsersHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const expectUrl = (suffix: string) =>
    http.expectOne((r) => r.url.endsWith(suffix))

  it('GETs Summary with from and to and keeps the error', async () => {
    const value = {
      from: '2026-11-01',
      to: '2026-11-28',
      counts: {
        customerAccounts: 5,
        restaurantOwners: 1,
        restaurantStaff: 2,
        platformUsers: 3
      },
      newSignUps: 4
    }
    const p = firstValueFrom(svc.getSummary('2026-11-01', '2026-11-28'))
    const req = expectUrl('SuperAdmin/Users/Summary')
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys().sort()).toEqual(['from', 'to'])
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(false)
    expect(req.request.context.get(SKIP_RETRY)).toBe(false)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('GETs SignUps with from and to and keeps the error', async () => {
    const value = { granularity: 'day', points: [] }
    const p = firstValueFrom(svc.getSignUps('2026-11-01', '2026-11-28'))
    const req = expectUrl('SuperAdmin/Users/SignUps')
    expect(req.request.params.keys().sort()).toEqual(['from', 'to'])
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(false)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('PlanSummary sets LONG_TIMEOUT, SKIP_RETRY and KEEP_HTTP_ERROR', async () => {
    const value = { paidRestaurantUsers: 2, freeRestaurantUsers: 1, asOf: 'x' }
    const p = firstValueFrom(svc.getPlanSummary())
    const req = expectUrl('SuperAdmin/Users/PlanSummary')
    expect(req.request.params.keys()).toEqual([])
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('Search always sends paging and nothing else for an empty query', async () => {
    const p = firstValueFrom(svc.search({ pageNumber: 1, pageSize: 20 }))
    const req = expectUrl('SuperAdmin/Users/Search')
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys().sort()).toEqual(['pageNumber', 'pageSize'])
    expect(req.request.params.get('pageNumber')).toBe('1')
    expect(req.request.params.get('pageSize')).toBe('20')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(false)
    expect(req.request.context.get(SKIP_RETRY)).toBe(false)
    req.flush(ok(page))
    expect(await p).toEqual(page)
  })

  it('Search sends every filter, repeats roles and never sorts', async () => {
    const p = firstValueFrom(
      svc.search({
        q: '  mona ',
        userType: 'RestaurantStaff',
        roles: ['RestaurantManager', 'RestaurantHR'],
        restaurantId: 'r1',
        ownerId: 'o1',
        signedUpFrom: '2026-10-01',
        signedUpTo: '2026-10-31',
        isBlocked: false,
        pageNumber: 3,
        pageSize: 50
      })
    )
    const req = expectUrl('SuperAdmin/Users/Search')
    const params = req.request.params
    expect(params.get('q')).toBe('mona')
    expect(params.get('userType')).toBe('RestaurantStaff')
    expect(params.getAll('roles')).toEqual([
      'RestaurantManager',
      'RestaurantHR'
    ])
    expect(params.get('restaurantId')).toBe('r1')
    expect(params.get('ownerId')).toBe('o1')
    expect(params.get('signedUpFrom')).toBe('2026-10-01')
    expect(params.get('signedUpTo')).toBe('2026-10-31')
    expect(params.get('isBlocked')).toBe('false')
    expect(params.get('pageNumber')).toBe('3')
    expect(params.get('pageSize')).toBe('50')
    expect(params.has('plan')).toBe(false)
    expect(params.has('sortBy')).toBe(false)
    expect(params.has('sortDir')).toBe(false)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(false)
    req.flush(ok(page))
    await p
  })

  it('Search never forwards sortBy or sortDir even when given', async () => {
    const p = firstValueFrom(
      svc.search({
        pageNumber: 1,
        pageSize: 10,
        sortBy: 'name',
        sortDir: 'asc'
      })
    )
    const req = expectUrl('SuperAdmin/Users/Search')
    expect(req.request.params.has('sortBy')).toBe(false)
    expect(req.request.params.has('sortDir')).toBe(false)
    req.flush(ok(page))
    await p
  })

  it('Search with a blank q sends no q', async () => {
    const p = firstValueFrom(
      svc.search({ q: '   ', pageNumber: 1, pageSize: 10 })
    )
    const req = expectUrl('SuperAdmin/Users/Search')
    expect(req.request.params.has('q')).toBe(false)
    req.flush(ok(page))
    await p
  })

  it('Search with a plan sets LONG_TIMEOUT and SKIP_RETRY', async () => {
    const p = firstValueFrom(
      svc.search({ plan: 'paid', pageNumber: 1, pageSize: 10 })
    )
    const req = expectUrl('SuperAdmin/Users/Search')
    expect(req.request.params.get('plan')).toBe('paid')
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(page))
    await p
  })

  it('rejects with an ApiError carrying the Result code', async () => {
    const p = firstValueFrom(svc.search({ pageNumber: 1, pageSize: 10 }))
    expectUrl('SuperAdmin/Users/Search').flush(
      {
        isFailure: true,
        isSuccess: false,
        error: { code: 'SuperAdmin.Users.InvalidUserType', message: '' },
        validationErrors: [],
        hasValidationErrors: false,
        value: null
      },
      { status: 400, statusText: 'Bad Request' }
    )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('SuperAdmin.Users.InvalidUserType')
  })
})
