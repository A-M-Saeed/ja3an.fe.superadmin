import { mockNow } from '@core/mocks/mock-clock'
import { mockStore } from '@core/mocks/mock-store'
import { createSeededRandom } from '@core/mocks/seeded-random'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import type { DataQualityCode, DataQualityItem } from '../revenue-api.types'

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
  /** Stored tax rate as a fraction (`0.14`). */
  taxRate: number
}

/** One failed payment session (`subscription_payment_sessions`, Failed). */
export interface MockFailedAttempt {
  id: string
  invoiceId: string
  /** The parent subscription payment (`MockParentPayment.id`) that failed. */
  parentPaymentId: string
  restaurantId: string
  date: string
  /** One of the fixed template texts of the backend; `''` when unknown. */
  reason: string
  /** `Card`, `Fawry`, `MobileWallets` or `null` (rarely). */
  rail: string | null
}

/**
 * The parent subscription payment of failed sessions. `retryCount` lives only
 * here (never on a session) and grows with every failure: the first failure
 * makes it 1.
 */
export interface MockParentPayment {
  id: string
  retryCount: number
}

/** One flagged row behind a data quality check (period checks are dated). */
export interface MockQualityIssue {
  code:
    | 'taxMismatch'
    | 'taxRateNot14'
    | 'nonEgpOrEmptyCurrency'
    | 'duplicateInvoiceRows'
  date: string
  amount: number
  /**
   * Invoice the payment belongs to. Only `duplicateInvoiceRows` uses it: the
   * rows that share an `invoiceId` form one duplicate group (the default seed
   * has none).
   */
  invoiceId?: string
  /** Stored tax rate as a fraction; 0.14 is the normal rate. */
  taxRate: number
}

/** Normal VAT rate and the tolerance of the stored-rate check. */
export const NORMAL_TAX_RATE = 0.14
export const TAX_RATE_TOLERANCE = 0.0001

/** `taxRateNot14`: the stored rate differs from 14% by more than the tolerance. */
export function isTaxRateNot14(taxRate: number): boolean {
  return Math.abs(taxRate - NORMAL_TAX_RATE) > TAX_RATE_TOLERANCE
}

/** One payment behind a data quality check, as endpoint #40 returns it. */
export interface MockQualityItem extends DataQualityItem {
  code: DataQualityCode
  /** Stored tax rate as a fraction. */
  taxRate: number
  /** Cairo `yyyy-MM-dd` the period checks filter on. */
  date: string
}

export interface RevenueSeed {
  seedDate: string
  payments: MockPayment[]
  failedAttempts: MockFailedAttempt[]
  parentPayments: MockParentPayment[]
  qualityIssues: MockQualityIssue[]
}

/**
 * The fixed English failure templates the backend stores (no ids, amounts or
 * emails, no provider payload). Shown as plain text; not translated.
 */
export const FAILURE_REASONS = [
  'The payment gateway declined this payment (PAYMENT_FAILURE).',
  'Kill Bill reported INVOICE_PAYMENT_FAILED (gateway status PLUGIN_FAILURE)',
  'The gateway reported the payment as declined (card declined by the issuer).'
] as const
export const FAILURE_RAILS = ['Card', 'Fawry', 'MobileWallets'] as const

/** Restaurant whose row is missing: its name is `null` (no foreign key). */
export const NAMELESS_RESTAURANT = 7
export const FAILURE_DEMO_DAYS_BEFORE = 10

/** Name of a seeded restaurant, `null` for the one with no row. */
export function restaurantName(n: number): string | null {
  return n === NAMELESS_RESTAURANT ? null : `Restaurant ${n}`
}

/** Inverse of `restaurantId` (the trailing number). */
export function restaurantNumber(id: string): number {
  return Number(id.slice(-12))
}

