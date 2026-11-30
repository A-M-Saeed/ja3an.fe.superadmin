import {
  DataQualityItem,
  RevenueDataQuality,
  RevenueSeries
} from './revenue-api.types'
import {
  isSeriesEmpty,
  itemDetail,
  itemStatusKey,
  shortPaymentId,
  railLabelKey,
  sharePercent,
  toDataQualityView,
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

  describe('data quality view', () => {
    const report = (counts: number[]): RevenueDataQuality => ({
      from: '2026-11-01',
      to: '2026-11-30',
      currency: 'EGP',
      checks: [
        'duplicateInvoiceRows',
        'taxMismatch',
        'restaurantMissing',
        'taxRateNot14',
        'paidWithoutPaidAt',
        'nonEgpOrEmptyCurrency'
      ].map((code, i) => ({
        code: code as never,
        count: counts[i],
        amountAffected: counts[i] * 10,
        scope: 'period'
      }))
    })

    it('is all clear when every count is zero', () => {
      const v = toDataQualityView(report([0, 0, 0, 0, 0, 0]))
      expect(v.allClear).toBe(true)
      expect(v.totalIssues).toBe(0)
    })

    it('sums every count into the issue total and orders by the contract', () => {
      const v = toDataQualityView(report([1, 2, 0, 3, 0, 4]))
      expect(v.allClear).toBe(false)
      expect(v.totalIssues).toBe(10)
      expect(v.checks.map((c) => c.code)).toEqual([
        'taxMismatch',
        'taxRateNot14',
        'restaurantMissing',
        'paidWithoutPaidAt',
        'nonEgpOrEmptyCurrency',
        'duplicateInvoiceRows'
      ])
    })

    it('drops a check code it does not know', () => {
      const r = report([0, 0, 0, 0, 0, 0])
      r.checks.push({
        code: 'unknownProduct' as never,
        count: 5,
        amountAffected: 0,
        scope: 'period'
      })
      const v = toDataQualityView(r)
      expect(v.checks).toHaveLength(6)
      expect(v.allClear).toBe(true)
    })
  })
})

describe('data quality item helpers', () => {
  const item: DataQualityItem = {
    paymentId: 'abcdef12-0000-4000-8000-000000000001',
    restaurantId: 'r1',
    restaurantName: null,
    amount: 10,
    subtotal: 8.77,
    tax: 1.23,
    currency: '',
    status: 'Paid',
    paidAt: null,
    invoiceId: 'inv-12345678-xyz',
    createdAt: '2026-11-01T10:00:00+02:00'
  }

  it('shortens a payment id to 8 characters', () => {
    expect(shortPaymentId(item.paymentId)).toBe('abcdef12')
    expect(shortPaymentId('p1')).toBe('p1')
  })

  it('maps known statuses to keys and leaves unknown ones as text', () => {
    expect(itemStatusKey('Paid')).toBe('paid')
    expect(itemStatusKey('Weird')).toBeNull()
  })

  it('gives the check-specific detail only where it is useful', () => {
    expect(itemDetail('nonEgpOrEmptyCurrency', item)).toEqual({
      kind: 'noCurrency'
    })
    expect(
      itemDetail('nonEgpOrEmptyCurrency', { ...item, currency: 'USD' })
    ).toEqual({ kind: 'currency', value: 'USD' })
    expect(itemDetail('duplicateInvoiceRows', item)).toEqual({
      kind: 'invoice',
      value: 'inv-1234'
    })
    expect(
      itemDetail('duplicateInvoiceRows', { ...item, invoiceId: null })
    ).toEqual({ kind: 'noInvoice' })
    expect(itemDetail('taxMismatch', item)).toBeNull()
    expect(itemDetail('restaurantMissing', item)).toBeNull()
  })
})
