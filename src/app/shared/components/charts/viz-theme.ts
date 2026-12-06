/**
 * The chart colours, read from the `--viz-*` / `--dash-*` CSS tokens on
 * `<html>` so the canvas follows light and dark. Canvas cannot resolve CSS
 * variables itself; call again after a theme switch.
 */
export interface VizTheme {
  series1: string
  series2: string
  series3: string
  series4: string
  series5: string
  series6: string
  previous: string
  average: string
  grid: string
  ink: string
  muted: string
  surface: string
  line: string
}

export const VIZ_FALLBACK: VizTheme = {
  series1: '#7a3b76',
  series2: '#e8692e',
  series3: '#0e9488',
  series4: '#2f78c4',
  series5: '#b8860b',
  series6: '#d6457f',
  previous: '#a99dad',
  average: '#3f3844',
  grid: '#efeaf0',
  ink: '#29212d',
  muted: '#6b5f70',
  surface: '#ffffff',
  line: '#e8e1e9'
}

export function readVizTheme(
  root: Element | null = globalThis.document?.documentElement ?? null
): VizTheme {
  if (!root || typeof getComputedStyle !== 'function') return VIZ_FALLBACK
  const style = getComputedStyle(root)
  const token = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback
  return {
    series1: token('--viz-series-1', VIZ_FALLBACK.series1),
    series2: token('--viz-series-2', VIZ_FALLBACK.series2),
    series3: token('--viz-series-3', VIZ_FALLBACK.series3),
    series4: token('--viz-series-4', VIZ_FALLBACK.series4),
    series5: token('--viz-series-5', VIZ_FALLBACK.series5),
    series6: token('--viz-series-6', VIZ_FALLBACK.series6),
    previous: token('--viz-previous', VIZ_FALLBACK.previous),
    average: token('--viz-average', VIZ_FALLBACK.average),
    grid: token('--viz-grid', VIZ_FALLBACK.grid),
    ink: resolveHex(token('--dash-ink', ''), VIZ_FALLBACK.ink, style),
    muted: resolveHex(token('--dash-muted', ''), VIZ_FALLBACK.muted, style),
    surface: resolveHex(
      token('--dash-surface', ''),
      VIZ_FALLBACK.surface,
      style
    ),
    line: resolveHex(token('--dash-line', ''), VIZ_FALLBACK.line, style)
  }
}

/** The six categorical series colours in order (restaurant lines). */
export function seriesColors(theme: VizTheme): string[] {
  return [
    theme.series1,
    theme.series2,
    theme.series3,
    theme.series4,
    theme.series5,
    theme.series6
  ]
}

/** `--dash-*` tokens may point at another variable: follow one `var(--x)` hop. */
function resolveHex(
  value: string,
  fallback: string,
  style: CSSStyleDeclaration
): string {
  const ref = /^var\((--[\w-]+)\)$/.exec(value)
  if (ref) return style.getPropertyValue(ref[1]).trim() || fallback
  return value || fallback
}

/** `#rrggbb` → `rgba(r, g, b, a)`; anything else comes back unchanged. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())
  if (!hex) return color
  const n = parseInt(hex[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}
