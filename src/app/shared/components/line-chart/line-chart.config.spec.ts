import { DEFAULT_PALETTE, formatChartLabel } from '../chart-common'
import { LineChartInput, buildLineChartConfig } from './line-chart.config'

const BASE: LineChartInput = {
  granularity: 'day',
  points: ['2026-03-09', '2026-03-10', '2026-03-11'],
  series: [
    { label: 'Incl', data: [1500, 2000, null] },
    { label: 'Excl', data: [1000, 1500, 2500] },
    { label: 'Avg', data: [1, 2, 3], dashed: true, neutral: true }
  ]
}
const ARABIC_INDIC = /[٠-٩۰-۹]/

describe('line chart config', () => {
  it('labels days with month names in the current language', () => {
    const en = buildLineChartConfig({ ...BASE, lang: 'en' })
    const ar = buildLineChartConfig({ ...BASE, lang: 'ar' })
    expect(en.data.labels).toEqual(['9 Mar', '10 Mar', '11 Mar'])
    expect(ar.data.labels?.[0]).toBe('9 مارس')
  })

  it('uses Latin digits in Arabic (axis, tooltip title and values)', () => {
    const cfg = buildLineChartConfig({ ...BASE, lang: 'ar', currency: 'EGP' })
    expect(
      (cfg.data.labels as string[]).some((l) => ARABIC_INDIC.test(l))
    ).toBe(false)
    expect(formatChartLabel('2026-03-09', 'day', 'ar', true)).toBe(
      '9 مارس 2026'
    )
    const tooltip = cfg.options!.plugins!.tooltip!.callbacks!
    const title = tooltip.title!.call({} as never, [{ dataIndex: 1 }] as never)
    expect(ARABIC_INDIC.test(String(title))).toBe(false)
    const label = tooltip.label!.call(
      {} as never,
      { dataset: { label: 'Incl' }, parsed: { y: 1234.5 } } as never
    )
    expect(label).toBe('Incl: 1,234.50 EGP')
  })

  it('formats week, month and hour buckets', () => {
    expect(formatChartLabel('2026-03-09', 'week', 'en')).toBe('9 Mar')
    expect(formatChartLabel('2026-03-01', 'month', 'en')).toBe('Mar 2026')
    expect(formatChartLabel('2026-03-01', 'month', 'en', true)).toBe(
      'March 2026'
    )
    expect(formatChartLabel('14:00', 'hour', 'ar')).toBe('14:00')
    expect(formatChartLabel('Mar 2026', 'month', 'en')).toBe('Mar 2026')
  })

  it('reverses the x axis and moves y to the right in RTL only', () => {
    const rtl = buildLineChartConfig({ ...BASE, lang: 'ar' }).options!
    const ltr = buildLineChartConfig({ ...BASE, lang: 'en' }).options!
    expect(rtl.scales!['x']).toMatchObject({ reverse: true })
    expect(rtl.scales!['y']).toMatchObject({ position: 'right' })
    expect(rtl.plugins!.legend).toMatchObject({ rtl: true })
    expect(ltr.scales!['x']).toMatchObject({ reverse: false })
    expect(ltr.scales!['y']).toMatchObject({ position: 'left' })
  })

  it('draws one dashed neutral series and fixed colours for the rest', () => {
    const { datasets } = buildLineChartConfig({ ...BASE, lang: 'en' }).data
    expect(datasets[0].borderColor).toBe(DEFAULT_PALETTE.series[0])
    expect(datasets[1].borderColor).toBe(DEFAULT_PALETTE.series[1])
    expect(datasets[2].borderColor).toBe(DEFAULT_PALETTE.other)
    expect(datasets[2]).toMatchObject({ borderDash: [6, 4] })
    expect(datasets[0]).toMatchObject({ borderDash: [] })
  })

  it('draws a coloured legend swatch per line', () => {
    const legend = buildLineChartConfig({ ...BASE, lang: 'ar' }).options!
      .plugins!.legend!
    expect(legend.labels).toMatchObject({ usePointStyle: false, boxWidth: 24 })
    expect(legend.rtl).toBe(true)
  })

  it('turns datalabels off, shows a legend for 2+ series, keeps gaps', () => {
    const cfg = buildLineChartConfig({ ...BASE, lang: 'en' })
    expect(cfg.options!.plugins!.datalabels).toEqual({ display: false })
    expect(cfg.options!.plugins!.legend!.display).toBe(true)
    const single = buildLineChartConfig({
      ...BASE,
      series: [BASE.series[0]],
      lang: 'en'
    })
    expect(single.options!.plugins!.legend!.display).toBe(false)
    expect(cfg.data.datasets[0].data[2]).toBeNull()
  })

  it('formats axis ticks with Latin digits and K / M', () => {
    const cfg = buildLineChartConfig({ ...BASE, lang: 'ar' })
    const tick = (
      cfg.options!.scales!['y'] as {
        ticks: { callback: (v: number) => string }
      }
    ).ticks.callback
    expect(tick(1500)).toBe('1.5K')
    expect(tick(2_000_000)).toBe('2M')
    expect(tick(950)).toBe('950')
  })

  it('respects reduced motion', () => {
    expect(
      buildLineChartConfig({ ...BASE, reducedMotion: true }).options!.animation
    ).toBe(false)
    expect(buildLineChartConfig(BASE).options!.animation).toEqual({
      duration: 400
    })
  })
})
