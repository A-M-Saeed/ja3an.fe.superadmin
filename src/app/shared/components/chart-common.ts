// Type augmentation only: registers the `datalabels` plugin option typings.
import type {} from 'chartjs-plugin-datalabels'

export type ChartLang = 'ar' | 'en'
export type ChartGranularity = 'day' | 'week' | 'month' | 'hour'

/** Canvas colours cannot use `var()`: they are read from the CSS tokens. */
export interface ChartPalette {
  /** Categorical colours in a fixed order (`--chart-1` ...). */
  series: string[]
  /** The neutral colour (`--chart-other`), e.g. for an average line. */
  other: string
  text: string
  muted: string
  grid: string
  surface: string
  tooltipBg: string
  tooltipText: string
  font: string
}

export const DEFAULT_PALETTE: ChartPalette = {
  series: [
    '#7a2e77',
    '#ef6c33',
    '#1baf7a',
    '#eda100',
    '#e87ba4',
    '#2a78d6',
    '#008300'
  ],
  other: '#a798a9',
  text: '#241a25',
  muted: '#6b5e6d',
  grid: '#eee9ef',
  surface: '#ffffff',
  tooltipBg: '#241a25',
  tooltipText: '#ffffff',
  font: 'system-ui, sans-serif'
}

/** Resolves the palette from the CSS custom properties of `el`. */
export function readPalette(
  el: Element = document.documentElement
): ChartPalette {
  const css = getComputedStyle(el)
  const read = (name: string, fallback: string): string =>
    css.getPropertyValue(name).trim() || fallback
  return {
    series: DEFAULT_PALETTE.series.map((fallback, i) =>
      read(`--chart-${i + 1}`, fallback)
    ),
    other: read('--chart-other', DEFAULT_PALETTE.other),
    text: read('--text', DEFAULT_PALETTE.text),
    muted: read('--gray-600', DEFAULT_PALETTE.muted),
    grid: read('--line-soft', DEFAULT_PALETTE.grid),
    surface: read('--surface', DEFAULT_PALETTE.surface),
    tooltipBg: read('--gray-900', DEFAULT_PALETTE.tooltipBg),
    tooltipText: read('--white', DEFAULT_PALETTE.tooltipText),
    font: read('--font', DEFAULT_PALETTE.font)
  }
}

/** The environment every builder needs besides its data. */
export interface ChartEnv {
  lang?: ChartLang
  /** Defaults to `lang === 'ar'`. */
  rtl?: boolean
  palette?: ChartPalette
  /** Turn the Chart.js animation off (`prefers-reduced-motion`). */
  reducedMotion?: boolean
}

/** How values are written in tooltips (axes always use K / M). */
export interface ChartValueFormat {
  /** Currency code; the label is `currencyLabel` or the code itself. */
  currency?: string | null
  currencyLabel?: string | null
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const HOUR = /^\d{2}:\d{2}$/

const formatters = new Map<string, Intl.DateTimeFormat>()
function dateFormatter(
  lang: ChartLang,
  opts: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const key = `${lang}|${JSON.stringify(opts)}`
  let f = formatters.get(key)
  if (!f) {
    // Latin digits in both languages; only month names follow the language.
    f = new Intl.DateTimeFormat(
      `${lang === 'en' ? 'en-GB' : 'ar'}-u-ca-gregory-nu-latn`,
      {
        timeZone: 'UTC',
        numberingSystem: 'latn',
        ...opts
      }
    )
    formatters.set(key, f)
  }
  return f
}

/**
 * Axis (or, with `long`, tooltip) text of a chart bucket. `x` is a Cairo
 * `yyyy-MM-dd` or an `HH:mm` hour; anything else is returned unchanged, so an
 * already formatted label passes through. Month and day names follow `lang`,
 * digits are Latin (FR-011).
 */
export function formatChartLabel(
  x: string,
  granularity: ChartGranularity,
  lang: ChartLang,
  long = false
): string {
  if (granularity === 'hour' || HOUR.test(x)) return x
  const m = DAY.exec(x)
  if (!m) return x
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12))
  if (Number.isNaN(date.getTime())) return x
  if (granularity === 'month') {
    return dateFormatter(lang, {
      month: long ? 'long' : 'short',
      year: 'numeric'
    }).format(date)
  }
  return dateFormatter(
    lang,
    long
      ? { day: 'numeric', month: 'long', year: 'numeric' }
      : { day: 'numeric', month: 'short' }
  ).format(date)
}

const NUMBER = new Intl.NumberFormat('en-US-u-nu-latn', {
  maximumFractionDigits: 2,
  numberingSystem: 'latn'
})
const SHORT = new Intl.NumberFormat('en-US-u-nu-latn', {
  maximumFractionDigits: 1,
  numberingSystem: 'latn'
})
const MONEY = new Intl.NumberFormat('en-US-u-nu-latn', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  numberingSystem: 'latn'
})

const LRM = '‎'

/**
 * A negative number starts with a left-to-right mark so the minus stays on
 * the left of the digits in a right-to-left context (no `200-`).
 */
function bidiSafe(text: string): string {
  return text.startsWith('-') ? `${LRM}${text}` : text
}

/** `1.5K`, `2M`, `950`: Latin digits for axis ticks. */
export function formatAxisNumber(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return bidiSafe(`${SHORT.format(value / 1_000_000)}M`)
  if (abs >= 1_000) return bidiSafe(`${SHORT.format(value / 1_000)}K`)
  return bidiSafe(NUMBER.format(value))
}

/** Tooltip value: `1,234.50 EGP` with a currency, else `1,234`. */
export function formatTooltipValue(
  value: number,
  format: ChartValueFormat = {}
): string {
  if (format.currency) {
    return `${bidiSafe(MONEY.format(value))} ${format.currencyLabel || format.currency}`
  }
  return bidiSafe(NUMBER.format(value))
}

/** Number of x ticks that fit a chart, by bucket type. */
export const MAX_X_TICKS = 8

/** True when the user asks for reduced motion. */
export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
