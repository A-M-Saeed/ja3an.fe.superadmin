import { mockNow } from '@core/mocks/mock-clock'
import { mockToday } from '@core/mocks/mock-range'
import { createSeededRandom } from '@core/mocks/seeded-random'
import {
  RESTAURANTS_SEED,
  SeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { addDays, cairoTimeOf, diffDays } from '@core/time/cairo-time'

/**
 * Mock sales data (FE-T142). Per restaurant and Cairo day: orders (with the
 * branch and the hour), refunds and recorded expenses, all in the restaurant
 * currency (never converted). Generated lazily and deterministically from the
 * restaurant id and the date, so the same day always holds the same rows.
 *
 * "Sales" counts EVERY order that is `sale` (every non-cancelled, non-test
 * order). Rows of kind `cancelled` and `test` are flagged rows that every
 * sales figure excludes (FR-028).
 */
export type MockOrderKind = 'sale' | 'cancelled' | 'test'

export interface MockOrder {
  /** Branch of the order; `null` for a restaurant without branches. */
  branchId: string | null
  /** Cairo hour 0..23. */
  hour: number
  /** Money in the restaurant currency, two decimals. */
  amount: number
  kind: MockOrderKind
}

/** A refund (by processed date) or a recorded expense (by created date). */
export interface MockMoneyOut {
  branchId: string | null
  hour: number
  amount: number
}

export interface MockSalesDay {
  orders: MockOrder[]
  refunds: MockMoneyOut[]
  expenses: MockMoneyOut[]
}

/** The seeded window: 365 days before today, and today itself. */
export const SALES_SEED_DAYS = 365
/** Days before today of the hand-checkable known day. */
export const KNOWN_SALES_DAY_DAYS_BEFORE = 30
/** Days before today of the known negative-net day. */
export const NEGATIVE_NET_DAY_DAYS_BEFORE = 31

export const KNOWN_SALES_RESTAURANT_NAME = 'Al Sham Restaurant'
export const NEGATIVE_NET_RESTAURANT_NAME = 'Cairo Kebab'

const round2 = (n: number): number => Math.round(n * 100) / 100

function hashOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0
  }
  return h
}

const EMPTY: MockSalesDay = { orders: [], refunds: [], expenses: [] }

function seedByName(name: string): SeedRestaurant {
  const found = RESTAURANTS_SEED.find((r) => r.nameEn === name)
  if (!found) throw new Error(`seed restaurant missing: ${name}`)
  return found
}

/**
 * The known day, exactly (Al Sham Restaurant, 3 branches A, B, C; amounts
 * EGP):
 * - 3 normal orders of 100.00 (A 10:00, A 12:00, B 20:00) -> sales 300.00
 *   (A 200.00, B 100.00);
 * - 1 cancelled order of 500.00 (A 13:00) and 1 test order of 900.00
 *   (A 14:00): excluded;
 * - 1 refund of 20.00 (A 15:00) and 1 recorded expense of 30.00 (B 16:00)
 *   -> net sales 300 - 20 - 30 = 250.00 (A 180.00, B 70.00).
 */
function knownDay(): MockSalesDay {
  const [a, b] = seedByName(KNOWN_SALES_RESTAURANT_NAME).branches
  return {
    orders: [
      { branchId: a.id, hour: 10, amount: 100, kind: 'sale' },
      { branchId: a.id, hour: 12, amount: 100, kind: 'sale' },
      { branchId: b.id, hour: 20, amount: 100, kind: 'sale' },
      { branchId: a.id, hour: 13, amount: 500, kind: 'cancelled' },
      { branchId: a.id, hour: 14, amount: 900, kind: 'test' }
    ],
    refunds: [{ branchId: a.id, hour: 15, amount: 20 }],
    expenses: [{ branchId: b.id, hour: 16, amount: 30 }]
  }
}

/**
 * The negative net day (Cairo Kebab): one sale of 50.00 and an expense of
 * 80.00 -> sales 50.00, net sales -30.00.
 */
