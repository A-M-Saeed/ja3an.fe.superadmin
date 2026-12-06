import { addDays, diffDays } from '@core/time/cairo-time'
import type { DateRange } from '@shared/models/period'

/** Number of days in `[from, to]`, both included. */
export function rangeLength(range: DateRange): number {
  return diffDays(range.to, range.from) + 1
}

/** The previous period: the same length, ending the day before `from`. */
export function previousRange(range: DateRange): DateRange {
  const length = rangeLength(range)
  return { from: addDays(range.from, -length), to: addDays(range.from, -1) }
}

/** Every day of the range, in order. */
export function daysOf(range: DateRange): string[] {
  return Array.from({ length: rangeLength(range) }, (_, i) =>
    addDays(range.from, i)
  )
}

/** Hourly series (one day) or daily series. */
export function isHourly(range: DateRange): boolean {
  return range.from === range.to
}
