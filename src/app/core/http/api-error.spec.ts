import { HttpErrorResponse } from '@angular/common/http'
import { TimeoutError } from 'rxjs'
import { ApiError, toApiError } from './api-error'

const http = (status: number, error: unknown = null) =>
  new HttpErrorResponse({ status, error, url: 'https://x/api/Test' })

const result = (
  code: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> => ({
  value: null,
  isSuccess: false,
  isFailure: true,
  error: { code, message: 'server text' },
  validationErrors: [],
  hasValidationErrors: false,
  ...extra
})

describe('toApiError', () => {
  it('decodes a Result failure with field errors', () => {
    const err = toApiError(
      http(
        400,
        result('', {
          validationErrors: [{ code: 'nameAr', message: 'too short' }],
          hasValidationErrors: true
        })
      )
    )
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(400)
    expect(err.code).toBe('Validation')
    expect(err.validationErrors).toEqual([
      { code: 'nameAr', message: 'too short' }
    ])
  })

  it('maps an empty-body 401 to Unauthenticated without parsing', () => {
    const err = toApiError(http(401, result('Should.Not.Read')))
    expect(err.code).toBe('Unauthenticated')
  })

  it('maps the 403 permission-denial body to Forbidden', () => {
    const err = toApiError(
      http(403, {
        error: 'Forbidden',
        permission: 'PlatformAdministration',
        message: 'no',
        timestamp: 't'
      })
    )
    expect(err.code).toBe('Forbidden')
    expect(err.permission).toBe('PlatformAdministration')
  })

  it('keeps a 403 Result as a business code with the holder (never Forbidden)', () => {
    const err = toApiError(
      http(
        403,
        result('Grant.NotHolder', {
          value: { holder: { id: 'g1', name: 'Sara' } }
        })
      )
    )
    expect(err.code).toBe('Grant.NotHolder')
    expect(err.holder).toEqual({ id: 'g1', name: 'Sara' })
  })

  it('reads value.holder of a Grant.NotHolder whatever else the value carries ({holder, expiresAt} on edit routes, the grant detail on Start/TakeOver/Complete)', () => {
    const holder = { id: 'g1', name: 'Sara' }
    const editRoute = toApiError(
      http(
        403,
        result('Grant.NotHolder', {
          value: { holder, expiresAt: '2026-12-12T10:00:00+02:00' }
        })
      )
    )
    const detail = toApiError(
      http(
        403,
        result('Grant.NotHolder', {
          value: {
            id: 'x',
            number: 7,
            status: 'InProgress',
            holder,
            version: 3,
            permissions: { canStart: false }
          }
        })
      )
    )
    expect(editRoute.holder).toEqual(holder)
    expect(detail.holder).toEqual(holder)
  })

  it('maps a 404 Result', () => {
    expect(toApiError(http(404, result('Restaurant.NotFound'))).code).toBe(
      'Restaurant.NotFound'
    )
    expect(toApiError(http(404)).code).toBe('NotFound')
  })

  it('keeps value.holder on a 409 Result', () => {
    const err = toApiError(
      http(
        409,
        result('Grant.AlreadyStarted', {
          value: { holder: { id: 'g2', name: 'Omar' } }
        })
      )
    )
    expect(err.status).toBe(409)
    expect(err.holder?.name).toBe('Omar')
  })

  it('ignores a holder on a code that does not carry one', () => {
    const err = toApiError(
      http(
        409,
        result('Grant.Expired', { value: { holder: { id: 'g', name: 'X' } } })
      )
    )
    expect(err.holder).toBeUndefined()
  })

  it('maps 500 ProblemDetails to Server and never reads detail', () => {
    const err = toApiError(
      http(500, { title: 'boom', detail: 'secret stack', status: 500 })
    )
    expect(err.code).toBe('Server')
    expect(JSON.stringify(err)).not.toContain('secret')
    expect(err.message).not.toContain('secret')
  })

  it('maps status 0 and timeouts to Network', () => {
    expect(toApiError(http(0)).code).toBe('Network')
    expect(toApiError(new TimeoutError()).code).toBe('Network')
  })

  it('maps an unknown shape to Unknown', () => {
    expect(toApiError(http(418, 'teapot')).code).toBe('Unknown')
    expect(toApiError(new Error('x')).code).toBe('Unknown')
    expect(toApiError(null).code).toBe('Unknown')
  })

  it('tolerates ProblemDetails with a code extension', () => {
    const err = toApiError(
      http(409, { title: 'Conflict', detail: 'hidden', code: 'Grant.Expired' })
    )
    expect(err.code).toBe('Grant.Expired')
    expect(err.message).toBe('Conflict')
  })

  it('passes an ApiError through unchanged', () => {
    const original = new ApiError({ status: 400, code: 'X' })
    expect(toApiError(original)).toBe(original)
  })

  it('never produces an ApiError for a 304 by contract (not an error)', () => {
    // The HTTP services map 304 to the cached copy and never call toApiError.
    // If it were called it would fall to the generic branch, not a business code.
    expect(toApiError(http(304)).code).toBe('Unknown')
  })
})
