import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
import { BranchOption, RestaurantOption } from './restaurant-options-api.types'
import { RestaurantOptionsHttpService } from './restaurant-options-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

const LIST: RestaurantOption[] = [
  {
    id: 'a',
    nameAr: 'مطعم',
    nameEn: 'Resto',
    isActive: true,
    currency: 'EGP',
    branchCount: 1
  }
]

describe('RestaurantOptionsHttpService', () => {
  let svc: RestaurantOptionsHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(RestaurantOptionsHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const optionsReq = () =>
    http.expectOne((r) => r.url.endsWith('SuperAdmin/Restaurants/Options'))

  it('first call stores body and ETag, sends no If-None-Match', async () => {
    const p = firstValueFrom(svc.getOptions())
    const req = optionsReq()
    expect(req.request.method).toBe('GET')
    expect(req.request.headers.has('If-None-Match')).toBe(false)
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(LIST), { headers: { ETag: '"v1"' } })
    expect(await p).toEqual(LIST)
  })

  it('repeat call sends If-None-Match and a 304 resolves to the cached list', async () => {
    const first = firstValueFrom(svc.getOptions())
    optionsReq().flush(ok(LIST), { headers: { ETag: '"v1"' } })
    const cached = await first

    const p = firstValueFrom(svc.getOptions())
    const req = optionsReq()
    expect(req.request.headers.get('If-None-Match')).toBe('"v1"')
    req.flush(null, { status: 304, statusText: 'Not Modified' })
    expect(await p).toBe(cached)
  })

  it('a changed list replaces the cache and its ETag', async () => {
    const first = firstValueFrom(svc.getOptions())
    optionsReq().flush(ok(LIST), { headers: { ETag: '"v1"' } })
    await first
    const second = firstValueFrom(svc.getOptions())
    optionsReq().flush(ok([]), { headers: { ETag: '"v2"' } })
    expect(await second).toEqual([])
    const third = firstValueFrom(svc.getOptions())
    const req = optionsReq()
    expect(req.request.headers.get('If-None-Match')).toBe('"v2"')
    req.flush(null, { status: 304, statusText: 'Not Modified' })
    expect(await third).toEqual([])
  })

  it('maps a failure to ApiError and never swallows a non-304 error', async () => {
    const p = firstValueFrom(svc.getOptions()).catch((e: unknown) => e)
    optionsReq().flush(null, { status: 500, statusText: 'Server Error' })
    const err = await p
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(500)
  })

  it('GETs Branches of one restaurant with KEEP_HTTP_ERROR and unwraps', async () => {
    const value: BranchOption[] = [
      { id: 'b1', nameAr: 'فرع', nameEn: 'Branch' }
    ]
    const p = firstValueFrom(svc.getBranches('r-1'))
    const req = http.expectOne((r) =>
      r.url.endsWith('SuperAdmin/Restaurants/r-1/Branches')
    )
    expect(req.request.method).toBe('GET')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok(value))
    expect(await p).toEqual(value)
  })

  it('maps a 404 on Branches to ApiError', async () => {
    const p = firstValueFrom(svc.getBranches('zzz')).catch((e: unknown) => e)
    http
      .expectOne((r) => r.url.endsWith('SuperAdmin/Restaurants/zzz/Branches'))
      .flush(
        {
          value: null,
          isSuccess: false,
          isFailure: true,
          error: { code: 'Restaurant.NotFound', message: 'x' },
          validationErrors: [],
          hasValidationErrors: false
        },
        { status: 404, statusText: 'Not Found' }
      )
    const err = (await p) as ApiError
    expect(err.status).toBe(404)
    expect(err.code).toBe('Restaurant.NotFound')
  })

  it('has no search call', () => {
    expect('search' in svc).toBe(false)
  })
})
