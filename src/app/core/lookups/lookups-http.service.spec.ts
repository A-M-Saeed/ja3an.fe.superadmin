import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
import { Lookups } from './lookups-api.types'
import { LookupsHttpService } from './lookups-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

const LOOKUPS: Lookups = {
  cuisines: [{ code: 'EGYPTIAN', nameAr: 'مصري', nameEn: 'Egyptian' }],
  priceRanges: [{ code: '$', nameAr: 'رخيص', nameEn: 'Cheap' }],
  businessTypes: [{ code: 'Cafe', nameAr: 'مقهى', nameEn: 'Cafe' }]
}

describe('LookupsHttpService', () => {
  let svc: LookupsHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(LookupsHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const req = () => http.expectOne((r) => r.url.endsWith('SuperAdmin/Lookups'))

  it('first call GETs SuperAdmin/Lookups with KEEP_HTTP_ERROR and no If-None-Match', async () => {
    const p = firstValueFrom(svc.getLookups())
    const r = req()
    expect(r.request.method).toBe('GET')
    expect(r.request.headers.has('If-None-Match')).toBe(false)
    expect(r.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    r.flush(ok(LOOKUPS), { headers: { ETag: '"v1"' } })
    expect(await p).toEqual(LOOKUPS)
  })

  it('repeat call sends If-None-Match and a 304 resolves to the cached copy', async () => {
    const first = firstValueFrom(svc.getLookups())
    req().flush(ok(LOOKUPS), { headers: { ETag: '"v1"' } })
    const cached = await first

    const p = firstValueFrom(svc.getLookups())
    const r = req()
    expect(r.request.headers.get('If-None-Match')).toBe('"v1"')
    r.flush(null, { status: 304, statusText: 'Not Modified' })
    expect(await p).toBe(cached)
  })

  it('a changed body replaces the cache and its ETag', async () => {
    const first = firstValueFrom(svc.getLookups())
    req().flush(ok(LOOKUPS), { headers: { ETag: '"v1"' } })
    await first
    const changed: Lookups = { ...LOOKUPS, cuisines: [] }
    const second = firstValueFrom(svc.getLookups())
    req().flush(ok(changed), { headers: { ETag: '"v2"' } })
    expect(await second).toEqual(changed)
    const third = firstValueFrom(svc.getLookups())
    const r = req()
    expect(r.request.headers.get('If-None-Match')).toBe('"v2"')
    r.flush(null, { status: 304, statusText: 'Not Modified' })
    expect(await third).toEqual(changed)
  })

  it('maps a failure to ApiError and never swallows a non-304 error', async () => {
    const p = firstValueFrom(svc.getLookups()).catch((e: unknown) => e)
    req().flush(null, { status: 500, statusText: 'Server Error' })
    const err = await p
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(500)
  })
})
