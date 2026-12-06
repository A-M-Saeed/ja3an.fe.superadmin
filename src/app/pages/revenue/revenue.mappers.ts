import { BarChartData } from '@shared/components/bar-chart/bar-chart.config'
import { LineChartData } from '@shared/components/line-chart/line-chart.config'
import {
  DataQualityCheck,
  DataQualityCode,
  DataQualityItem,
  FailedRailCount,
  RevenueByPaymentType,
  RevenueDataQuality,
  RevenueSeries
} from './revenue-api.types'

export interface RevenueLineLabels {
  inclVat: string
  exclVat: string
}

export type RevenuePaymentTypeLabels = Record<
  keyof RevenueByPaymentType,
  string
>

/** Order of the bars: New subscription, Renewal, Plan change, Add-on. */
export const PAYMENT_TYPE_KEYS: readonly (keyof RevenueByPaymentType)[] = [
  'newSubscription',
  'renewal',
  'planChange',
  'addOn'
]

/**
 * Two lines (including and excluding VAT) over the server buckets. The point
 * dates are passed as they are: the chart formats them by granularity and
 * language. Server figures are never recomputed.
 */
export function toLineChartData(
  series: RevenueSeries,
  labels: RevenueLineLabels
): LineChartData {
  return {
    granularity: series.granularity,
    currency: series.currency,
    points: series.points.map((p) => p.date),
    series: [
      { label: labels.inclVat, data: series.points.map((p) => p.inclVat) },
      { label: labels.exclVat, data: series.points.map((p) => p.exclVat) }
    ]
  }
}

/** One bar per payment type from the server totals. */
export function toBarChartData(
  series: RevenueSeries,
  labels: RevenuePaymentTypeLabels,
  seriesLabel: string
): BarChartData {
  return {
    seriesLabel,
    currency: series.currency,
    categories: PAYMENT_TYPE_KEYS.map((key) => ({
      key,
      label: labels[key],
      value: series.paymentTypeTotals[key]
    }))
  }
}

export type RailLabelKey = 'card' | 'fawry' | 'mobileWallets' | 'unknown'

const RAIL_LABEL_KEYS: Record<string, RailLabelKey> = {
  Card: 'card',
  Fawry: 'fawry',
  MobileWallets: 'mobileWallets'
}

/** Translation key of a payment rail; null or unrecognised is `unknown`. */
export function railLabelKey(rail: string | null): RailLabelKey {
  return (rail && RAIL_LABEL_KEYS[rail]) || 'unknown'
}

/**
 * Rails folded into translated buckets: a null or unrecognised rail joins
 * `unknown`. Order: biggest first, `unknown` last.
 */
export function toRailRows(
  byRail: readonly FailedRailCount[]
): { key: RailLabelKey; count: number }[] {
  const counts = new Map<RailLabelKey, number>()
  for (const r of byRail) {
    const key = railLabelKey(r.rail)
    counts.set(key, (counts.get(key) ?? 0) + r.count)
  }
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) =>
      a.key === 'unknown' ? 1 : b.key === 'unknown' ? -1 : b.count - a.count
    )
}

/** Whole-number percentage of a `0..1` share. */
export function sharePercent(share: number): number {
  return Math.round(share * 100)
}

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

/** True when no payment fell in the period (every point is zero). */
export function isSeriesEmpty(series: RevenueSeries): boolean {
  return series.points.every((p) => p.inclVat === 0 && p.exclVat === 0)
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
