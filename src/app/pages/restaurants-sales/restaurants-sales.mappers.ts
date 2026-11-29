import { displayName } from '@core/restaurant-options/restaurant-name'
import { LineChartData } from '@shared/components/line-chart/line-chart.config'
import { SalesResult } from './restaurants-sales-api.types'

export type SalesMetric = 'sales' | 'netSales'

export type CountForm = 'one' | 'two' | 'few' | 'other'

/**
 * The plural form of "total of N restaurants". Zero and the Arabic "many"
 * (11 to 99) use `other`, the pattern with the singular accusative noun.
 */
export function restaurantCountForm(lang: string, count: number): CountForm {
  const form = new Intl.PluralRules(lang).select(count)
  return form === 'one' || form === 'two' || form === 'few' ? form : 'other'
}

/** Fills `{{count}}` of a plural pattern. */
export function fillCount(pattern: string, count: number): string {
  return pattern.replace(/\{\{\s*count\s*\}\}/g, String(count))
}

export interface SalesLineLabels {
  lang: string
  /** Name of the average line. */
  average: string
  /** Legend text of a series without any name (never the raw key). */
  unnamed: string
}

/**
 * One line per server series, exactly as received (order, values and count);
 * the `average` kind is dashed and neutral. Totals are never derived here.
 */
export function toSalesLineChart(
  result: SalesResult,
  metric: SalesMetric,
  labels: SalesLineLabels
): LineChartData {
  return {
    granularity: result.granularity,
    currency: result.currency,
    points: result.labels,
    series: result.series.map((s) => {
      const average = s.kind === 'average'
      return {
        label: average
          ? labels.average
          : displayName(s, labels.lang, labels.unnamed),
        data: metric === 'sales' ? s.salesPoints : s.netSalesPoints,
        dashed: average,
        neutral: average
      }
    })
  }
}

/** True when no line has a sales or net sales point other than zero. */
export function isSalesEmpty(result: SalesResult): boolean {
  return result.series.every(
    (s) =>
      s.salesPoints.every((v) => v === 0) &&
      s.netSalesPoints.every((v) => v === 0)
  )
}
