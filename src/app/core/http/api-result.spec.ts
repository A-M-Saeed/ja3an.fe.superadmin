import { ApiError } from './api-error'
import { Result, unwrap } from './api-result'

describe('unwrap', () => {
  it('returns value on success', () => {
    const res: Result<{ a: number }> = {
      value: { a: 1 },
      isSuccess: true,
      isFailure: false,
      error: { code: '', message: '' },
      validationErrors: [],
      hasValidationErrors: false
    }
    expect(unwrap(res)).toEqual({ a: 1 })
  })

  it('throws the decoded ApiError on failure', () => {
    const res: Result<null> = {
      value: null,
      isSuccess: false,
      isFailure: true,
      error: { code: 'Grant.Expired', message: 'expired' },
      validationErrors: [],
      hasValidationErrors: false
    }
    expect.assertions(3)
    try {
      unwrap(res)
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError)
      expect((e as ApiError).code).toBe('Grant.Expired')
      expect((e as ApiError).status).toBe(200)
    }
  })
})
