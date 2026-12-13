import { mockNow } from '@core/mocks/mock-clock'
import { addDays } from '@core/time/cairo-time'
import {
  NORMAL_TAX_RATE,
  currentSeedDate,
  restaurantId,
  restaurantName,
  splitVat
} from '../../revenue/mock/revenue-mock.data'
import type {
  DataQualityCode,
  DataQualityEntity,
  DataQualityItem
} from '../data-quality-api.types'

const round2 = (n: number): number => Math.round(n * 100) / 100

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

/** Minutes the mock treats as "too long" (backend decision pending). */
export const PENDING_SESSION_LIMIT_MIN = 120
export const ADDON_PENDING_GRACE_MIN = 30

/** A payment session; `pendingMinutesAgo` is relative to the mock clock. */
export interface MockSession {
  sessionId: string
  restaurant: number
  status: 'Created' | 'Pending' | 'Paid'
  pendingMinutesAgo: number
  rail: string | null
  /** Amount of the linked payment; 0 when there is none. */
  linkedAmount: number
}

/** An add-on purchase; `expiredMinutesAgo` is negative before it expires. */
export interface MockPurchase {
  purchaseId: string
  restaurant: number
  kind: string
  count: number
  planName: string
  status: 'Pending' | 'Failed' | 'Completed'
  expiredMinutesAgo: number
  linkedAmount: number
}

/** `pendingTooLong`: a Created/Pending session older than 2 hours. */
export function isPendingTooLong(s: MockSession): boolean {
  return (
    (s.status === 'Created' || s.status === 'Pending') &&
    s.pendingMinutesAgo > PENDING_SESSION_LIMIT_MIN
  )
}

/**
 * `addonPurchaseStuck`: Pending 30+ minutes after it expired, or Failed (a
 * rollback that keeps failing).
 */
export function isAddonPurchaseStuck(p: MockPurchase): boolean {
  return (
    (p.status === 'Pending' &&
      p.expiredMinutesAgo >= ADDON_PENDING_GRACE_MIN) ||
    p.status === 'Failed'
  )
}

/** Grace after a session closes before a missing payment is flagged. */
export const PAID_SESSION_GRACE_MIN = 10
export const WEBHOOK_FAILED_LIMIT_MIN = 120
export const WEBHOOK_RECEIVED_LIMIT_MIN = 60
/** Provisional: backend still checks whether the applier runs after payment. */
export const SCHEDULED_CHANGE_GRACE_MIN = 60
export const CANCELLATION_GRACE_MIN = 10
export const CANCELLATION_MAX_ATTEMPTS = 3

/** A payment session; `Succeeded` is the one `paidSessionWithoutPayment` reads. */
export interface MockPaidSession {
  sessionId: string
  /** Null: the session has no restaurant. */
  restaurant: number | null
  status: 'Succeeded' | 'Pending'
  rail: string | null
  closedMinutesAgo: number
  /** Status of the linked payment; null = no payment at all (orphan). */
  paymentStatus: 'Paid' | 'Refunded' | 'Pending' | null
  /** Amount of the linked payment; 0 when orphan. */
  linkedAmount: number
}

export interface MockWebhookEvent {
  eventId: string
  eventType: string
  source: string
  status: 'Received' | 'Failed' | 'Processed'
  receivedMinutesAgo: number
  processedMinutesAgo: number | null
}

export interface MockScheduledChange {
  scheduledChangeId: string
  restaurant: number
  kind: 'PlanChange' | 'AddAddon'
  planName: string
  quantity: number
  status: 'Pending' | 'Failed' | 'Applied'
  /** Minutes since the invoice was paid; null = not paid yet. */
  invoicePaidMinutesAgo: number | null
  createdMinutesAgo: number
  appliedMinutesAgo: number | null
  invoiceId: string | null
  /** Amount of the linked payment. */
  linkedAmount: number
}

