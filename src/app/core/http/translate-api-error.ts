import { TranslocoService } from '@jsverse/transloco'
import { ApiError, HOLDER_CODES } from './api-error'

type Params = Record<string, unknown>

/** A dotted code such as `Grant.Expired`; never shown to a user. */
const RAW_KEY = /^[A-Za-z][\w-]*(\.[\w-]+)+$/

/** Translates `ERRORS.<key>`; null when the key has no text. */
function lookup(
  transloco: TranslocoService,
  key: string,
  params?: Params
): string | null {
  const full = `ERRORS.${key}`
  const text: unknown = transloco.translate(full, params)
  return typeof text === 'string' && text !== '' && text !== full ? text : null
}

function usableMessage(message: string | undefined): string | null {
  const m = message?.trim()
  return m && !RAW_KEY.test(m) ? m : null
}

/** Tolerant logo matching: `/Logo/` plus a type or size hint. */
function logoKey(err: ApiError): string | null {
  const sources = [
    err.code,
    err.message,
    ...err.validationErrors.flatMap((e) => [e.code, e.message])
  ]
  const text = sources.find((s) => /Logo/i.test(s))
  if (!text) return null
  if (/size|large|max|mb/i.test(text)) return 'Error.Restaurant.Logo.Size'
  if (/type|format|extension|png|jpe?g|invalid/i.test(text)) {
    return 'Error.Restaurant.Logo.Type'
  }
  return null
}

function outsideEgypt(err: ApiError): boolean {
  return (
    /OutsideEgypt$/.test(err.code) ||
    err.validationErrors.some((e) => /OutsideEgypt$/.test(e.code))
  )
}

/** Candidate keys for a property name such as `days[0].from`. */
function fieldKeys(prop: string): string[] {
  const noIndex = prop.replace(/\[\d+\]/g, '')
  const segments = noIndex.split('.').filter(Boolean)
  const keys = [prop, noIndex, ...segments.reverse()]
  return [...new Set(keys)]
}

/** Field errors by property name (`ERRORS.<property>`), first match wins. */
function fieldText(err: ApiError, transloco: TranslocoService): string | null {
  for (const e of err.validationErrors) {
    for (const key of fieldKeys(e.code)) {
      const text = lookup(transloco, key)
      if (text) return text
    }
  }
  return null
}

/**
 * Generic validation codes: the field texts come first. `AggregateError` is
 * the backend code of two or more field errors at once (one field error has
 * the property name as its code).
 */
const FIELD_FIRST_CODES = [
  'Validation',
  'AggregateError',
  'SuperAdmin.Validation.Failed'
]

/**
 * Resolves the user-facing text of an `ApiError` (research R5):
 * `ERRORS.<code>` (nested), then field errors by property name, then the
 * server message, then `ERRORS.Unknown`. Never returns a raw dotted key.
 */
export function translateApiError(
  err: ApiError,
  transloco: TranslocoService,
  params?: Params
): string {
  const defaults: Params = HOLDER_CODES.includes(err.code)
    ? { name: err.holder?.name }
    : {}
  const p = { ...defaults, ...params }

  const generic = FIELD_FIRST_CODES.includes(err.code)
  if (generic) {
    const field = fieldText(err, transloco)
    if (field) return field
  }

  const direct = lookup(transloco, err.code, p)
  if (direct) return direct

  if (outsideEgypt(err)) {
    const t = lookup(transloco, 'OutsideEgypt', p)
    if (t) return t
  }
  const logo = logoKey(err)
  if (logo) {
    const t = lookup(transloco, logo, p)
    if (t) return t
  }

  if (!generic) {
    const field = fieldText(err, transloco)
    if (field) return field
  }

  const message =
    usableMessage(err.message) ??
    err.validationErrors.map((e) => usableMessage(e.message)).find(Boolean)
  if (message) return message

  return lookup(transloco, 'Unknown') ?? ''
}
