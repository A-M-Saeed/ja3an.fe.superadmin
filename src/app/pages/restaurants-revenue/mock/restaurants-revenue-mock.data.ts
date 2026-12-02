import { mockNow } from '@core/mocks/mock-clock'
import { mockToday } from '@core/mocks/mock-range'
import { createSeededRandom } from '@core/mocks/seeded-random'
import {
  RESTAURANTS_SEED,
  SeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { addDays, cairoTimeOf, diffDays } from '@core/time/cairo-time'

/**
 * Mock dashboard data. Per restaurant and Cairo day: orders with branch, hour,
 * channel, order type, payment method, accept and completion times, items and
 * an optional refund, all in the restaurant currency (never converted).
 * Generated lazily and deterministically from the restaurant id and the date,
 * so the same day always holds the same rows.
 *
 * Revenue counts only `sale` orders. `rejected` (turned down by staff),
 * `cancelled`, `test`, `deleted` and `inactive` orders are flagged rows that no
 * revenue or refund figure counts; a rejected order is a cancelled order with
 * a recorded reason.
 */
export type MockOrderKind =
  'sale' | 'rejected' | 'cancelled' | 'test' | 'deleted' | 'inactive'
export type MockChannel = 'Website' | 'App' | 'QrTable' | 'Pos'
export type MockOrderType =
  'Delivery' | 'Pickup' | 'DineIn' | 'Takeaway' | 'Other'
export type MockPayment = 'Online' | 'Cash' | 'Other'

export interface MockLine {
  itemId: string
  qty: number
  /** Unit price, two decimals. */
  price: number
}

export interface MockOrder {
  /** Branch of the order; `null` for a restaurant without branches. */
  branchId: string | null
  /** Cairo hour 0..23. */
  hour: number
  /** Order total in the restaurant currency, two decimals. */
  amount: number
  kind: MockOrderKind
  channel: MockChannel
  type: MockOrderType
  payment: MockPayment
  /** Seconds from placing to accepting (sale orders). */
  acceptSeconds: number | null
  /** Seconds from accepting to completing (sale orders). */
  completeSeconds: number | null
  rejectReason: string | null
  lines: MockLine[]
  /** Refunded amount, or 0. */
  refund: number
  /** The refund failed and needs attention. */
  refundIssue: boolean
}

export interface MockItem {
  id: string
  nameEn: string
  nameAr: string
  price: number
}

/** The seeded window: 365 days before today, and today itself. */
export const REVENUE_SEED_DAYS = 365
/** Days before today of the hand-checkable known day. */
export const KNOWN_DAY_DAYS_BEFORE = 30
export const KNOWN_RESTAURANT_NAME = 'Al Sham Restaurant'

export const REJECT_REASONS = [
  'Too busy',
  'Item unavailable',
  'Outside delivery area',
  'Closing soon'
] as const

const CATALOG: [string, string, number][] = [
  ['Mixed grill', 'مشاوي مشكلة', 180],
  ['Chicken shawarma', 'شاورما دجاج', 70],
  ['Beef burger', 'برجر لحم', 95],
  ['Margherita pizza', 'بيتزا مارجريتا', 110],
  ['Koshary', 'كشري', 45],
  ['Falafel sandwich', 'ساندوتش فلافل', 25],
  ['Caesar salad', 'سلطة سيزر', 65],
  ['Grilled fish', 'سمك مشوي', 150],
  ['Pasta alfredo', 'باستا ألفريدو', 105],
  ['Umm Ali', 'أم علي', 55],
  ['Fresh juice', 'عصير طازج', 35],
  ['Lentil soup', 'شوربة عدس', 30]
]

const round2 = (n: number): number => Math.round(n * 100) / 100

function hashOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0
  }
  return h
}

