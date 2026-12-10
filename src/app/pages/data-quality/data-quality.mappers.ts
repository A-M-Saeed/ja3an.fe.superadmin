import type {
  DataQualityCheck,
  DataQualityCode,
  DataQualityItem,
  RevenueDataQuality
} from './data-quality-api.types'

/** Order of the checks on the card (the contract order). */
export const DATA_QUALITY_CODES: readonly DataQualityCode[] = [
  'taxMismatch',
  'taxRateNot14',
  'restaurantMissing',
  'paidWithoutPaidAt',
  'nonEgpOrEmptyCurrency',
  'duplicateInvoiceRows'
]

export interface DataQualityView {
  checks: DataQualityCheck[]
  /** Sum of every check count. */
  totalIssues: number
  allClear: boolean
}

/**
 * Known checks in the contract order (an unknown code from a newer server is
 * dropped); all clear only when every count is zero.
 */
export function toDataQualityView(report: RevenueDataQuality): DataQualityView {
  const checks = DATA_QUALITY_CODES.flatMap((code) =>
    report.checks.filter((c) => c.code === code)
  )
  const totalIssues = checks.reduce((sum, c) => sum + c.count, 0)
  return { checks, totalIssues, allClear: totalIssues === 0 }
}

/** First 8 characters of a payment id: enough to tell rows apart. */
export function shortPaymentId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id
}

const ITEM_STATUS_KEYS: Record<string, string> = {
  Paid: 'paid',
  Pending: 'pending',
  Failed: 'failed',
  Cancelled: 'cancelled',
  Refunded: 'refunded'
}

/** Translation key of a payment status; unknown values stay plain text. */
export function itemStatusKey(status: string): string | null {
  return ITEM_STATUS_KEYS[status] ?? null
}

/** Checks whose affected rows need an extra "detail" column. */
export const DATA_QUALITY_DETAIL_CODES: readonly DataQualityCode[] = [
  'nonEgpOrEmptyCurrency',
  'duplicateInvoiceRows'
]

export type ItemDetail =
  | { kind: 'currency'; value: string }
  | { kind: 'noCurrency' }
  | { kind: 'invoice'; value: string }
  | { kind: 'noInvoice' }

/**
 * The reason specific to a check, when the other columns do not show it: the
 * currency of a `nonEgpOrEmptyCurrency` row, the shared invoice of a
 * `duplicateInvoiceRows` row. Null for the other checks.
 */
export function itemDetail(
  code: DataQualityCode,
  item: DataQualityItem
): ItemDetail | null {
  if (code === 'nonEgpOrEmptyCurrency') {
    const currency = item.currency?.trim() ?? ''
    return currency
      ? { kind: 'currency', value: currency }
      : { kind: 'noCurrency' }
  }
  if (code === 'duplicateInvoiceRows') {
    return item.invoiceId
      ? { kind: 'invoice', value: shortPaymentId(item.invoiceId) }
      : { kind: 'noInvoice' }
  }
  return null
}
