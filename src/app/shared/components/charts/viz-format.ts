import { formatNumber } from '@angular/common'

/**
 * Number formats of the dashboard: Latin digits in both languages (as the
 * money pipe), thousands separators, used with `tabular-nums` so digits do not
 * jitter while counting.
 */
export type VizFormat = 'count' | 'money' | 'moneyWhole' | 'percent' | 'decimal'

/**
 * `currency` is the already translated currency word ("EGP" / "جنيه"); an
 * empty one writes the bare number.
 */
export function formatViz(
  value: number,
  format: VizFormat,
  currency = ''
): string {
  if (!Number.isFinite(value)) return '—'
  switch (format) {
    case 'money': {
      const amount = formatNumber(value, 'en-US', '1.2-2')
      return currency ? `${amount} ${currency}` : amount
    }
    case 'moneyWhole': {
      // KPI tiles: whole currency units, the money pipe's order and word.
      const whole = formatNumber(Math.round(value), 'en-US', '1.0-0')
      return currency ? `${whole} ${currency}` : whole
    }
    case 'percent':
      return `${formatNumber(value, 'en-US', '1.1-1')}%`
    case 'decimal':
      return formatNumber(value, 'en-US', '1.1-1')
    case 'count':
    default:
      return formatNumber(Math.round(value), 'en-US', '1.0-0')
  }
}

/** Axis ticks: 12k, 8k, 1.2M. */
export function formatCompact(value: number): string {
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value)
}
