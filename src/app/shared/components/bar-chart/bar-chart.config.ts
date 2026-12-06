import type { ChartConfiguration } from 'chart.js'
import {
  ChartEnv,
  ChartValueFormat,
  DEFAULT_PALETTE,
  formatAxisNumber,
  formatTooltipValue
} from '../chart-common'

export interface BarCategory {
  /** Stable id of the category (its colour follows it, never its rank). */
  key: string
  /** Axis and tooltip text (already translated, so it follows the language). */
  label: string
  value: number
}

/** Data of a bar chart: one bar per category. */
export interface BarChartData extends ChartValueFormat {
  /** Name of the measure, shown in the tooltip (already translated). */
  seriesLabel: string
  categories: BarCategory[]
}

export type BarChartInput = BarChartData & ChartEnv

/**
 * Axis text of a category: one line per word, so neighbouring labels never run
 * into each other (Chart.js draws an array as several lines).
 */
export function wrapAxisLabel(label: string): string | string[] {
  const words = label.trim().split(/\s+/)
  return words.length > 1 ? words : label
}

/** Pure builder: no canvas, no DOM, safe to unit test. */
export function buildBarChartConfig(
  input: BarChartInput
): ChartConfiguration<'bar'> {
  const lang = input.lang ?? 'ar'
  const rtl = input.rtl ?? lang === 'ar'
  const palette = input.palette ?? DEFAULT_PALETTE
  const font = { family: palette.font, size: 12 }
  const tickFont = { family: palette.font, size: 11 }
  const colours = input.categories.map(
    (_, i) => palette.series[i % palette.series.length]
  )

  return {
    type: 'bar',
    data: {
      labels: input.categories.map((c) => wrapAxisLabel(c.label)),
      datasets: [
        {
          label: input.seriesLabel,
          data: input.categories.map((c) => c.value),
          backgroundColor: colours,
          // Outline keeps every bar at 3:1 against the card (light colours).
          borderColor: palette.muted,
          borderWidth: 1,
          borderRadius: { topLeft: 4, topRight: 4 },
          borderSkipped: 'bottom',
          maxBarThickness: 56
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: input.reducedMotion ? false : { duration: 400 },
      layout: { padding: { top: 4, left: 8, right: 8 } },
      scales: {
        x: {
          reverse: rtl,
          grid: { display: false },
          border: { color: palette.grid },
          ticks: {
            color: palette.text,
            font: tickFont,
            maxRotation: 0,
            autoSkip: false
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
        legend: { display: false },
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
                ? (input.categories[items[0].dataIndex]?.label ?? '')
                : '',
            label: (item) =>
              `${item.dataset.label}: ${formatTooltipValue(item.parsed.y ?? 0, input)}`
          }
        }
      }
    }
  }
}
