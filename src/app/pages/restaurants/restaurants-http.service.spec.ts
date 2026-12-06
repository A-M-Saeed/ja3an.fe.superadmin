import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import {
  KEEP_HTTP_ERROR,
  LONG_TIMEOUT,
  SKIP_RETRY
} from '@core/http/http-context'
import { RestaurantsHttpService } from './restaurants-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

const page = { items: [], pageNumber: 1, pageSize: 20, totalCount: 0 }
const ID = '7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11'

describe('RestaurantsHttpService', () => {
  let svc: RestaurantsHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(RestaurantsHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const expectUrl = (suffix: string) =>
    http.expectOne((r) => r.url.endsWith(suffix))

  it('List always sends paging and nothing else for an empty query', async () => {
    const p = firstValueFrom(svc.getList({ pageNumber: 1, pageSize: 20 }))
    const req = expectUrl('SuperAdmin/Restaurants/List')
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys().sort()).toEqual(['pageNumber', 'pageSize'])
    expect(req.request.params.get('pageNumber')).toBe('1')
    expect(req.request.params.get('pageSize')).toBe('20')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    req.flush(ok(page))
    expect(await p).toEqual(page)
  })

  it('List sends a trimmed q and omits a whitespace-only q', async () => {
    const a = firstValueFrom(
      svc.getList({ q: '  sham ', pageNumber: 2, pageSize: 50 })
    )
    const reqA = expectUrl('SuperAdmin/Restaurants/List')
    expect(reqA.request.params.get('q')).toBe('sham')
    expect(reqA.request.params.get('pageNumber')).toBe('2')
    expect(reqA.request.params.get('pageSize')).toBe('50')
    reqA.flush(ok(page))
    await a

    const b = firstValueFrom(
      svc.getList({ q: '   ', pageNumber: 1, pageSize: 10 })
    )
    const reqB = expectUrl('SuperAdmin/Restaurants/List')
    expect(reqB.request.params.has('q')).toBe(false)
    reqB.flush(ok(page))
    await b
  })

  it('List sends sortBy and sortDir only when a sort is chosen', async () => {
    const a = firstValueFrom(
      svc.getList({
        pageNumber: 1,
        pageSize: 20,
        sortBy: 'branchCount',
        sortDir: 'desc'
      })
    )
    const reqA = expectUrl('SuperAdmin/Restaurants/List')
    expect(reqA.request.params.get('sortBy')).toBe('branchCount')
    expect(reqA.request.params.get('sortDir')).toBe('desc')
    reqA.flush(ok(page))
    await a

    const b = firstValueFrom(
      svc.getList({ pageNumber: 1, pageSize: 20, sortBy: 'name' })
    )
    const reqB = expectUrl('SuperAdmin/Restaurants/List')
    expect(reqB.request.params.get('sortDir')).toBe('asc')
    reqB.flush(ok(page))
    await b
  })

  it('Details GETs the id path with no params and keeps the error', async () => {
    const value = { id: ID, isActive: true }
    const p = firstValueFrom(svc.getDetails(ID))
    const req = expectUrl(`SuperAdmin/Restaurants/${ID}/Details`)
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys()).toEqual([])
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('Financials GETs the id path with from and to and keeps the error', async () => {
    const value = { from: '2026-10-30', to: '2026-11-28', shifts: [] }
    const p = firstValueFrom(svc.getFinancials(ID, '2026-10-30', '2026-11-28'))
    const req = expectUrl(`SuperAdmin/Restaurants/${ID}/Financials`)
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys().sort()).toEqual(['from', 'to'])
    expect(req.request.params.get('from')).toBe('2026-10-30')
    expect(req.request.params.get('to')).toBe('2026-11-28')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(false)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('rejects with an ApiError carrying the Result code', async () => {
    const p = firstValueFrom(svc.getDetails(ID))
    expectUrl(`SuperAdmin/Restaurants/${ID}/Details`).flush(
      {
        isFailure: true,
        isSuccess: false,
        error: { code: 'Restaurant.NotFound', message: '' },
        validationErrors: [],
        hasValidationErrors: false,
        value: null
      },
      { status: 404, statusText: 'Not Found' }
    )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('Restaurant.NotFound')
  })
})
