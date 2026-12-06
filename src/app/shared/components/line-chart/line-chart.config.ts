import type { ChartConfiguration } from 'chart.js'
import {
  ChartEnv,
  ChartGranularity,
  ChartValueFormat,
  DEFAULT_PALETTE,
  MAX_X_TICKS,
  formatAxisNumber,
  formatChartLabel,
  formatTooltipValue
} from '../chart-common'

export interface LineSeries {
  /** Legend and tooltip name (already translated). */
  label: string
  /** One value per point; `null` leaves a gap. */
  data: (number | null)[]
  /** Dashed line, e.g. the "average" series. */
  dashed?: boolean
  /** Neutral colour (`--chart-other`) instead of the next categorical one. */
  neutral?: boolean
}

/** Data of a line chart; `points` are Cairo `yyyy-MM-dd` or `HH:mm` hours. */
export interface LineChartData extends ChartValueFormat {
  granularity: ChartGranularity
  points: string[]
  series: LineSeries[]
}

export type LineChartInput = LineChartData & ChartEnv

/** Pure builder: no canvas, no DOM, safe to unit test. */
export function buildLineChartConfig(
  input: LineChartInput
): ChartConfiguration<'line'> {
  const lang = input.lang ?? 'ar'
  const rtl = input.rtl ?? lang === 'ar'
  const palette = input.palette ?? DEFAULT_PALETTE
  const { granularity, points } = input
  const font = { family: palette.font, size: 12 }
  const showMarkers = points.length <= 31
  let nextColour = 0

  const datasets = input.series.map((s) => {
    const colour = s.neutral
      ? palette.other
      : palette.series[nextColour++ % palette.series.length]
    return {
      label: s.label,
      data: s.data,
      borderColor: colour,
      backgroundColor: colour,
      borderWidth: 2,
      borderDash: s.dashed ? [6, 4] : [],
      pointRadius: showMarkers ? 3 : 0,
      pointHoverRadius: 5,
      pointBackgroundColor: colour,
      pointBorderColor: palette.surface,
      pointBorderWidth: 2,
      tension: 0,
      spanGaps: false
    }
  })

  return {
    type: 'line',
    data: {
      labels: points.map((x) => formatChartLabel(x, granularity, lang)),
      datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: input.reducedMotion ? false : { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 4, left: 12, right: 12 } },
      scales: {
        x: {
          reverse: rtl,
          grid: { display: false },
          border: { color: palette.grid },
          ticks: {
            color: palette.muted,
            font,
            maxRotation: 0,
            autoSkip: true,
            autoSkipPadding: 24,
            maxTicksLimit: MAX_X_TICKS
          }
        },
        y: {
          position: rtl ? 'right' : 'left',
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: {
            color: palette.muted,
            font,
            maxTicksLimit: 6,
            callback: (value) => formatAxisNumber(Number(value))
          }
        }
      },
      plugins: {
        datalabels: { display: false },
        legend: {
          display: datasets.length >= 2,
          position: 'top',
          align: 'start',
          rtl,
          textDirection: rtl ? 'rtl' : 'ltr',
          labels: {
            color: palette.text,
            font,
            // Coloured swatches (the dataset colour) identify each line.
            usePointStyle: false,
            boxWidth: 24,
            boxHeight: 4,
            useBorderRadius: true,
            borderRadius: 2
          }
        },
        tooltip: {
          rtl,
          textDirection: rtl ? 'rtl' : 'ltr',
          backgroundColor: palette.tooltipBg,
          titleColor: palette.tooltipText,
          bodyColor: palette.tooltipText,
          titleFont: { ...font, weight: 'bold' },
          bodyFont: font,
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            title: (items) =>
              items.length
                ? formatChartLabel(
                    points[items[0].dataIndex] ?? '',
                    granularity,
                    lang,
                    true
                  )
                : '',
            label: (item) =>
              item.parsed.y == null
                ? `${item.dataset.label}: -`
                : `${item.dataset.label}: ${formatTooltipValue(item.parsed.y, input)}`
          }
        }
      }
    }
  }
}