export interface MockCancellation {
  cancellationId: string
  restaurant: number
  kind: 'FreeGrace' | 'EndOfTerm' | 'Immediate' | 'MobileAddon'
  status: 'Pending' | 'Done'
  requestedMinutesAgo: number
  /** Minutes since it was due; negative = due in the future; null = no date. */
  dueMinutesAgo: number | null
  attempts: number
  hasError: boolean
}

/** `paidSessionWithoutPayment`: Succeeded, no Paid/Refunded payment, 10+ min. */
export function isPaidSessionWithoutPayment(s: MockPaidSession): boolean {
  return (
    s.status === 'Succeeded' &&
    s.paymentStatus !== 'Paid' &&
    s.paymentStatus !== 'Refunded' &&
    s.closedMinutesAgo > PAID_SESSION_GRACE_MIN
  )
}

/** `webhookEventFailed`: Failed for over 2 hours, or Received for over 1 hour. */
export function isWebhookEventFailed(e: MockWebhookEvent): boolean {
  return (
    (e.status === 'Failed' &&
      e.receivedMinutesAgo > WEBHOOK_FAILED_LIMIT_MIN) ||
    (e.status === 'Received' &&
      e.receivedMinutesAgo > WEBHOOK_RECEIVED_LIMIT_MIN)
  )
}

/** `scheduledChangeNotApplied`: Pending with its invoice paid 60+ min ago, or Failed. */
export function isScheduledChangeNotApplied(c: MockScheduledChange): boolean {
  return (
    (c.status === 'Pending' &&
      c.invoicePaidMinutesAgo !== null &&
      c.invoicePaidMinutesAgo > SCHEDULED_CHANGE_GRACE_MIN) ||
    c.status === 'Failed'
  )
}

/** `cancellationStuck`: Pending past its due time (10 min grace) or retried 3+ times. */
export function isCancellationStuck(c: MockCancellation): boolean {
  return (
    c.status === 'Pending' &&
    ((c.dueMinutesAgo !== null && c.dueMinutesAgo >= CANCELLATION_GRACE_MIN) ||
      c.attempts >= CANCELLATION_MAX_ATTEMPTS)
  )
}

export interface DataQualitySeed {
  seedDate: string
  qualityIssues: MockQualityIssue[]
  sessions: MockSession[]
  purchases: MockPurchase[]
  paidSessions: MockPaidSession[]
  webhookEvents: MockWebhookEvent[]
  scheduledChanges: MockScheduledChange[]
  cancellations: MockCancellation[]
}

/** Mock flag: when set, every data quality check is clear. */
/** Key kept from the revenue page: `sa.mock.revenue.dataQualityClean`. */
export const DATA_QUALITY_CLEAN_FLAG = 'revenue.dataQualityClean'
/** Amounts of the two payments behind `ALL_TIME_MISSING_RESTAURANT`. */
export const MISSING_RESTAURANT_AMOUNTS = [228, 114.99] as const

