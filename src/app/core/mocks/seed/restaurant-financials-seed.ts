import {
  Expense,
  Shift,
  ShiftStatus
} from '@pages/restaurants/restaurant-financials.types'
import { mockNow } from '../mock-clock'
import { createSeededRandom, SeededRandom } from '../seeded-random'
import { getRestaurantDetailsSeed } from './restaurant-details-seed'
import { RESTAURANTS_SEED, seedCurrency } from './restaurants-seed'

/**
 * Mock-only financials seed: the COMPLETE shift and expense history of one
 * seeded restaurant (newest first, no cap, no period). The mock service
 * filters by the Cairo date of `openedAt` / `date`, computes `totals` over the
 * whole range, then cuts the lists at 1000 rows and sets `isTruncated`.
 *
 * `getFinancialsSeed(id)` returns fresh data (dates are relative to
 * `mockNow()`) or `undefined` for an unknown id.
 *
 * Seeded cases:
 * - every restaurant with branches: one shift per branch per day for the last
 *   45 days; the newest shift of the first branch is `Open` (null `closedAt`,
 *   `closingCash`, `expectedCash`, `difference`, note and review), a few are
 *   `PendingApproval`, every fifth closed one is reviewed; no closer field;
 * - "Abu Ali Grill" (`BIG_FINANCIALS_RESTAURANT`): three shifts per branch
 *   per day for the last 90 days, 1080 shifts, so a 90-day period (or longer)
 *   is truncated at 1000 while the default 30 days is not;
 * - "Empty Kitchen", restaurants without branches and zero-sales restaurants:
 *   empty arrays.
 * `openedAt` is `yyyy-MM-ddTHH:mm:00+02:00` between 05:00 and 21:00 so its
 * Cairo date is the stated day in winter and summer time.
 */

export const BIG_FINANCIALS_RESTAURANT = 'Abu Ali Grill'
export const BIG_FINANCIALS_SHIFT_COUNT = 1080

export interface FinancialsSeed {
  currency: string | null
  /** Newest `openedAt` first, then `id`. */
  shifts: Shift[]
  /** Newest `date` first, then `id`. */
  expenses: Expense[]
}

const OPENERS = ['Mona Hassan', 'Omar Ali', 'Sara Nabil', 'Youssef Adel']
const REVIEWERS = ['Omar Ali', 'Laila Mostafa']
const CATEGORIES = ['Supplies', 'Utilities', 'Maintenance', 'Packaging', null]
const NOTES = ['Packaging', 'Gas cylinder', 'Cleaning', null]
const DIFF_NOTES = ['Short in change', 'Counting error', 'Tip jar mixed in']

const two = (n: number): string => String(n).padStart(2, '0')
const round2 = (n: number): number => Math.round(n * 100) / 100

function dayAgo(daysAgo: number): string {
  const base = new Date(mockNow() + 2 * 3_600_000)
  base.setUTCDate(base.getUTCDate() - daysAgo)
  return base.toISOString().slice(0, 10)
}

const at = (day: string, hour: number, minute = 0): string =>
  `${day}T${two(hour)}:${two(minute)}:00+02:00`

function guid(rng: SeededRandom): string {
  const hex = (n: number): string =>
    Array.from({ length: n }, () => rng.int(0, 15).toString(16)).join('')
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${rng.pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`
}

function build(index: number): FinancialsSeed {
  const r = RESTAURANTS_SEED[index]
  const rng = createSeededRandom(555_000 + index * 6361)
  const details = getRestaurantDetailsSeed(r.id)
  const branches = details?.branches ?? []
  const result: FinancialsSeed = {
    currency: details?.settings.currency ?? seedCurrency(r),
    shifts: [],
    expenses: []
  }
  if (branches.length === 0 || r.zeroSales || r.reserved === 'empty') {
    return result
  }
  const big = r.nameEn === BIG_FINANCIALS_RESTAURANT
  const days = big ? 90 : 45
  const perDay = big ? 3 : 1
  const duration = big ? 4 : 8
  let first = true

  for (let d = 0; d < days; d++) {
    const day = dayAgo(d)
    branches.forEach((branch, b) => {
      for (let s = 0; s < perDay; s++) {
        const startHour = big ? [5, 11, 16][s] + (b % 2) : 9 + (b % 2)
        const isOpen = first && d >= 1
        first = first && !isOpen
        const pending = !isOpen && d >= 1 && d <= 3 && (d + b) % 3 === 0
        const status: ShiftStatus = isOpen
          ? 'Open'
          : pending
            ? 'PendingApproval'
            : 'Closed'
        const openingCash = rng.pick([300, 500, 500, 1000])
        const cashSales = round2(rng.float(800, 6000))
        const nonCashSales = round2(rng.float(500, 5000))
        const shift: Shift = {
          id: guid(rng),
          branchId: branch.id,
          branchNameAr: branch.nameAr,
          branchNameEn: branch.name,
          status,
          openedByName: rng.pick(OPENERS),
          openedAt: at(day, startHour, rng.int(0, 45)),
          closedAt: null,
          openingCash,
          closingCash: null,
          expectedCash: null,
          difference: null,
          differenceNote: null,
          cashSales,
          nonCashSales,
          reviewedByName: null,
          reviewedAt: null
        }
        if (status !== 'Open') {
          const expected = round2(openingCash + cashSales)
          const difference = rng.next() < 0.7 ? 0 : round2(rng.float(-300, 120))
          shift.closedAt = at(day, startHour + duration, rng.int(0, 45))
          shift.expectedCash = expected
          shift.difference = difference
          shift.closingCash = round2(expected + difference)
          shift.differenceNote = difference === 0 ? null : rng.pick(DIFF_NOTES)
          if (status === 'Closed' && d % 5 === 0) {
            shift.reviewedByName = rng.pick(REVIEWERS)
            shift.reviewedAt = at(day, startHour + duration + 1, 0)
          }
        }
        result.shifts.push(shift)
      }
    })
    if (d % 3 === 0) {
      const n = rng.int(1, 2)
      for (let e = 0; e < n; e++) {
        const note = rng.pick(NOTES)
        result.expenses.push({
          id: guid(rng),
          date: day,
          categoryName: rng.pick(CATEGORIES),
          amount: round2(rng.float(40, 900)),
          notes: note
        })
      }
    }
  }
  result.shifts.sort(
    (a, b) => b.openedAt.localeCompare(a.openedAt) || a.id.localeCompare(b.id)
  )
  result.expenses.sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
  )
  return result
}

/** Fresh full history for a seeded restaurant id, or `undefined`. */
export function getFinancialsSeed(id: string): FinancialsSeed | undefined {
  const index = RESTAURANTS_SEED.findIndex((r) => r.id === id)
  return index < 0 ? undefined : build(index)
}
