import { HttpErrorResponse } from '@angular/common/http'

export interface ApiFieldError {
  code: string
  message: string
}

export interface ApiHolder {
  id: string
  name: string
}

/** Codes whose failed Result body carries `value.holder`. */
export const HOLDER_CODES: readonly string[] = [
  'Grant.AlreadyStarted',
  'Grant.HolderChanged',
  'Grant.NotHolder'
]

export interface ApiErrorInit {
  status: number
  code: string
  message?: string
  validationErrors?: ApiFieldError[]
  holder?: ApiHolder
  permission?: string
}

/** The real `Result<T>` failure, decoded (data-model.md ApiError). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly validationErrors: ApiFieldError[]
  readonly holder?: ApiHolder
  readonly permission?: string

  constructor(init: ApiErrorInit) {
    super(init.message ?? '')
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.validationErrors = init.validationErrors ?? []
    this.holder = init.holder
    this.permission = init.permission
  }
}

type Rec = Record<string, unknown>

const isRec = (v: unknown): v is Rec =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v : undefined

function readFieldErrors(v: unknown): ApiFieldError[] {
  if (!Array.isArray(v)) return []
  return v.filter(isRec).map((e) => ({
    code: str(e['code']) ?? '',
    message: str(e['message']) ?? ''
  }))
}

function readHolder(code: string, value: unknown): ApiHolder | undefined {
  if (!HOLDER_CODES.includes(code) || !isRec(value)) return undefined
  const h = value['holder']
  if (!isRec(h)) return undefined
  const id = str(h['id'])
  const name = str(h['name'])
  return id && name ? { id, name } : undefined
}

/** True for a body shaped like the real `Result<T>` failure. */
export function isResultBody(body: unknown): body is Rec {
  return (
    isRec(body) &&
    (typeof body['isSuccess'] === 'boolean' ||
      typeof body['isFailure'] === 'boolean' ||
      (isRec(body['error']) && 'validationErrors' in body))
  )
}

/** Decodes a failed `Result` body (also used by `unwrap` for a 200 failure). */
export function apiErrorFromResult(body: Rec, status: number): ApiError {
  const error = isRec(body['error']) ? body['error'] : {}
  const validationErrors = readFieldErrors(body['validationErrors'])
  const rawCode = str(error['code'])
  const code =
    rawCode ?? (validationErrors.length > 0 ? 'Validation' : 'Unknown')
  return new ApiError({
    status,
    code,
    message: str(error['message']),
    validationErrors,
    holder: readHolder(code, body['value'])
  })
}

/** ValidationProblemDetails `errors: { Property: [messages] }`. */
function fromProblemErrors(errors: Rec): ApiFieldError[] {
  const out: ApiFieldError[] = []
  for (const [prop, msgs] of Object.entries(errors)) {
    const first = Array.isArray(msgs) ? str(msgs[0]) : str(msgs)
    out.push({
      code: prop.charAt(0).toLowerCase() + prop.slice(1),
      message: first ?? ''
    })
  }
  return out
}

function isTimeout(err: unknown): boolean {
  return isRec(err) && err['name'] === 'TimeoutError'
}

/**
 * Maps any failure to an `ApiError` (research R5). Never called for a 304:
 * the HTTP services treat it as "use the cached copy".
 */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err
  if (isTimeout(err)) return new ApiError({ status: 0, code: 'Network' })
  if (!(err instanceof HttpErrorResponse)) {
    return new ApiError({ status: 0, code: 'Unknown' })
  }

  const status = err.status
  const body: unknown = err.error

  if (status === 0) return new ApiError({ status, code: 'Network' })
  // 401: the body is empty and is never parsed.
  if (status === 401) return new ApiError({ status, code: 'Unauthenticated' })
  // 500 is ProblemDetails; `detail` leaks internals and is never read.
  if (status >= 500) return new ApiError({ status, code: 'Server' })

  if (isResultBody(body)) return apiErrorFromResult(body, status)

  if (isRec(body)) {
    // 403 permission denial: { error: 'Forbidden', permission, message, timestamp }
    if (status === 403) {
      return new ApiError({
        status,
        code: 'Forbidden',
        message: str(body['message']),
        permission: str(body['permission'])
      })
    }
    // ProblemDetails with a `code` extension (a later backend change).
    const code = str(body['code'])
    if (code) {
      return new ApiError({
        status,
        code,
        message: str(body['title']),
        validationErrors: isRec(body['errors'])
          ? fromProblemErrors(body['errors'])
          : []
      })
    }
    if (isRec(body['errors'])) {
      return new ApiError({
        status,
        code: 'Validation',
        validationErrors: fromProblemErrors(body['errors'])
      })
    }
  }

  if (status === 403) return new ApiError({ status, code: 'Forbidden' })
  if (status === 404) return new ApiError({ status, code: 'NotFound' })
  return new ApiError({ status, code: 'Unknown' })
}
