import {
  DATA_QUALITY_CODES,
  DataQualityCheck,
  DataQualityCode,
  DataQualityItem,
  RevenueDataQuality
} from '../data-quality-api.types'

const META: Record<
  DataQualityCode,
  Pick<DataQualityCheck, 'severity' | 'group' | 'scope' | 'entity'>
> = {
  taxMismatch: {
    severity: 'critical',
    group: 'tax',
    scope: 'period',
    entity: 'payment'
  },
  taxRateNot14: {
    severity: 'warning',
    group: 'tax',
    scope: 'period',
    entity: 'payment'
  },
  restaurantMissing: {
    severity: 'critical',
    group: 'integrity',
    scope: 'allTime',
    entity: 'payment'
  },
  paidWithoutPaidAt: {
    severity: 'critical',
    group: 'timing',
    scope: 'allTime',
    entity: 'payment'
  },
  nonEgpOrEmptyCurrency: {
    severity: 'warning',
    group: 'currency',
    scope: 'period',
    entity: 'payment'
  },
  duplicateInvoiceRows: {
    severity: 'critical',
    group: 'integrity',
    scope: 'allTime',
    entity: 'payment'
  },
  pendingTooLong: {
    severity: 'warning',
    group: 'operations',
    scope: 'allTime',
    entity: 'session'
  },
  addonPurchaseStuck: {
    severity: 'critical',
    group: 'operations',
    scope: 'allTime',
    entity: 'addonPurchase'
  },
  paidSessionWithoutPayment: {
    severity: 'critical',
    group: 'integrity',
    scope: 'allTime',
    entity: 'session'
  },
  webhookEventFailed: {
    severity: 'critical',
    group: 'operations',
    scope: 'allTime',
    entity: 'webhookEvent'
  },
  scheduledChangeNotApplied: {
    severity: 'critical',
    group: 'operations',
    scope: 'allTime',
    entity: 'scheduledChange'
  },
  cancellationStuck: {
    severity: 'warning',
    group: 'operations',
    scope: 'allTime',
    entity: 'cancellation'
  }
}

/** One check with the contract metadata of `code`. */
export const check = (
  code: DataQualityCode,
  count: number,
  amountAffected = count * 10
): DataQualityCheck => ({ code, ...META[code], count, amountAffected })

/** The twelve checks the backend always returns, in order. */
export const report = (
  counts: Partial<Record<DataQualityCode, number>> = {}
): RevenueDataQuality => ({
  generatedAt: '2026-11-28T10:30:00Z',
  from: '2026-10-30',
  to: '2026-11-28',
  currency: 'EGP',
  checks: DATA_QUALITY_CODES.map((code) => check(code, counts[code] ?? 0))
})

export const item = (over: Partial<DataQualityItem> = {}): DataQualityItem => ({
  entity: 'payment',
  paymentId: 'abcdef12-0000-4000-8000-000000000001',
  restaurantId: 'r1',
  restaurantName: 'Pizza Hub',
  amount: 57,
  subtotal: 50,
  tax: 7,
  currency: 'EGP',
  status: 'Paid',
  paidAt: '2026-11-03T22:30:00+00:00',
  invoiceId: 'inv-12345678-xyz',
  createdAt: '2026-11-03T20:00:00Z',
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
  ...over
})

export const itemsPage = (items: DataQualityItem[], total = items.length) => ({
  items,
  pageNumber: 1,
  pageSize: 10,
  totalCount: total
})
