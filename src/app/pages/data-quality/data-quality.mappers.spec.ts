import type {
  DataQualityItem,
  RevenueDataQuality
} from './data-quality-api.types'
import {
  itemDetail,
  itemStatusKey,
  shortPaymentId,
  toDataQualityView
} from './data-quality.mappers'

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
