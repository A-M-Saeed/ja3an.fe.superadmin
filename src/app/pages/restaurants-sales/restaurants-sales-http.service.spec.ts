import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { KEEP_HTTP_ERROR, SKIP_RETRY } from '@core/http/http-context'
import { SalesRequest, SalesResult } from './restaurants-sales-api.types'
import { SalesDashboardHttpService } from './restaurants-sales-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

describe('SalesDashboardHttpService', () => {
  let svc: SalesDashboardHttpService
  let http: HttpTestingController
  const request: SalesRequest = {
    from: '2026-10-30',
    to: '2026-11-28',
    currency: 'usd',
    restaurantIds: ['7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11'],
    branchIds: []
  }
  const url = (r: { url: string }) =>
    r.url.endsWith('SuperAdmin/Dashboard/RestaurantsSales')

  beforeEach(() => {
    svc = TestBed.inject(SalesDashboardHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('POSTs the body with an upper-case currency and unwraps the Result', async () => {
    const value: SalesResult = {
      currency: 'USD',
      granularity: 'day',
      labels: ['2026-10-30'],
      series: [],
      averageOf: 0,
      totals: { sales: 0, netSales: 0, restaurantCount: 1 }
    }
    const p = firstValueFrom(svc.getSales(request))
    const req = http.expectOne(url)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ ...request, currency: 'USD' })
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('is never retried automatically and keeps its error', () => {
    void firstValueFrom(svc.getSales(request)).catch(() => undefined)
    const req = http.expectOne(url)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(null))
  })

  it('maps CurrencyMismatch to an ApiError', async () => {
    const p = firstValueFrom(svc.getSales(request))
    http.expectOne(url).flush(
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
