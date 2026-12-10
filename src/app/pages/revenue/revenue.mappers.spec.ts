import { RevenueSeries } from './revenue-api.types'
import {
  isSeriesEmpty,
  railLabelKey,
  sharePercent,
  toRailRows,
  toBarChartData,
  toLineChartData
} from './revenue.mappers'

const series: RevenueSeries = {
  granularity: 'week',
  currency: 'EGP',
  points: [
    {
      date: '2026-11-07',
      inclVat: 30,
      exclVat: 26.31,
      byPaymentType: {
        newSubscription: 26.31,
        renewal: 0,
        planChange: 0,
        addOn: 0
      }
    },
    {
      date: '2026-11-14',
      inclVat: 11.4,
      exclVat: 10,
      byPaymentType: {
        newSubscription: 0,
        renewal: 10,
        planChange: 0,
        addOn: 0
      }
    }
  ],
  paymentTypeTotals: {
    newSubscription: 26.31,
    renewal: 10,
    planChange: 3,
    addOn: 1.5
  }
}

const empty: RevenueSeries = {
  ...series,
  points: series.points.map((p) => ({ ...p, inclVat: 0, exclVat: 0 })),
  paymentTypeTotals: { newSubscription: 0, renewal: 0, planChange: 0, addOn: 0 }
}

describe('revenue mappers', () => {
  it('maps the series to two lines over the server dates and granularity', () => {
    const data = toLineChartData(series, {
      inclVat: 'Including VAT',
      exclVat: 'Excluding VAT'
    })
    expect(data.granularity).toBe('week')
    expect(data.currency).toBe('EGP')
    expect(data.points).toEqual(['2026-11-07', '2026-11-14'])
    expect(data.series).toEqual([
      { label: 'Including VAT', data: [30, 11.4] },
      { label: 'Excluding VAT', data: [26.31, 10] }
    ])
  })

  it('passes the server figures through without recomputing', () => {
    const data = toLineChartData(series, { inclVat: 'a', exclVat: 'b' })
    // 30 / 1.14 would be 26.32: the stored per-payment sum is kept.
    expect(data.series[1].data[0]).toBe(26.31)
  })

  it('maps the payment type totals to four ordered bars', () => {
    const data = toBarChartData(
      series,
      {
        newSubscription: 'New subscription',
        renewal: 'Renewal',
        planChange: 'Plan change',
        addOn: 'Add-on'
      },
      'Revenue excluding VAT'
    )
    expect(data.currency).toBe('EGP')
    expect(data.seriesLabel).toBe('Revenue excluding VAT')
    expect(data.categories).toEqual([
      { key: 'newSubscription', label: 'New subscription', value: 26.31 },
      { key: 'renewal', label: 'Renewal', value: 10 },
      { key: 'planChange', label: 'Plan change', value: 3 },
      { key: 'addOn', label: 'Add-on', value: 1.5 }
    ])
  })

  it('is empty only when every point is zero', () => {
    expect(isSeriesEmpty(series)).toBe(false)
    expect(isSeriesEmpty(empty)).toBe(true)
    expect(isSeriesEmpty({ ...empty, points: [] })).toBe(true)
  })

  it('maps rails to translated keys; null and unknown become unknown', () => {
    expect(railLabelKey('Card')).toBe('card')
    expect(railLabelKey('Fawry')).toBe('fawry')
    expect(railLabelKey('MobileWallets')).toBe('mobileWallets')
    expect(railLabelKey(null)).toBe('unknown')
    expect(railLabelKey('Crypto')).toBe('unknown')
  })

  it('folds rails into buckets, biggest first, unknown last', () => {
    expect(
      toRailRows([
        { rail: null, count: 9 },
        { rail: 'Fawry', count: 2 },
        { rail: 'Card', count: 5 },
        { rail: 'Crypto', count: 1 }
      ])
    ).toEqual([
      { key: 'card', count: 5 },
      { key: 'fawry', count: 2 },
      { key: 'unknown', count: 10 }
    ])
  })

  it('turns a share into a whole percentage', () => {
    expect(sharePercent(0.4286)).toBe(43)
    expect(sharePercent(1)).toBe(100)
    expect(sharePercent(0)).toBe(0)
  })
})
