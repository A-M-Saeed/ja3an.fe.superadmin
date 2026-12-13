import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import {
  KEEP_HTTP_ERROR,
  LONG_TIMEOUT,
  SKIP_RETRY
} from '@core/http/http-context'
import {
  DATA_QUALITY_ROUTE,
  dataQualityItemsRoute
} from './data-quality-routes'
import { itemsPage, report } from './testing/data-quality-fixtures'
import { DataQualityHttpService } from './data-quality-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

describe('DataQualityHttpService', () => {
  let svc: DataQualityHttpService
  let http: HttpTestingController
  const q = { from: '2026-10-30', to: '2026-11-28' }

  beforeEach(() => {
    svc = TestBed.inject(DataQualityHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('GETs DataQuality (proposed #31) with from and to only', async () => {
    const value = report()
    const p = firstValueFrom(svc.getDataQuality(q))
    const req = http.expectOne((r) =>
      r.url.endsWith('SuperAdmin/Revenue/DataQuality')
    )
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys().sort()).toEqual(['from', 'to'])
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('keeps both route strings in one constant', () => {
    expect(DATA_QUALITY_ROUTE).toBe('SuperAdmin/Revenue/DataQuality')
    expect(dataQualityItemsRoute('pendingTooLong')).toBe(
      'SuperAdmin/Revenue/DataQuality/pendingTooLong/Items'
    )
  })

  it('rejects the DataQuality call with an ApiError', async () => {
    const p = firstValueFrom(svc.getDataQuality(q))
    http
      .expectOne((r) => r.url.endsWith('SuperAdmin/Revenue/DataQuality'))
      .flush(
        {
          isFailure: true,
          isSuccess: false,
          error: { code: 'SuperAdmin.Forbidden', message: '' },
          validationErrors: [],
          hasValidationErrors: false,
          value: null
        },
        { status: 403, statusText: 'Forbidden' }
      )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
  })

  it('GETs the affected rows of a check (proposed #40), paged with the long timeout and no retry', async () => {
    const value = { ...itemsPage([]), pageNumber: 2, totalCount: 11 }
    const p = firstValueFrom(
      svc.getDataQualityItems('addonPurchaseStuck', {
        ...q,
        pageNumber: 2,
        pageSize: 10
      })
    )
    const req = http.expectOne((r) =>
      r.url.endsWith('SuperAdmin/Revenue/DataQuality/addonPurchaseStuck/Items')
    )
    expect(req.request.method).toBe('GET')
    expect(req.request.params.keys().sort()).toEqual([
      'from',
      'pageNumber',
      'pageSize',
      'to'
    ])
    expect(req.request.params.get('pageNumber')).toBe('2')
    expect(req.request.params.get('pageSize')).toBe('10')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.context.get(LONG_TIMEOUT)).toBe(true)
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('rejects the items call with the Result code', async () => {
    const p = firstValueFrom(
      svc.getDataQualityItems('taxMismatch', {
        ...q,
        pageNumber: 1,
        pageSize: 10
      })
    )
    http
      .expectOne((r) =>
        r.url.endsWith('SuperAdmin/Revenue/DataQuality/taxMismatch/Items')
      )
      .flush(
        {
          isFailure: true,
          isSuccess: false,
          error: { code: 'SuperAdmin.Revenue.InvalidCheckCode', message: '' },
          validationErrors: [],
          hasValidationErrors: false,
          value: null
        },
        { status: 400, statusText: 'Bad Request' }
      )
    const e = (await p.catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe('SuperAdmin.Revenue.InvalidCheckCode')
  })
})
