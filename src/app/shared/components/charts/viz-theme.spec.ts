import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { VIZ_FALLBACK, readVizTheme, seriesColors } from './viz-theme'

const scss = readFileSync(
  join(process.cwd(), 'src/styles/_dashboard.scss'),
  'utf8'
)

/** Token values of each top-level block that defines `--viz-average`. */
function blocks(): Record<string, string>[] {
  const out: Record<string, string>[] = []
  for (const match of scss.matchAll(/^[^\s/][^{]*\{([^}]*)\}/gm)) {
    const tokens: Record<string, string> = {}
    for (const t of match[1].matchAll(/(--viz-[\w-]+):\s*(#[0-9a-f]{6})/gi)) {
      tokens[t[1]] = t[2].toLowerCase()
    }
    if (tokens['--viz-average']) out.push(tokens)
  }
  return out
}

describe('viz theme tokens', () => {
  it('defines a neutral average colour for light and dark', () => {
    expect(blocks().length).toBeGreaterThanOrEqual(2)
  })

  it('keeps the average colour apart from every series and the previous colour', () => {
    for (const tokens of blocks()) {
      const average = tokens['--viz-average']
      const others = Object.entries(tokens)
        .filter(
          ([name]) =>
            /^--viz-series-\d$/.test(name) || name === '--viz-previous'
        )
        .map(([, value]) => value)
      expect(others).not.toContain(average)
    }
  })

  it('has a fallback average that no restaurant series or previous uses', () => {
    const theme = readVizTheme(null)
    expect(theme.average).toBe(VIZ_FALLBACK.average)
    expect(seriesColors(theme)).not.toContain(theme.average)
    expect(theme.average).not.toBe(theme.previous)
  })

  it('has six distinct restaurant series colours', () => {
    const colors = seriesColors(VIZ_FALLBACK)
    expect(new Set(colors).size).toBe(6)
    expect(colors).not.toContain(VIZ_FALLBACK.previous)
  })
})