/** Seeded findings (dated relative to the revenue seed date). */
export function generateDataQualitySeed(seedDate: string): DataQualitySeed {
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
    },
    // One invoice recorded three times: the oldest row is the real one, the
    // other two are the surplus rows the check counts.
    ...[-40, -20, -5].map((back): MockQualityIssue => ({
      code: 'duplicateInvoiceRows',
      date: addDays(seedDate, back),
      amount: 114,
      invoiceId: 'inv-dup-1',
      taxRate: NORMAL_TAX_RATE
    }))
  ]
  const sessions: MockSession[] = [
    // Flagged: stuck for days / a day, the reaper job is not cleaning up.
    {
      sessionId: 'sess-0001',
      restaurant: 3,
      status: 'Pending',
      pendingMinutesAgo: 4320,
      rail: 'Card',
      linkedAmount: 114
    },
    {
      sessionId: 'sess-0002',
      restaurant: 5,
      status: 'Created',
      pendingMinutesAgo: 1560,
      rail: null,
      linkedAmount: 0
    },
    // Not flagged: recent, or already paid.
    {
      sessionId: 'sess-0003',
      restaurant: 4,
      status: 'Pending',
      pendingMinutesAgo: 30,
      rail: 'Fawry',
      linkedAmount: 57
    },
    {
      sessionId: 'sess-0004',
      restaurant: 6,
      status: 'Paid',
      pendingMinutesAgo: 7200,
      rail: 'Card',
      linkedAmount: 57
    }
  ]
  const purchases: MockPurchase[] = [
    // Flagged: Pending long after it expired, and Failed.
    {
      purchaseId: 'purch-0001',
      restaurant: 2,
      kind: 'Branches',
      count: 2,
      planName: 'Pro',
      status: 'Pending',
      expiredMinutesAgo: 2880,
      linkedAmount: 228
    },
    {
      purchaseId: 'purch-0002',
      restaurant: 10,
      kind: 'Upgrade',
      count: 5,
      planName: 'Basic',
      status: 'Failed',
      expiredMinutesAgo: 360,
      linkedAmount: 57
    },
    // Not flagged: just expired, not expired yet, completed.
    {
      purchaseId: 'purch-0003',
      restaurant: 8,
      kind: 'Branches',
      count: 1,
      planName: 'Pro',
      status: 'Pending',
      expiredMinutesAgo: 10,
      linkedAmount: 114
    },
    {
      purchaseId: 'purch-0004',
      restaurant: 9,
      kind: 'Mobile',
      count: 3,
      planName: 'Basic',
      status: 'Pending',
      expiredMinutesAgo: -4320,
      linkedAmount: 57
    },
    {
      purchaseId: 'purch-0005',
      restaurant: 2,
      kind: 'Branches',
      count: 1,
      planName: 'Pro',
      status: 'Completed',
      expiredMinutesAgo: 9000,
      linkedAmount: 114
    }
  ]
  const paidSessions: MockPaidSession[] = [
    // Flagged: closed Succeeded but no Paid/Refunded payment.
    {
      sessionId: 'psess-0001',
      restaurant: 4,
      status: 'Succeeded',
      rail: 'Card',
      closedMinutesAgo: 300,
      paymentStatus: null,
      linkedAmount: 0
    },
    {
      sessionId: 'psess-0002',
      restaurant: 6,
      status: 'Succeeded',
      rail: 'Fawry',
      closedMinutesAgo: 1440,
      paymentStatus: 'Pending',
      linkedAmount: 114
    },
    {
      sessionId: 'psess-0003',
      restaurant: null,
      status: 'Succeeded',
      rail: null,
      closedMinutesAgo: 2000,
      paymentStatus: null,
      linkedAmount: 0
    },
    // Not flagged: inside the 10 minute grace, paid, refunded, not Succeeded.
    {
      sessionId: 'psess-0004',
      restaurant: 5,
      status: 'Succeeded',
      rail: 'Card',
      closedMinutesAgo: 5,
      paymentStatus: null,
      linkedAmount: 0
    },
    {
      sessionId: 'psess-0005',
      restaurant: 3,
      status: 'Succeeded',
      rail: 'Card',
      closedMinutesAgo: 600,
      paymentStatus: 'Paid',
      linkedAmount: 57
    },
    {
      sessionId: 'psess-0006',
      restaurant: 7,
      status: 'Succeeded',
      rail: 'Card',
      closedMinutesAgo: 700,
      paymentStatus: 'Refunded',
      linkedAmount: 57
    },
    {
      sessionId: 'psess-0007',
      restaurant: 8,
      status: 'Pending',
      rail: 'Fawry',
      closedMinutesAgo: 900,
      paymentStatus: null,
      linkedAmount: 0
    }
  ]
  const webhookEvents: MockWebhookEvent[] = [
    // Flagged: Failed over 2 hours, Received over 1 hour.
    {
      eventId: 'evt-0001',
      eventType: 'INVOICE_PAYMENT_SUCCESS',
      source: 'KillBill',
      status: 'Failed',
      receivedMinutesAgo: 300,
      processedMinutesAgo: 295
    },
    {
      eventId: 'evt-0002',
      eventType: 'SUBSCRIPTION_CREATION',
      source: 'KillBill',
      status: 'Failed',
      receivedMinutesAgo: 1500,
      processedMinutesAgo: 1495
    },
    {
      eventId: 'evt-0003',
      eventType: 'INVOICE_CREATION',
      source: 'KillBill',
      status: 'Failed',
      receivedMinutesAgo: 125,
      processedMinutesAgo: null
    },
    {
      eventId: 'evt-0004',
      eventType: 'SUBSCRIPTION_CANCEL',
      source: 'KillBill',
      status: 'Received',
      receivedMinutesAgo: 90,
      processedMinutesAgo: null
    },
    // Not flagged: Received 59 min ago, Failed 100 min ago, Processed.
    {
      eventId: 'evt-0005',
      eventType: 'INVOICE_PAYMENT_SUCCESS',
      source: 'KillBill',
      status: 'Received',
      receivedMinutesAgo: 59,
      processedMinutesAgo: null
    },
    {
      eventId: 'evt-0006',
      eventType: 'INVOICE_PAYMENT_FAILED',
      source: 'KillBill',
      status: 'Failed',
      receivedMinutesAgo: 100,
      processedMinutesAgo: 99
    },
    {
      eventId: 'evt-0007',
      eventType: 'INVOICE_PAYMENT_SUCCESS',
      source: 'KillBill',
      status: 'Processed',
      receivedMinutesAgo: 2000,
      processedMinutesAgo: 1999
    }
  ]
  const scheduledChanges: MockScheduledChange[] = [
    // Flagged: two changes of one paid invoice (its amount counts once) and
    // one Failed change.
    {
      scheduledChangeId: 'sched-0001',
      restaurant: 2,
      kind: 'PlanChange',
      planName: 'Pro',
      quantity: 1,
      status: 'Pending',
      invoicePaidMinutesAgo: 240,
      createdMinutesAgo: 20000,
      appliedMinutesAgo: null,
      invoiceId: 'inv-sched-1',
      linkedAmount: 114
    },
    {
      scheduledChangeId: 'sched-0002',
      restaurant: 2,
      kind: 'AddAddon',
      planName: 'Pro',
      quantity: 2,
      status: 'Pending',
      invoicePaidMinutesAgo: 240,
      createdMinutesAgo: 19000,
      appliedMinutesAgo: null,
      invoiceId: 'inv-sched-1',
      linkedAmount: 114
    },
    {
      scheduledChangeId: 'sched-0003',
      restaurant: 9,
      kind: 'PlanChange',
      planName: 'Basic',
      quantity: 1,
      status: 'Failed',
      invoicePaidMinutesAgo: 1000,
      createdMinutesAgo: 30000,
      appliedMinutesAgo: null,
      invoiceId: 'inv-sched-2',
      linkedAmount: 57
    },
    // Not flagged: paid 45 min ago (inside 60), invoice not paid, applied.
    {
      scheduledChangeId: 'sched-0004',
      restaurant: 5,
      kind: 'PlanChange',
      planName: 'Pro',
      quantity: 1,
      status: 'Pending',
      invoicePaidMinutesAgo: 45,
      createdMinutesAgo: 10000,
      appliedMinutesAgo: null,
      invoiceId: 'inv-sched-3',
      linkedAmount: 114
    },
    {
      scheduledChangeId: 'sched-0005',
      restaurant: 6,
      kind: 'AddAddon',
      planName: 'Basic',
      quantity: 1,
      status: 'Pending',
      invoicePaidMinutesAgo: null,
      createdMinutesAgo: 8000,
      appliedMinutesAgo: null,
      invoiceId: null,
      linkedAmount: 0
    },
    {
      scheduledChangeId: 'sched-0006',
      restaurant: 7,
      kind: 'PlanChange',
      planName: 'Pro',
      quantity: 1,
      status: 'Applied',
      invoicePaidMinutesAgo: 5000,
      createdMinutesAgo: 40000,
      appliedMinutesAgo: 4990,
      invoiceId: 'inv-sched-4',
      linkedAmount: 114
    }
  ]
  const cancellations: MockCancellation[] = [
    // Flagged: overdue by 2 hours, retried 3 times, retried 4 times with no date.
    {
      cancellationId: 'canc-0001',
      restaurant: 3,
      kind: 'EndOfTerm',
      status: 'Pending',
      requestedMinutesAgo: 3000,
      dueMinutesAgo: 120,
      attempts: 1,
      hasError: false
    },
    {
      cancellationId: 'canc-0002',
      restaurant: 8,
      kind: 'MobileAddon',
      status: 'Pending',
      requestedMinutesAgo: 1000,
      dueMinutesAgo: -1440,
      attempts: 3,
      hasError: true
    },
    {
      cancellationId: 'canc-0003',
      restaurant: 10,
      kind: 'Immediate',
      status: 'Pending',
      requestedMinutesAgo: 500,
      dueMinutesAgo: null,
      attempts: 4,
      hasError: true
    },
    // Not flagged: due in the future, due 5 min ago (grace), done.
    {
      cancellationId: 'canc-0004',
      restaurant: 4,
      kind: 'FreeGrace',
      status: 'Pending',
      requestedMinutesAgo: 600,
      dueMinutesAgo: -2880,
      attempts: 0,
      hasError: false
    },
    {
      cancellationId: 'canc-0005',
      restaurant: 5,
      kind: 'EndOfTerm',
      status: 'Pending',
      requestedMinutesAgo: 900,
      dueMinutesAgo: 5,
      attempts: 1,
      hasError: false
    },
    {
      cancellationId: 'canc-0006',
      restaurant: 6,
      kind: 'Immediate',
      status: 'Done',
      requestedMinutesAgo: 9000,
      dueMinutesAgo: 8000,
      attempts: 1,
      hasError: false
    }
  ]
  return {
    seedDate,
    qualityIssues,
    sessions,
    purchases,
    paidSessions,
    webhookEvents,
    scheduledChanges,
    cancellations
  }
}

