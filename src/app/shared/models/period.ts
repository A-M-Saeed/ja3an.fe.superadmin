import { addDays, diffDays, todayInCairo } from '@core/time/cairo-time'

export type PeriodPreset = 'today' | '7d' | '30d' | 'month' | 'custom'

/** Cairo days (`yyyy-MM-dd`), both ends inclusive. */
export interface DateRange {
  from: string
  to: string
}

/** The applied period: the preset that produced it and its Cairo range. */
export interface Period {
  preset: PeriodPreset
  range: DateRange
}

export const MAX_RANGE_DAYS = 366
export const DEFAULT_PRESET: PeriodPreset = '30d'
export const PERIOD_PRESETS: readonly PeriodPreset[] = [
  'today',
  '7d',
  '30d',
  'month',
  'custom'
]

export type RangeError = 'invalid' | 'order' | 'future' | 'tooLong'

/** Server codes of the Period custom errors (`order` shares `Invalid`). */
export const RANGE_ERROR_CODES: Record<RangeError, string> = {
  invalid: 'SuperAdmin.Range.Invalid',
  order: 'SuperAdmin.Range.Invalid',
  future: 'SuperAdmin.Range.FutureDate',
  tooLong: 'SuperAdmin.Range.TooLong'
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** True for a real calendar day written `yyyy-MM-dd`. */
export function isCairoDay(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = DAY.exec(value)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.toISOString().slice(0, 10) === value
}

/**
 * Validates a custom range against the Cairo `today`. Both ends are required;
 * a single-day range (`from === to`) is valid; 366 days are accepted.
 */
export function validateCustomRange(
  from: string | null | undefined,
  to: string | null | undefined,
  today: string = todayInCairo()
): RangeError | null {
  if (!isCairoDay(from) || !isCairoDay(to)) return 'invalid'
  if (from > to) return 'order'
  if (to > today) return 'future'
  if (diffDays(to, from) + 1 > MAX_RANGE_DAYS) return 'tooLong'
  return null
}

/**
 * The Cairo range of a preset. "Today" is read on every call, never cached.
 * `custom` uses the given range and falls back to `30d` when it is invalid.
 */
export function rangeForPreset(
  preset: PeriodPreset,
  custom?: Partial<DateRange> | null,
  now: Date | number = new Date()
): DateRange {
  const today = todayInCairo(now)
  switch (preset) {
    case 'today':
      return { from: today, to: today }
    case '7d':
      return { from: addDays(today, -6), to: today }
    case 'month':
      return { from: `${today.slice(0, 8)}01`, to: today }
    case 'custom':
      if (validateCustomRange(custom?.from, custom?.to, today) === null) {
        return { from: custom!.from!, to: custom!.to! }
      }
      return rangeForPreset(DEFAULT_PRESET, null, now)
    case '30d':
    default:
      return { from: addDays(today, -29), to: today }
  }
}

/** A `Period` for a preset (an invalid custom range falls back to `30d`). */
export function periodFor(
  preset: PeriodPreset,
  custom?: Partial<DateRange> | null,
  now: Date | number = new Date()
): Period {
  const range = rangeForPreset(preset, custom, now)
  const valid =
    preset === 'custom' &&
    validateCustomRange(custom?.from, custom?.to, todayInCairo(now)) === null
  return {
    preset: preset === 'custom' && !valid ? DEFAULT_PRESET : preset,
    range
  }
}

export function defaultPeriod(now: Date | number = new Date()): Period {
  return periodFor(DEFAULT_PRESET, null, now)
}

/**
 * Re-reads Cairo "today" for a preset period (so a page left open across
 * midnight never sends a stale range); a custom period is returned as is.
 * Call it at the start of every load.
 */
export function resolvePeriod(
  period: Period,
  now: Date | number = new Date()
): Period {
  return period.preset === 'custom'
    ? period
    : periodFor(period.preset, null, now)
}

export function isSamePeriod(a: Period, b: Period): boolean {
  return (
    a.preset === b.preset &&
    a.range.from === b.range.from &&
    a.range.to === b.range.to
  )
}
