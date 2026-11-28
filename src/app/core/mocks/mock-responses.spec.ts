import { toApiError } from '../http/api-error'
import {
  fail,
  failWithHolder,
  forbidden,
  instant,
  ok,
  resetInstantAlternation,
  serverError,
  unauthenticated
} from './mock-responses'

describe('mock responses', () => {
  it('ok builds the real success Result with an empty error object', () => {
    expect(ok(5)).toEqual({
      value: 5,
      isSuccess: true,
      isFailure: false,
      error: {},
      validationErrors: [],
      hasValidationErrors: false
    })
  })

  it('401 has an empty body and decodes to Unauthenticated', () => {
    const e = unauthenticated()
    expect(e.status).toBe(401)
    expect(e.error).toBeNull()
    expect(toApiError(e).code).toBe('Unauthenticated')
  })

  it('403 has the permission-denial body, not a Result', () => {
    const e = forbidden()
    expect(e.status).toBe(403)
    expect(Object.keys(e.error).sort()).toEqual([
      'error',
      'message',
      'permission',
      'timestamp'
    ])
    expect(e.error.isSuccess).toBeUndefined()
    const api = toApiError(e)
    expect(api.code).toBe('Forbidden')
    expect(api.permission).toBe('PlatformAdministration')
  })

  it('400 and 404 carry a failed Result with validation errors', () => {
    const e = fail('SuperAdmin.Validation.Failed', 400, [
      { code: 'q', message: 'too long' }
    ])
    expect(e.status).toBe(400)
    expect(e.error.isFailure).toBe(true)
    expect(e.error.hasValidationErrors).toBe(true)
    const api = toApiError(e)
    expect(api.code).toBe('SuperAdmin.Validation.Failed')
    expect(api.validationErrors).toEqual([{ code: 'q', message: 'too long' }])
    expect(toApiError(fail('Restaurant.NotFound', 404)).status).toBe(404)
  })

  it('409 carries value.holder', () => {
    const e = failWithHolder('Grant.AlreadyStarted', { id: 'b', name: 'B' })
    expect(e.status).toBe(409)
    expect(e.error.value.holder).toEqual({ id: 'b', name: 'B' })
    expect(toApiError(e).holder).toEqual({ id: 'b', name: 'B' })
  })

  it('500 is ProblemDetails and decodes to Server', () => {
    const e = serverError()
    expect(e.status).toBe(500)
    expect(e.error.title).toBeDefined()
    expect(toApiError(e).code).toBe('Server')
  })

  it('has no 304 marker', () => {
    const all = [unauthenticated(), forbidden(), serverError(), fail('x', 400)]
    expect(all.some((e) => e.status === 304)).toBe(false)
  })

  it('instant alternates +00:00 and +02:00 and keeps the same moment', () => {
    resetInstantAlternation()
    const ms = Date.UTC(2026, 10, 28, 10, 15, 0)
    const a = instant(ms)
    const b = instant(ms)
    expect(a).toBe('2026-11-28T10:15:00.000+00:00')
    expect(b).toBe('2026-11-28T12:15:00.000+02:00')
    expect(new Date(a).getTime()).toBe(ms)
    expect(new Date(b).getTime()).toBe(ms)
    expect(instant(ms)).toMatch(/\+00:00$/)
  })
})