let cache: DataQualitySeed | null = null

/** The seed for the persisted seed date (rebuilt after a mock reset). */
export function dataQualitySeed(): DataQualitySeed {
  const date = currentSeedDate()
  if (!cache || cache.seedDate !== date) cache = generateDataQualitySeed(date)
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
    entity: 'payment',
    code,
    taxRate,
    date,
    sessionId: null,
    pendingSince: null,
    rail: null,
    purchaseId: null,
    kind: null,
    count: null,
    planName: null,
    expiresAt: null,
    eventId: null,
    scheduledChangeId: null,
    cancellationId: null,
    eventType: null,
    source: null,
    receivedAt: null,
    processedAt: null,
    ageMinutes: null,
    quantity: null,
    appliedAt: null,
    requestedAt: null,
    dueAt: null,
    attempts: null,
    hasError: null,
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
    const key = r.invoiceId ?? r.paymentId ?? ''
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  const surplus: MockQualityItem[] = []
  for (const group of groups.values()) {
    group
      .sort(
        (a, b) =>
          (a.createdAt ?? '').localeCompare(b.createdAt ?? '') ||
          (a.paymentId ?? '').localeCompare(b.paymentId ?? '')
      )
      .slice(1)
      .forEach((r) => surplus.push(r))
  }
  return surplus
}

