import { ChartLang, formatChartLabel } from '@shared/components/chart-common'
import { LineChartData } from '@shared/components/line-chart/line-chart.config'
import { SignUpSeries } from './users-api.types'

export interface SignUpsChart {
  /** Line chart input: one `count` series over the server buckets. */
  data: LineChartData
  /**
   * The point dates as display labels (month and day names in the language,
   * Latin digits), one per point; the chart formats the same way internally.
   */
  labels: string[]
  /** No points, or every count is 0: the card renders its empty state. */
  isEmpty: boolean
}

export interface SignUpsLabels {
  lang: string
  /** Name of the single series (legend and tooltip). */
  series: string
}

/** Server counts are passed through untouched; nothing is recomputed. */
export function toSignUpsChart(
  series: SignUpSeries,
  labels: SignUpsLabels
): SignUpsChart {
  const lang: ChartLang = labels.lang === 'en' ? 'en' : 'ar'
  return {
    data: {
      granularity: series.granularity,
      points: series.points.map((p) => p.date),
      series: [
        { label: labels.series, data: series.points.map((p) => p.count) }
      ]
    },
    labels: series.points.map((p) =>
      formatChartLabel(p.date, series.granularity, lang)
    ),
    isEmpty: isSignUpsEmpty(series)
  }
}

export function isSignUpsEmpty(series: SignUpSeries): boolean {
  return series.points.every((p) => p.count === 0)
}
