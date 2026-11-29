import { BarChartData } from '@shared/components/bar-chart/bar-chart.config'
import { LineChartData } from '@shared/components/line-chart/line-chart.config'
import { RevenueByPaymentType, RevenueSeries } from './revenue-api.types'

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

/** True when no payment fell in the period (every point is zero). */
export function isSeriesEmpty(series: RevenueSeries): boolean {
  return series.points.every((p) => p.inclVat === 0 && p.exclVat === 0)
}