/**
 * Every payment behind a payment check: one row per seeded issue, plus the
 * all-time legacy rows. Counts and amounts of the page come from the same
 * rows, so the rows panel always lists exactly as many as the check says. For
 * `duplicateInvoiceRows` only the surplus rows are returned.
 */
export function qualityItemRows(seed: DataQualitySeed): MockQualityItem[] {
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

const ISO = (now: number, minutesAgo: number): string =>
  new Date(now - minutesAgo * 60_000).toISOString()

/** The linked payment of a session or purchase: amounts from it, 0 if none. */
function linkedPayment(
  n: number,
  linkedAmount: number
): Pick<
  DataQualityItem,
  'paymentId' | 'amount' | 'subtotal' | 'tax' | 'currency'
> {
  if (linkedAmount === 0) {
    return { paymentId: null, amount: 0, subtotal: 0, tax: 0, currency: null }
  }
  const split = splitVat(linkedAmount)
  return {
    paymentId: `${hex8(n)}-0000-4000-8000-${String(n).padStart(12, '0')}`,
    amount: linkedAmount,
    subtotal: split.subtotal,
    tax: split.taxAmount,
    currency: 'EGP'
  }
}

const emptyItem = {
  invoiceId: null,
  createdAt: null,
  paidAt: null,
  sessionId: null,
  pendingSince: null,
  rail: null,
  purchaseId: null,
  kind: null,
  count: null,
  planName: null,
  expiresAt: null,
  eventId: null,
  scheduledChangeId: null,
  cancellationId: null,
  eventType: null,
  source: null,
  receivedAt: null,
  processedAt: null,
  ageMinutes: null,
  quantity: null,
  appliedAt: null,
  requestedAt: null,
  dueAt: null,
  attempts: null,
  hasError: null
} as const

/** The sessions `pendingTooLong` flags, oldest first (`pendingSince` asc). */
export function sessionItemRows(seed: DataQualitySeed): DataQualityItem[] {
  const now = mockNow()
  return seed.sessions
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => isPendingTooLong(s))
    .map(({ s, idx }) => ({
      ...emptyItem,
      entity: 'session' as const,
      ...linkedPayment(200 + idx, s.linkedAmount),
      restaurantId: restaurantId(s.restaurant),
      restaurantName: restaurantName(s.restaurant),
      status: s.status,
      sessionId: s.sessionId,
      pendingSince: ISO(now, s.pendingMinutesAgo),
      rail: s.rail
    }))
    .sort((a, b) => a.pendingSince.localeCompare(b.pendingSince))
}

