import { DEFAULT_PALETTE } from '../chart-common'
import {
  BarChartInput,
  buildBarChartConfig,
  wrapAxisLabel
} from './bar-chart.config'

const BASE: BarChartInput = {
  seriesLabel: 'Amount',
  categories: [
    { key: 'new', label: 'New subscription', value: 12000 },
    { key: 'renewal', label: 'Renewal', value: 8000.5 },
    { key: 'change', label: 'Plan change', value: 0 }
  ]
}

describe('bar chart config', () => {
  it('draws one bar per category with the labels given (any language)', () => {
    const ar = buildBarChartConfig({
      ...BASE,
      lang: 'ar',
      categories: [{ key: 'new', label: 'اشتراك جديد', value: 5 }]
    })
    expect(ar.data.labels).toEqual([['اشتراك', 'جديد']])
    const en = buildBarChartConfig({ ...BASE, lang: 'en' })
    expect(en.data.labels).toEqual([
      ['New', 'subscription'],
      'Renewal',
      ['Plan', 'change']
    ])
    expect(en.data.datasets[0].data).toEqual([12000, 8000.5, 0])
  })

  it('wraps multi-word axis labels one word per line', () => {
    expect(wrapAxisLabel('New subscription')).toEqual(['New', 'subscription'])
    expect(wrapAxisLabel('Renewal')).toBe('Renewal')
  })

  it('keeps the full label in the tooltip title', () => {
    const cfg = buildBarChartConfig({ ...BASE, lang: 'en' })
    const title = cfg.options!.plugins!.tooltip!.callbacks!.title!.call(
      {} as never,
      [{ dataIndex: 0 }] as never
    )
    expect(title).toBe('New subscription')
  })

  it('outlines the bars so light colours keep 3:1 contrast', () => {
    const [ds] = buildBarChartConfig({ ...BASE, lang: 'en' }).data.datasets
    expect(ds.borderWidth).toBeGreaterThanOrEqual(1)
    expect(ds.borderColor).toBe(DEFAULT_PALETTE.muted)
  })

  it('gives each category a fixed colour in palette order', () => {
    const [ds] = buildBarChartConfig({ ...BASE, lang: 'en' }).data.datasets
    expect(ds.backgroundColor).toEqual(DEFAULT_PALETTE.series.slice(0, 3))
  })

  it('is RTL aware', () => {
    const rtl = buildBarChartConfig({ ...BASE, lang: 'ar' }).options!
    const ltr = buildBarChartConfig({ ...BASE, lang: 'en' }).options!
    expect(rtl.scales!['x']).toMatchObject({ reverse: true })
    expect(rtl.scales!['y']).toMatchObject({ position: 'right' })
    expect(ltr.scales!['x']).toMatchObject({ reverse: false })
    expect(ltr.scales!['y']).toMatchObject({ position: 'left' })
  })

  it('uses Latin digits for ticks and tooltips in Arabic', () => {
    const cfg = buildBarChartConfig({ ...BASE, lang: 'ar', currency: 'EGP' })
    const tick = (
      cfg.options!.scales!['y'] as {
        ticks: { callback: (v: number) => string }
      }
    ).ticks.callback
    expect(tick(12000)).toBe('12K')
    const label = cfg.options!.plugins!.tooltip!.callbacks!.label!.call(
      {} as never,
      { dataset: { label: 'Amount' }, parsed: { y: 8000.5 } } as never
    )
    expect(label).toBe('Amount: 8,000.50 EGP')
    expect(label).not.toMatch(/[٠-٩]/)
  })

  it('has no legend or datalabels and honours reduced motion', () => {
    const cfg = buildBarChartConfig({ ...BASE, reducedMotion: true })
    expect(cfg.options!.plugins!.legend!.display).toBe(false)
    expect(cfg.options!.plugins!.datalabels).toEqual({ display: false })
    expect(cfg.options!.animation).toBe(false)
  })
})
