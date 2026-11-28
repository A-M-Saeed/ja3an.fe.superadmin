import { apiErrorFromResult } from './api-error'

/** The real backend envelope. On success `error` is `{}`, never null. */
export interface Result<T> {
  value: T
  isSuccess: boolean
  isFailure: boolean
  error: { code: string; message: string }
  validationErrors: { code: string; message: string }[]
  hasValidationErrors: boolean
}

/** Returns `res.value`, or throws the decoded `ApiError` when `isFailure`. */
export function unwrap<T>(res: Result<T>): T {
  if (res.isFailure) {
    throw apiErrorFromResult(res as unknown as Record<string, unknown>, 200)
  }
  return res.value
}