/** The purchases `addonPurchaseStuck` flags, `expiresAt` ascending. */
export function purchaseItemRows(seed: DataQualitySeed): DataQualityItem[] {
  const now = mockNow()
  return seed.purchases
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => isAddonPurchaseStuck(p))
    .map(({ p, idx }) => ({
      ...emptyItem,
      entity: 'addonPurchase' as const,
      ...linkedPayment(300 + idx, p.linkedAmount),
      restaurantId: restaurantId(p.restaurant),
      restaurantName: restaurantName(p.restaurant),
      status: p.status,
      purchaseId: p.purchaseId,
      kind: p.kind,
      count: p.count,
      planName: p.planName,
      expiresAt: ISO(now, p.expiredMinutesAgo)
    }))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
}

/** Cell of a nullable restaurant number (null = no restaurant). */
const restaurantOf = (
  n: number | null
): Pick<DataQualityItem, 'restaurantId' | 'restaurantName'> =>
  n === null
    ? { restaurantId: null, restaurantName: null }
    : { restaurantId: restaurantId(n), restaurantName: restaurantName(n) }

/** `paidSessionWithoutPayment` rows, oldest session first (`createdAt` asc). */
export function paidSessionItemRows(seed: DataQualitySeed): DataQualityItem[] {
  const now = mockNow()
  return seed.paidSessions
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => isPaidSessionWithoutPayment(s))
    .map(({ s, idx }) => ({
      ...emptyItem,
      entity: 'session' as const,
      ...linkedPayment(400 + idx, s.linkedAmount),
      ...restaurantOf(s.restaurant),
      status: s.status,
      sessionId: s.sessionId,
      rail: s.rail,
      createdAt: ISO(now, s.closedMinutesAgo + 5)
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** `webhookEventFailed` rows, oldest first. No restaurant, no amount. */
export function webhookItemRows(seed: DataQualitySeed): DataQualityItem[] {
  const now = mockNow()
  return seed.webhookEvents
    .filter(isWebhookEventFailed)
    .map((e) => ({
      ...emptyItem,
      entity: 'webhookEvent' as const,
      paymentId: null,
      restaurantId: null,
      restaurantName: null,
      amount: 0,
      subtotal: 0,
      tax: 0,
      currency: null,
      status: e.status,
      eventId: e.eventId,
      eventType: e.eventType,
      source: e.source,
      // The backend sends createdAt equal to receivedAt on a webhook event.
      createdAt: ISO(now, e.receivedMinutesAgo),
      receivedAt: ISO(now, e.receivedMinutesAgo),
      processedAt:
        e.processedMinutesAgo === null ? null : ISO(now, e.processedMinutesAgo),
      ageMinutes: e.receivedMinutesAgo
    }))
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
}

/**
 * `scheduledChangeNotApplied` rows, oldest first. The linked payment amount
 * counts once per invoice: the first row of an invoice carries it, the other
 * rows of the same invoice show 0.
 */
export function scheduledChangeItemRows(
  seed: DataQualitySeed
): DataQualityItem[] {
  const now = mockNow()
  const seen = new Set<string>()
  return seed.scheduledChanges
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => isScheduledChangeNotApplied(c))
    .map(({ c, idx }) => {
      const first = !c.invoiceId || !seen.has(c.invoiceId)
      if (c.invoiceId) seen.add(c.invoiceId)
      const payment = linkedPayment(500 + idx, c.linkedAmount)
      return {
        ...emptyItem,
        entity: 'scheduledChange' as const,
        ...payment,
        ...(first ? {} : { amount: 0, subtotal: 0, tax: 0 }),
        ...restaurantOf(c.restaurant),
        status: c.status,
        scheduledChangeId: c.scheduledChangeId,
        kind: c.kind,
        planName: c.planName,
        quantity: c.quantity,
        invoiceId: c.invoiceId,
        createdAt: ISO(now, c.createdMinutesAgo),
        appliedAt:
          c.appliedMinutesAgo === null ? null : ISO(now, c.appliedMinutesAgo)
      }
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** `cancellationStuck` rows, oldest request first. Amount is always 0. */
export function cancellationItemRows(seed: DataQualitySeed): DataQualityItem[] {
  const now = mockNow()
  return seed.cancellations
    .filter(isCancellationStuck)
    .map((c) => ({
      ...emptyItem,
      entity: 'cancellation' as const,
      paymentId: null,
      ...restaurantOf(c.restaurant),
      amount: 0,
      subtotal: 0,
      tax: 0,
      currency: null,
      status: c.status,
      cancellationId: c.cancellationId,
      kind: c.kind,
      requestedAt: ISO(now, c.requestedMinutesAgo),
      dueAt: c.dueMinutesAgo === null ? null : ISO(now, c.dueMinutesAgo),
      attempts: c.attempts,
      hasError: c.hasError
    }))
    .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
}

export const DATA_QUALITY_ENTITY_OF: Record<
  DataQualityCode,
  DataQualityEntity
> = {
  taxMismatch: 'payment',
  taxRateNot14: 'payment',
  restaurantMissing: 'payment',
  paidWithoutPaidAt: 'payment',
  nonEgpOrEmptyCurrency: 'payment',
  duplicateInvoiceRows: 'payment',
  pendingTooLong: 'session',
  addonPurchaseStuck: 'addonPurchase',
  paidSessionWithoutPayment: 'session',
  webhookEventFailed: 'webhookEvent',
  scheduledChangeNotApplied: 'scheduledChange',
  cancellationStuck: 'cancellation'
}
