import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { KEEP_HTTP_ERROR, SKIP_RETRY } from '@core/http/http-context'
import { GrantsHttpService } from './support-requests-http.service'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

const holderFailure = (code: string) => ({
  value: { holder: { id: 'h2', name: 'Two' } },
  isSuccess: false,
  isFailure: true,
  error: { code, message: '' },
  validationErrors: [],
  hasValidationErrors: false
})

describe('GrantsHttpService', () => {
  let svc: GrantsHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(GrantsHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const expectUrl = (suffix: string) =>
    http.expectOne((r) => r.url.endsWith(suffix))

  it('GETs New and keeps the error', async () => {
    const p = firstValueFrom(svc.getNew())
    const req = expectUrl('SuperAdmin/Grants/New')
    expect(req.request.method).toBe('GET')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    expect(req.request.headers.has('Idempotency-Key')).toBe(false)
    req.flush(ok({ serverNow: 'x', items: [] }))
    expect(await p).toEqual({ serverNow: 'x', items: [] })
  })

  it('GETs All with tab and paging and keeps the error', () => {
    svc.getAll({ tab: 'red', pageNumber: 2, pageSize: 10 }).subscribe()
    const req = expectUrl('SuperAdmin/Grants/All')
    expect(req.request.params.get('tab')).toBe('red')
    expect(req.request.params.get('pageNumber')).toBe('2')
    expect(req.request.params.get('pageSize')).toBe('10')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok({}))
  })

  it('GETs All with defaults', () => {
    svc.getAll({}).subscribe()
    const req = expectUrl('SuperAdmin/Grants/All')
    expect(req.request.params.get('tab')).toBe('all')
    expect(req.request.params.get('pageNumber')).toBe('1')
    expect(req.request.params.get('pageSize')).toBe('20')
    req.flush(ok({}))
  })

  it('GETs one grant', () => {
    svc.getGrant('g1').subscribe()
    const req = expectUrl('SuperAdmin/Grants/g1')
    expect(req.request.method).toBe('GET')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok({}))
  })

  it('GETs Changes with pageNumber and pageSize', () => {
    svc.getChanges('g1', 3, 50).subscribe()
    const req = expectUrl('SuperAdmin/Grants/g1/Changes')
    expect(req.request.params.get('pageNumber')).toBe('3')
    expect(req.request.params.get('pageSize')).toBe('50')
    expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
    req.flush(ok({}))
  })

  it('POSTs Start with the version, never retried, no Idempotency-Key', () => {
    svc.start('g1', 4).subscribe()
    const req = expectUrl('SuperAdmin/Grants/g1/Start')
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ version: 4 })
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    expect(req.request.headers.has('Idempotency-Key')).toBe(false)
    req.flush(ok({}))
  })

  it('POSTs TakeOver with version and expectedHolderId', () => {
    svc.takeOver('g1', 4, 'h1').subscribe()
    const req = expectUrl('SuperAdmin/Grants/g1/TakeOver')
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ version: 4, expectedHolderId: 'h1' })
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    expect(req.request.headers.has('Idempotency-Key')).toBe(false)
    req.flush(ok({}))
  })

  it('POSTs Complete with the version', () => {
    svc.complete('g1', 9).subscribe()
    const req = expectUrl('SuperAdmin/Grants/g1/Complete')
    expect(req.request.body).toEqual({ version: 9 })
    expect(req.request.context.get(SKIP_RETRY)).toBe(true)
    req.flush(ok({}))
  })

  it('keeps value.holder on a 409 Result body', async () => {
    const p = firstValueFrom(svc.takeOver('g1', 1, 'h1')).catch(
      (e: unknown) => e
    )
    expectUrl('SuperAdmin/Grants/g1/TakeOver').flush(
      holderFailure('Grant.HolderChanged'),
      { status: 409, statusText: 'Conflict' }
    )
    const err = (await p) as ApiError
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('Grant.HolderChanged')
    expect(err.holder).toEqual({ id: 'h2', name: 'Two' })
  })

  it('keeps value.holder on a 403 Grant.NotHolder body', async () => {
    const p = firstValueFrom(svc.complete('g1', 1)).catch((e: unknown) => e)
    expectUrl('SuperAdmin/Grants/g1/Complete').flush(
      holderFailure('Grant.NotHolder'),
      { status: 403, statusText: 'Forbidden' }
    )
    const err = (await p) as ApiError
    expect(err.code).toBe('Grant.NotHolder')
    expect(err.holder?.name).toBe('Two')
  })
})
