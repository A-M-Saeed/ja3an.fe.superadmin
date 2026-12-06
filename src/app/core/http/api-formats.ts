const CAIRO = 'Africa/Cairo'
const OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i

/**
 * Parses an ISO-8601 instant that carries an explicit offset (`Z`, `+00:00`,
 * `+02:00`), offset-aware. A string without an offset is rejected (null):
 * `Z` is never assumed.
 */
export function parseInstant(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value !== 'string' || !OFFSET.test(value.trim())) return null
  const date = new Date(value.trim())
  return Number.isNaN(date.getTime()) ? null : date
}

/** The Africa/Cairo calendar date (`yyyy-MM-dd`) of an instant. */
export function formatCairoDate(instant: Date | string | number): string {
  const date =
    typeof instant === 'string' ? parseInstant(instant) : new Date(instant)
  if (!date || Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO,
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export interface TimeOfDay {
  hours: number
  minutes: number
}

/** Parses an `HH:mm` string (24 h); null when it is not one. */
export function parseTime(value: unknown): TimeOfDay | null {
  if (typeof value !== 'string') return null
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim())
  return m ? { hours: Number(m[1]), minutes: Number(m[2]) } : null
}

/** Chart hour label (`HH:mm`, Cairo); same format as `parseTime`. */
export function parseHourLabel(value: unknown): TimeOfDay | null {
  return parseTime(value)
}

/** Type guard for string enums. */
export function isEnum<T extends string>(
  values: readonly T[],
  v: unknown
): v is T {
  return typeof v === 'string' && (values as readonly string[]).includes(v)
}

export type EnumOrRaw<T extends string> =
  { known: true; value: T } | { known: false; raw: string }

/** A known enum member, or the raw value to show as-is for an unknown one. */
export function enumOrRaw<T extends string>(
  values: readonly T[],
  v: unknown
): EnumOrRaw<T> {
  return isEnum(values, v)
    ? { known: true, value: v }
    : { known: false, raw: v == null ? '' : String(v) }
}
