import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { Observable, firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import {
  KEEP_HTTP_ERROR,
  SKIP_LOADER,
  SKIP_RETRY
} from '@core/http/http-context'
import { DashboardQuery } from './restaurants-revenue-api.types'
import {
  RestaurantsRevenueHttpService,
  toDashboardParams
} from './restaurants-revenue-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

describe('RestaurantsRevenueHttpService', () => {
  let svc: RestaurantsRevenueHttpService
  let http: HttpTestingController
  const query: DashboardQuery = {
    from: '2026-10-30',
    to: '2026-11-28',
    currency: 'usd',
    restaurantIds: [
      '7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11',
      '8e2d3a1f-4b6c-4d9f-8b52-1c3a7f9e0d22'
    ],
    branchIds: []
  }
  const endpoint = (action: string) => (r: { url: string }) =>
    r.url.split('?')[0].endsWith(`SuperAdmin/Dashboard/${action}`)

  beforeEach(() => {
    svc = TestBed.inject(RestaurantsRevenueHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('sends from, to, an upper-case currency and repeated restaurantIds', () => {
    const params = toDashboardParams(query)
    expect(params.get('from')).toBe('2026-10-30')
    expect(params.get('to')).toBe('2026-11-28')
    expect(params.get('currency')).toBe('USD')
    expect(params.getAll('restaurantIds')).toEqual(query.restaurantIds)
    expect(params.has('branchIds')).toBe(false)
    const withBranches = toDashboardParams({
      ...query,
      restaurantIds: [],
      branchIds: ['b1']
    })
    expect(withBranches.getAll('branchIds')).toEqual(['b1'])
  })

  it.each<[string, () => Observable<unknown>]>([
    ['Overview', () => svc.getOverview(query)],
    ['Operations', () => svc.getOperations(query)],
    ['Heatmap', () => svc.getHeatmap(query)],
    ['TopItems', () => svc.getTopItems(query)],
    ['RestaurantsRanking', () => svc.getRestaurantsRanking(query)]
  ])('GETs %s and unwraps the Result', async (action, call) => {
    const p = firstValueFrom(call())
    const req = http.expectOne(endpoint(action))
    expect(req.request.method).toBe('GET')
    expect(req.request.params.get('currency')).toBe('USD')
    req.flush(ok({ marker: action }))
    expect(await p).toEqual({ marker: action })
  })

  it('never moves the loader, is never retried and keeps its error', () => {
    void firstValueFrom(svc.getOverview(query)).catch(() => undefined)
    const req = http.expectOne(endpoint('Overview'))
    expect(req.request.context.get(SKIP_LOADER)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(null))
  })

  it('maps a Result failure to an ApiError', async () => {
    const p = firstValueFrom(svc.getOverview(query))
    http.expectOne(endpoint('Overview')).flush(
      {
        isFailure: true,
        isSuccess: false,
        error: { code: 'SuperAdmin.Dashboard.CurrencyMismatch', message: '' },
        validationErrors: [],
        hasValidationErrors: false,
        value: null
      },
      { status: 400, statusText: 'Bad Request' }
    )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('SuperAdmin.Dashboard.CurrencyMismatch')
  })
})