function negativeNetDay(): MockSalesDay {
  const [a] = seedByName(NEGATIVE_NET_RESTAURANT_NAME).branches
  return {
    orders: [{ branchId: a.id, hour: 11, amount: 50, kind: 'sale' }],
    refunds: [],
    expenses: [{ branchId: a.id, hour: 18, amount: 80 }]
  }
}

function generate(restaurant: SeedRestaurant, date: string): MockSalesDay {
  const rnd = createSeededRandom(hashOf(`${restaurant.id}|${date}`))
  // Restaurant size 1..4 scales the order amounts; stable per restaurant.
  const size = 1 + (hashOf(restaurant.id) % 4)
  const branchIds = restaurant.branches.map((b) => b.id)
  const branch = (): string | null =>
    branchIds.length ? rnd.pick(branchIds) : null
  const money = (min: number, max: number): number =>
    round2(rnd.float(min, max))

  const day: MockSalesDay = { orders: [], refunds: [], expenses: [] }
  const zero = restaurant.zeroSales

  const saleCount = zero ? 0 : rnd.int(0, 6)
  for (let i = 0; i < saleCount; i++) {
    day.orders.push({
      branchId: branch(),
      hour: rnd.int(9, 23),
      amount: money(40, 150 * size),
      kind: 'sale'
    })
  }
  // Cancelled and test orders also exist for zero-sales restaurants: they
  // are the reason such a restaurant still shows zero.
  if (rnd.int(1, zero ? 2 : 4) === 1) {
    day.orders.push({
      branchId: branch(),
      hour: rnd.int(9, 23),
      amount: money(50, 800),
      kind: 'cancelled'
    })
  }
  if (rnd.int(1, zero ? 2 : 5) === 1) {
    day.orders.push({
      branchId: branch(),
      hour: rnd.int(9, 23),
      amount: money(100, 1000),
      kind: 'test'
    })
  }
  if (!zero && saleCount > 0 && rnd.int(1, 6) === 1) {
    day.refunds.push({
      branchId: branch(),
      hour: rnd.int(9, 23),
      amount: money(10, 60 * size)
    })
  }
  if (!zero && rnd.int(1, 4) === 1) {
    day.expenses.push({
      branchId: branch(),
      hour: rnd.int(8, 22),
      amount: money(20, 120 * size)
    })
  }
  return day
}

const cache = new Map<string, MockSalesDay>()

/**
 * The rows of one restaurant on one Cairo day: empty outside the 12-month
 * window (and for any future day), the exact known rows on the two fixed
 * days, generated otherwise.
 */
export function salesDay(
  restaurant: SeedRestaurant,
  date: string,
  today: string = mockToday()
): MockSalesDay {
  const back = diffDays(today, date)
  if (back < 0 || back > SALES_SEED_DAYS) return EMPTY
  if (restaurant.nameEn === KNOWN_SALES_RESTAURANT_NAME) {
    if (back === KNOWN_SALES_DAY_DAYS_BEFORE) return knownDay()
  }
  if (restaurant.nameEn === NEGATIVE_NET_RESTAURANT_NAME) {
    if (back === NEGATIVE_NET_DAY_DAYS_BEFORE) return negativeNetDay()
  }
  const key = `${restaurant.id}|${date}`
  let day = cache.get(key)
  if (!day) {
    day = generate(restaurant, date)
    cache.set(key, day)
  }
  if (date !== today) return day
  // Nothing has happened yet in the later hours of today.
  const nowHour = Number(cairoTimeOf(mockNow()).slice(0, 2))
  const past = <T extends { hour: number }>(rows: T[]): T[] =>
    rows.filter((r) => r.hour <= nowHour)
  return {
    orders: past(day.orders),
    refunds: past(day.refunds),
    expenses: past(day.expenses)
  }
}

/** The known day (`yyyy-MM-dd`) for the current mock today. */
export function knownSalesDate(today: string = mockToday()): string {
  return addDays(today, -KNOWN_SALES_DAY_DAYS_BEFORE)
}

/** The negative net day (`yyyy-MM-dd`) for the current mock today. */
export function negativeNetDate(today: string = mockToday()): string {
  return addDays(today, -NEGATIVE_NET_DAY_DAYS_BEFORE)
}