/** Mock flag: when set, every data quality check is clear. */
export const DATA_QUALITY_CLEAN_FLAG = 'revenue.dataQualityClean'
/** All-time findings of the mock (a legacy row without a restaurant). */
export const ALL_TIME_MISSING_RESTAURANT = { count: 2, amount: 342.99 }
/** Amounts of the two payments behind `ALL_TIME_MISSING_RESTAURANT`. */
export const MISSING_RESTAURANT_AMOUNTS = [228, 114.99] as const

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
    ...splitVat(amount),
    taxRate: NORMAL_TAX_RATE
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
        const n = seq++
        failedAttempts.push({
          id: `fail-${n}`,
          invoiceId,
          parentPaymentId: invoiceId,
          restaurantId: restaurantId(restaurant),
          date,
          reason: FAILURE_REASONS[n % FAILURE_REASONS.length],
          // Deterministic, so the random sequence of the payments is intact.
          rail: n % 11 === 0 ? null : FAILURE_RAILS[n % FAILURE_RAILS.length]
        })
      }
    }
  }

  // One invoice of the nameless restaurant fails three times: all three
  // rails, one unknown rail, retried.
  const failDay = addDays(seedDate, -FAILURE_DEMO_DAYS_BEFORE)
  const demoRails = ['Card', 'Fawry', null, 'MobileWallets']
  demoRails.forEach((rail, i) => {
    failedAttempts.push({
      id: `fail-demo-${i}`,
      invoiceId: 'inv-fail-demo',
      parentPaymentId: 'inv-fail-demo',
      restaurantId: restaurantId(NAMELESS_RESTAURANT),
      date: failDay,
      reason: FAILURE_REASONS[i % FAILURE_REASONS.length],
      rail
    })
  })

  const qualityIssues: MockQualityIssue[] = [
    {
      code: 'taxRateNot14',
      date: addDays(seedDate, -25),
      amount: 57,
      taxRate: 0.1
    },
    {
      code: 'taxRateNot14',
      date: addDays(seedDate, -3),
      amount: 114,
      taxRate: 0.1
    },
    {
      code: 'nonEgpOrEmptyCurrency',
      date: addDays(seedDate, -12),
      amount: 28.5,
      taxRate: NORMAL_TAX_RATE
    },
    {
      code: 'taxMismatch',
      date: addDays(seedDate, -100),
      amount: 171.25,
      taxRate: NORMAL_TAX_RATE
    }
  ]

  // One failed attempt with no recorded reason (grouped under `''`).
  failedAttempts.push({
    id: 'fail-empty-reason',
    invoiceId: 'inv-fail-empty',
    parentPaymentId: 'inv-fail-empty',
    restaurantId: restaurantId(3),
    date: addDays(seedDate, -200),
    reason: '',
    rail: 'Card'
  })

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
  // The parent's retry count grows with each of its failures (first = 1).
  const retryCounts = new Map<string, number>()
  failedAttempts.forEach((a) =>
    retryCounts.set(
      a.parentPaymentId,
      (retryCounts.get(a.parentPaymentId) ?? 0) + 1
    )
  )
  const parentPayments = [...retryCounts].map(([id, retryCount]) => ({
    id,
    retryCount
  }))
  return { seedDate, payments, failedAttempts, parentPayments, qualityIssues }
}

let cache: RevenueSeed | null = null

/** The seed for the persisted seed date (rebuilt after a mock reset). */
export function revenueSeed(): RevenueSeed {
  const date = currentSeedDate()
  if (!cache || cache.seedDate !== date) cache = generateRevenueSeed(date)
  return cache
}

const hex8 = (n: number): string => (0x5a000000 + n * 7919).toString(16)

function qualityItem(
  n: number,
  code: DataQualityCode,
  date: string,
  restaurant: number,
  amount: number,
  taxRate: number = NORMAL_TAX_RATE,
  invoiceId = `inv-dq-${n}`
): MockQualityItem {
  const split = splitVat(amount)
  let subtotal = split.subtotal
  let tax = split.taxAmount
  let currency = 'EGP'
  let name = restaurantName(restaurant)
  if (code === 'taxMismatch') {
    tax = round2(tax + 1)
  } else if (code === 'taxRateNot14') {
    subtotal = round2(amount / (1 + taxRate))
    tax = round2(amount - subtotal)
  } else if (code === 'nonEgpOrEmptyCurrency') {
    currency = 'USD'
  } else if (code === 'restaurantMissing') {
    name = null
  }
  return {
    code,
    taxRate,
    date,
    paymentId: `${hex8(n)}-0000-4000-8000-${String(n).padStart(12, '0')}`,
    restaurantId: restaurantId(restaurant),
    restaurantName: name,
    amount,
    subtotal,
    tax,
    currency,
    status: 'Paid',
    paidAt: `${date}T10:30:00+02:00`,
    invoiceId,
    createdAt: `${date}T10:00:00+02:00`
  }
}

/**
 * `duplicateInvoiceRows` lists the SURPLUS rows only (backend rule): in every
 * group of rows sharing an `invoiceId`, all but the oldest (`createdAt`, then
 * `paymentId`) are surplus, so the check count equals the Items `totalCount`.
 */
export function surplusDuplicateRows(
  rows: readonly MockQualityItem[]
): MockQualityItem[] {
  const groups = new Map<string, MockQualityItem[]>()
  for (const r of rows) {
    const key = r.invoiceId ?? r.paymentId
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  const surplus: MockQualityItem[] = []
  for (const group of groups.values()) {
    group
      .sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) ||
          a.paymentId.localeCompare(b.paymentId)
      )
      .slice(1)
      .forEach((r) => surplus.push(r))
  }
  return surplus
}

/**
 * Every payment behind a data quality check: one row per seeded issue, plus
 * the all-time legacy rows. Counts and amounts of the card come from the same
 * rows, so the dialog always lists exactly as many as the card says. For
 * `duplicateInvoiceRows` only the surplus rows are returned.
 */
export function qualityItemRows(seed: RevenueSeed): MockQualityItem[] {
  const all = seed.qualityIssues.map((i, idx) =>
    qualityItem(
      idx + 1,
      i.code,
      i.date,
      (idx % 6) + 2,
      i.amount,
      i.taxRate,
      i.invoiceId
    )
  )
  const rows = [
    ...all.filter((r) => r.code !== 'duplicateInvoiceRows'),
    ...surplusDuplicateRows(
      all.filter((r) => r.code === 'duplicateInvoiceRows')
    )
  ]
  MISSING_RESTAURANT_AMOUNTS.forEach((amount, idx) =>
    rows.push(
      qualityItem(
        100 + idx,
        'restaurantMissing',
        addDays(seed.seedDate, idx === 0 ? -200 : -90),
        900 + idx,
        amount
      )
    )
  )
  return rows
}
