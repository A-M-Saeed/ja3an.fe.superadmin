import { mockNow } from '@core/mocks/mock-clock'
import { mockStore } from '@core/mocks/mock-store'
import { createSeededRandom } from '@core/mocks/seeded-random'
import { addDays, todayInCairo } from '@core/time/cairo-time'

export const PAYMENT_TYPES = [
  'newSubscription',
  'renewal',
  'planChange',
  'addOn'
] as const
export type MockPaymentType = (typeof PAYMENT_TYPES)[number]

export const VAT_DIVISOR = 1.14

/** One ledger row (`subscription_payments`), Paid status only. */
export interface MockPayment {
  id: string
  restaurantId: string
  paymentType: MockPaymentType
  /** Cairo `yyyy-MM-dd` of `paid_at`. */
  date: string
  /** VAT-inclusive amount. */
  amount: number
  /** Stored once: `Round(amount / 1.14)`. */
  subtotal: number
  /** Stored once: `amount - subtotal`. */
  taxAmount: number
}

/** One failed payment session (`subscription_payment_sessions`, Failed). */
export interface MockFailedAttempt {
  id: string
  invoiceId: string
  restaurantId: string
  date: string
}

export interface RevenueSeed {
  seedDate: string
  payments: MockPayment[]
  failedAttempts: MockFailedAttempt[]
}

export const SEED_DAYS = 365
export const ROUNDING_DEMO_DAYS_BEFORE = 45
export const KNOWN_DAY_DAYS_BEFORE = 60
export const RESTAURANT_COUNT = 60
export const ROUNDING_DEMO_AMOUNT = 10
export const KNOWN_DAY_AMOUNT = 1140

const round2 = (n: number): number => Math.round(n * 100) / 100

/** Per-payment rounding, as the backend stores it. */
export function splitVat(amount: number): {
  subtotal: number
  taxAmount: number
} {
  const subtotal = round2(amount / VAT_DIVISOR)
  return { subtotal, taxAmount: round2(amount - subtotal) }
}

export function restaurantId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

function payment(
  id: number,
  restaurant: number,
  paymentType: MockPaymentType,
  date: string,
  amount: number
): MockPayment {
  return {
    id: `pay-${id}`,
    restaurantId: restaurantId(restaurant),
    paymentType,
    date,
    amount,
    ...splitVat(amount)
  }
}

/** Seed date: Cairo today at first load (persisted until a mock reset). */
const seedDateStore = mockStore<string>('revenue.seedDate')

export function currentSeedDate(): string {
  const stored = seedDateStore.get()
  if (typeof stored === 'string') return stored
  const today = todayInCairo(mockNow())
  seedDateStore.set(today)
  return today
}

const AMOUNT_BY_TYPE: Record<MockPaymentType, readonly number[]> = {
  newSubscription: [228, 570, 1140, 1710, 2850.5],
  renewal: [228, 570, 1140, 1710, 3420],
  planChange: [57.35, 114, 342.99, 570],
  addOn: [28.5, 57, 99.99, 171.25]
}

/**
 * 12 months of Paid payments in EGP over the four payment types, failed
 * attempts (several for one invoice) and zero-amount rows. Nothing is dated
 * the seed date ("Today" is the empty state). The rounding-demo day holds
 * exactly three payments of 10.00; the known day exactly one of 1,140.00.
 */
export function generateRevenueSeed(seedDate: string): RevenueSeed {
  const rnd = createSeededRandom(20260101)
  const demoDay = addDays(seedDate, -ROUNDING_DEMO_DAYS_BEFORE)
  const knownDay = addDays(seedDate, -KNOWN_DAY_DAYS_BEFORE)
  const payments: MockPayment[] = []
  const failedAttempts: MockFailedAttempt[] = []
  let seq = 1

  for (let back = SEED_DAYS; back >= 1; back--) {
    const date = addDays(seedDate, -back)
    if (date === demoDay || date === knownDay) continue
    const count = rnd.int(0, 4)
    for (let i = 0; i < count; i++) {
      const type = rnd.pick(PAYMENT_TYPES)
      // About 1 in 12 rows is a zero-amount "free start" row.
      const zero = type === 'newSubscription' && rnd.int(1, 12) === 1
      const amount = zero ? 0 : rnd.pick(AMOUNT_BY_TYPE[type])
      payments.push(
        payment(seq++, rnd.int(1, RESTAURANT_COUNT), type, date, amount)
      )
    }
    // Failed attempts: some invoices fail two or three times.
    if (rnd.int(1, 5) === 1) {
      const restaurant = rnd.int(1, RESTAURANT_COUNT)
      const invoiceId = `inv-fail-${seq++}`
      const tries = rnd.int(1, 3)
      for (let t = 0; t < tries; t++) {
        failedAttempts.push({
          id: `fail-${seq++}`,
          invoiceId,
          restaurantId: restaurantId(restaurant),
          date
        })
      }
    }
  }

  for (let i = 0; i < 3; i++) {
    payments.push(
      payment(seq++, i + 1, 'renewal', demoDay, ROUNDING_DEMO_AMOUNT)
    )
  }
  payments.push(
    payment(seq++, 4, 'newSubscription', knownDay, KNOWN_DAY_AMOUNT)
  )
  payments.sort((a, b) => a.date.localeCompare(b.date))
  failedAttempts.sort((a, b) => a.date.localeCompare(b.date))
  return { seedDate, payments, failedAttempts }
}

let cache: RevenueSeed | null = null

/** The seed for the persisted seed date (rebuilt after a mock reset). */
export function revenueSeed(): RevenueSeed {
  const date = currentSeedDate()
  if (!cache || cache.seedDate !== date) cache = generateRevenueSeed(date)
  return cache
}
