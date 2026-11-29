import { diffDays, todayInCairo } from '../time/cairo-time'
import { mockNow } from './mock-clock'
import { fail } from './mock-responses'

/** Mock-only: shared validation of `from` / `to` date pairs. */

export const MAX_RANGE_DAYS = 366

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** True for a real `yyyy-MM-dd` calendar date. */
export function isCairoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = DAY.exec(value)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.toISOString().slice(0, 10) === value
}

/** "Today" in Cairo on the mock clock. */
export function mockToday(): string {
  return todayInCairo(mockNow())
}

/**
 * Validates an inclusive Cairo date range as the server does. Throws the 400
 * `Result` failure `SuperAdmin.Range.Invalid` (malformed or `from > to`),
 * `SuperAdmin.Range.FutureDate` (`to` after today in Cairo) or
 * `SuperAdmin.Range.TooLong` (more than 366 days).
 */
export function assertValidRange(from: string, to: string): void {
  if (!isCairoDate(from) || !isCairoDate(to) || from > to) {
    throw fail('SuperAdmin.Range.Invalid', 400)
  }
  if (to > mockToday()) throw fail('SuperAdmin.Range.FutureDate', 400)
  if (diffDays(to, from) + 1 > MAX_RANGE_DAYS) {
    throw fail('SuperAdmin.Range.TooLong', 400)
  }
}

/**
 * Validates the optional `signedUpFrom` / `signedUpTo` pair of the users
 * mock: `Range.Invalid` (malformed, or from after to) and `Range.FutureDate`,
 * with no 366-day cap. A missing value is not validated.
 */
export function assertValidSignedUpRange(
  from: string | null | undefined,
  to: string | null | undefined
): void {
  const has = (v: string | null | undefined): v is string =>
    v !== null && v !== undefined && v !== ''
  if ((has(from) && !isCairoDate(from)) || (has(to) && !isCairoDate(to))) {
    throw fail('SuperAdmin.Range.Invalid', 400)
  }
  if (has(from) && has(to) && from > to) {
    throw fail('SuperAdmin.Range.Invalid', 400)
  }
  const today = mockToday()
  if ((has(to) && to > today) || (has(from) && from > today)) {
    throw fail('SuperAdmin.Range.FutureDate', 400)
  }
}