/** A deterministic, well-formed v4 GUID for a text. */
export function guidOf(text: string): string {
  const hex = (salt: string): string =>
    hashOf(`${salt}|${text}`).toString(16).padStart(8, '0')
  const a = hex('a')
  const b = hex('b')
  const c = hex('c')
  const d = hex('d')
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-8${c.slice(1, 4)}-${c.slice(4)}${d}`
}

const menuCache = new Map<string, MockItem[]>()

/** Eight menu items of a restaurant, stable per restaurant id. */
export function menuOf(restaurant: SeedRestaurant): MockItem[] {
  let menu = menuCache.get(restaurant.id)
  if (!menu) {
    const offset = hashOf(restaurant.id) % CATALOG.length
    menu = Array.from({ length: 8 }, (_, i) => {
      const [nameEn, nameAr, price] = CATALOG[(offset + i) % CATALOG.length]
      return { id: guidOf(`${restaurant.id}|item${i}`), nameEn, nameAr, price }
    })
    menuCache.set(restaurant.id, menu)
  }
  return menu
}

function weighted<T>(
  rnd: ReturnType<typeof createSeededRandom>,
  options: readonly (readonly [T, number])[]
): T {
  const total = options.reduce((sum, [, w]) => sum + w, 0)
  let at = rnd.next() * total
  for (const [value, weight] of options) {
    at -= weight
    if (at < 0) return value
  }
  return options[options.length - 1][0]
}

const CHANNELS = [
  ['Website', 45],
  ['App', 35],
  ['QrTable', 12],
  ['Pos', 8]
] as const
const TYPES = [
  ['Delivery', 50],
  ['Pickup', 20],
  ['DineIn', 18],
  ['Takeaway', 8],
  ['Other', 4]
] as const
const PAYMENTS = [
  ['Online', 52],
  ['Cash', 44],
  ['Other', 4]
] as const
const KINDS = [
  ['sale', 88],
  ['rejected', 5],
  ['cancelled', 4],
  ['test', 3]
] as const
/** Lunch and dinner peaks. */
const HOURS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 1],
  [10, 2],
  [11, 3],
  [12, 5],
  [13, 8],
  [14, 8],
  [15, 5],
  [16, 3],
  [17, 3],
  [18, 4],
  [19, 6],
  [20, 9],
  [21, 9],
  [22, 6],
  [23, 3]
]

function linesTotal(lines: MockLine[]): number {
  return round2(lines.reduce((sum, l) => sum + l.qty * l.price, 0))
}

function generate(restaurant: SeedRestaurant, date: string): MockOrder[] {
  const rnd = createSeededRandom(hashOf(`${restaurant.id}|${date}`))
  // Restaurant size 1..4 scales the daily volume; stable per restaurant.
  const size = 1 + (hashOf(restaurant.id) % 4)
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  // Friday and Saturday are the busiest days.
  const boost = weekday === 5 || weekday === 6 ? 2 : 0
  const menu = menuOf(restaurant)
  const branchIds = restaurant.branches.map((b) => b.id)
  const orders: MockOrder[] = []
  const count = restaurant.zeroSales
    ? rnd.int(0, 2)
    : rnd.int(0, 3 + size * 2 + boost)
  for (let i = 0; i < count; i++) {
    const kind = restaurant.zeroSales
      ? rnd.pick(['cancelled', 'test'] as const)
      : weighted<MockOrderKind>(rnd, KINDS)
    const lineCount = rnd.int(1, 3)
    const lines: MockLine[] = Array.from({ length: lineCount }, () => {
      const item = rnd.pick(menu)
      return {
        itemId: item.id,
        qty: rnd.int(1, 2 + (size > 2 ? 1 : 0)),
        price: item.price
      }
    })
    const sale = kind === 'sale'
    const amount = linesTotal(lines)
    const refund =
      sale && rnd.int(1, 25) === 1 ? round2(amount * rnd.float(0.3, 1)) : 0
    orders.push({
      branchId: branchIds.length ? rnd.pick(branchIds) : null,
      hour: weighted<number>(rnd, HOURS),
      amount,
      kind,
      channel: weighted<MockChannel>(rnd, CHANNELS),
      type: weighted<MockOrderType>(rnd, TYPES),
      payment: weighted<MockPayment>(rnd, PAYMENTS),
      acceptSeconds: sale ? rnd.int(40, 900) : null,
      completeSeconds: sale ? rnd.int(600, 3600) : null,
      rejectReason: kind === 'rejected' ? rnd.pick(REJECT_REASONS) : null,
      lines,
      refund,
      refundIssue: refund > 0 && rnd.int(1, 4) === 1
    })
  }
  return orders
}

function seedByName(name: string): SeedRestaurant {
  const found = RESTAURANTS_SEED.find((r) => r.nameEn === name)
  if (!found) throw new Error(`seed restaurant missing: ${name}`)
  return found
}

/**
 * The known day, exactly (Al Sham Restaurant, branches A and B; EGP):
 * three sale orders of 100.00 (A 10:00 Website Delivery Online, A 12:00 App
 * Pickup Cash, B 20:00 Website DineIn Online) -> revenue 300.00, 3 orders,
 * average order 100.00; accept times 120 s, 300 s, 60 s (median 120 s) and
 * completion 1500 s, 1200 s, 1800 s (median 1500 s); a cancelled order of
 * 500.00 and a test order of 900.00 (never counted); one rejected order
 * ("Too busy", B 15:00); a refund of 20.00 on the first order (the only
 * refund that counts). A deleted order and an inactive order of the day carry
 * refunds too (35.00 and 15.00) that no refund figure counts.
 */
function knownDay(): MockOrder[] {
  const restaurant = seedByName(KNOWN_RESTAURANT_NAME)
  const [a, b] = restaurant.branches
  const item = menuOf(restaurant)[0]
  const sale = (
    branchId: string,
    hour: number,
    channel: MockChannel,
    type: MockOrderType,
    payment: MockPayment,
    acceptSeconds: number,
    completeSeconds: number,
    refund = 0
  ): MockOrder => ({
    branchId,
    hour,
    amount: 100,
    kind: 'sale',
    channel,
    type,
    payment,
    acceptSeconds,
    completeSeconds,
    rejectReason: null,
    lines: [{ itemId: item.id, qty: 1, price: 100 }],
    refund,
    refundIssue: false
  })
  const flagged = (
    kind: MockOrderKind,
    branchId: string,
    hour: number,
    amount: number,
    rejectReason: string | null = null
  ): MockOrder => ({
    branchId,
    hour,
    amount,
    kind,
    channel: 'Website',
    type: 'Delivery',
    payment: 'Online',
    acceptSeconds: null,
    completeSeconds: null,
    rejectReason,
    lines: [{ itemId: item.id, qty: 1, price: amount }],
    refund: 0,
    refundIssue: false
  })
  return [
    sale(a.id, 10, 'Website', 'Delivery', 'Online', 120, 1500, 20),
    sale(a.id, 12, 'App', 'Pickup', 'Cash', 300, 1200),
    sale(b.id, 20, 'Website', 'DineIn', 'Online', 60, 1800),
    flagged('cancelled', a.id, 13, 500),
    flagged('test', a.id, 14, 900),
    flagged('rejected', b.id, 15, 80, 'Too busy'),
    { ...flagged('deleted', a.id, 16, 100), refund: 35 },
    { ...flagged('inactive', b.id, 17, 100), refund: 15 }
  ]
}

const cache = new Map<string, MockOrder[]>()

/**
 * The orders of one restaurant on one Cairo day: empty outside the 12-month
 * window (and for any future day), the exact known rows on the known day,
 * generated otherwise. Today holds only the hours that already happened.
 */
export function ordersOn(
  restaurant: SeedRestaurant,
  date: string,
  today: string = mockToday()
): MockOrder[] {
  const back = diffDays(today, date)
  if (back < 0 || back > REVENUE_SEED_DAYS) return []
  if (
    restaurant.nameEn === KNOWN_RESTAURANT_NAME &&
    back === KNOWN_DAY_DAYS_BEFORE
  ) {
    return knownDay()
  }
  const key = `${restaurant.id}|${date}`
  let day = cache.get(key)
  if (!day) {
    day = generate(restaurant, date)
    cache.set(key, day)
  }
  if (date !== today) return day
  const nowHour = Number(cairoTimeOf(mockNow()).slice(0, 2))
  return day.filter((o) => o.hour <= nowHour)
}

/** The known day (`yyyy-MM-dd`) for the current mock today. */
export function knownDate(today: string = mockToday()): string {
  return addDays(today, -KNOWN_DAY_DAYS_BEFORE)
}

/** Where a live order stands right now. */
export type MockLiveState = 'pending' | 'awaitingCompletion' | 'refundFailed'

/**
 * An order that is in a "now" state: placed and not yet accepted, accepted and
 * not yet completed, or with a failed refund. Test orders exist too (they
 * never count). Positioned relative to the mock clock, never persisted.
 */
export interface MockLiveOrder {
  state: MockLiveState
  /** A test order: never counted. */
  test: boolean
  /** Epoch ms the order was placed, relative to the mock clock. */
  placedAt: number
}

const MINUTE = 60_000

/**
 * The live orders of one restaurant at `now`: deterministic from the
 * restaurant, none for a restaurant with no sales. Al Sham Restaurant holds
 * exactly 2 pending, 3 awaiting completion and 1 failed refund (plus one test
 * order of each of the first two states that never counts).
 */
export function liveOrdersOf(
  restaurant: SeedRestaurant,
  now: number = mockNow()
): MockLiveOrder[] {
  if (restaurant.zeroSales || restaurant.reserved === 'failing') return []
  const known = restaurant.nameEn === KNOWN_RESTAURANT_NAME
  const h = hashOf(`${restaurant.id}|live`)
  const counts: Record<MockLiveState, number> = known
    ? { pending: 2, awaitingCompletion: 3, refundFailed: 1 }
    : {
        pending: h % 3,
        awaitingCompletion: 1 + ((h >>> 3) % 3),
        refundFailed: (h >>> 6) % 5 === 0 ? 1 : 0
      }
  const ages: Record<MockLiveState, number> = {
    pending: 4,
    awaitingCompletion: 35,
    refundFailed: 26 * 60
  }
  const out: MockLiveOrder[] = []
  for (const state of Object.keys(counts) as MockLiveState[]) {
    for (let i = 0; i < counts[state]; i++) {
      out.push({
        state,
        test: false,
        placedAt: now - (ages[state] + i * 3) * MINUTE
      })
    }
  }
  if (known) {
    out.push(
      { state: 'pending', test: true, placedAt: now - 2 * MINUTE },
      { state: 'awaitingCompletion', test: true, placedAt: now - 20 * MINUTE }
    )
  }
  return out
}
