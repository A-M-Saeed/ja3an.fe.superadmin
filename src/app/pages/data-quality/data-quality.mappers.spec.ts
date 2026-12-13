import type { DataQualityCheck } from './data-quality-api.types'
import { HIDDEN_CHECK_CODES } from './data-quality.hidden-checks'
import {
  ITEM_COLUMNS,
  SEVERITY_STYLES,
  isVisibleCheck,
  itemRailKey,
  itemStatusKey,
  shortId,
  toDataQualityView
} from './data-quality.mappers'
import { check, report } from './testing/data-quality-fixtures'

describe('HIDDEN_CHECK_CODES', () => {
  it('lists the removed checks and the temporarily hidden taxMismatch', () => {
    expect([...HIDDEN_CHECK_CODES].sort()).toEqual([
      'nonEgpOrEmptyCurrency',
      'taxMismatch',
      'taxRateNot14'
    ])
  })
})

describe('toDataQualityView', () => {
  it('shows the five visible checks in the backend order', () => {
    const v = toDataQualityView(report())
    expect(v.checks.map((c) => c.code)).toEqual([
      'restaurantMissing',
      'paidWithoutPaidAt',
      'duplicateInvoiceRows',
      'pendingTooLong',
      'addonPurchaseStuck'
    ])
    expect(v.total).toBe(5)
    expect(v.allClear).toBe(true)
    expect(v.withIssues).toBe(0)
  })

  it('never counts the hidden checks (cards, amount, all clear)', () => {
    const v = toDataQualityView(
      report({ taxMismatch: 4, taxRateNot14: 3, nonEgpOrEmptyCurrency: 2 })
    )
    expect(v.withIssues).toBe(0)
    expect(v.critical).toBe(0)
    expect(v.warnings).toBe(0)
    expect(v.amountAtStake).toBe(0)
    expect(v.allClear).toBe(true)
    expect(v.headings.flatMap((h) => h.checks.map((c) => c.code))).not.toEqual(
      expect.arrayContaining(['taxMismatch'])
    )
  })

  it('counts critical, warnings and the amount of the visible checks only', () => {
    const v = toDataQualityView(
      report({
        restaurantMissing: 2, // critical
        duplicateInvoiceRows: 1, // critical
        pendingTooLong: 3, // warning
        addonPurchaseStuck: 0,
        taxMismatch: 9
      })
    )
    expect(v.withIssues).toBe(3)
    expect(v.total).toBe(5)
    expect(v.critical).toBe(2)
    expect(v.warnings).toBe(1)
    expect(v.amountAtStake).toBe(60)
    expect(v.allClear).toBe(false)
  })

  it('counts info in neither Critical nor Warnings', () => {
    const r = report({ pendingTooLong: 1 })
    r.checks = r.checks.map((c) =>
      c.code === 'pendingTooLong' ? { ...c, severity: 'info' as const } : c
    )
    const v = toDataQualityView(r)
    expect(v.withIssues).toBe(1)
    expect(v.critical).toBe(0)
    expect(v.warnings).toBe(0)
  })

  it('ignores a code it does not know without crashing', () => {
    const r = report({ restaurantMissing: 1 })
    r.checks.push({
      ...check('pendingTooLong', 5),
      code: 'futureCheck' as never
    })
    const v = toDataQualityView(r)
    expect(v.total).toBe(5)
    expect(v.withIssues).toBe(1)
    expect(
      isVisibleCheck({ ...check('pendingTooLong', 1), code: 'x' as never })
    ).toBe(false)
  })

  it('ignores a check with an unknown entity or severity', () => {
    const odd = (over: Partial<DataQualityCheck>): DataQualityCheck => ({
      ...check('pendingTooLong', 1),
      ...over
    })
    expect(isVisibleCheck(odd({ entity: 'invoice' as never }))).toBe(false)
    expect(isVisibleCheck(odd({ severity: 'fatal' as never }))).toBe(false)
    expect(isVisibleCheck(odd({}))).toBe(true)
  })

  it('groups into two headings, operations holding sessions and add-ons in one table', () => {
    const v = toDataQualityView(report())
    expect(
      v.headings.map((h) => [h.heading, h.checks.map((c) => c.code)])
    ).toEqual([
      [
        'financial',
        ['restaurantMissing', 'paidWithoutPaidAt', 'duplicateInvoiceRows']
      ],
      ['operations', ['pendingTooLong', 'addonPurchaseStuck']]
    ])
    expect(v.headings[1].checks.map((c) => c.entity)).toEqual([
      'session',
      'addonPurchase'
    ])
  })

  it('sums the amount without float drift', () => {
    const v = toDataQualityView({
      ...report(),
      checks: [
        check('restaurantMissing', 1, 0.1),
        check('paidWithoutPaidAt', 1, 0.2)
      ]
    })
    expect(v.amountAtStake).toBe(0.3)
  })
})

describe('data quality item helpers', () => {
  it('shortens an id to 8 characters', () => {
    expect(shortId('abcdef12-0000-4000-8000-000000000001')).toBe('abcdef12')
    expect(shortId('p1')).toBe('p1')
  })

  it('maps known statuses to keys and leaves unknown ones as text', () => {
    expect(itemStatusKey('Paid')).toBe('paid')
    expect(itemStatusKey('Created')).toBe('created')
    expect(itemStatusKey('Weird')).toBeNull()
  })

  it('has entity-specific columns', () => {
    expect(ITEM_COLUMNS.payment).toEqual([
      'restaurant',
      'amount',
      'subtotal',
      'tax',
      'currency',
      'invoiceId',
      'status',
      'paidAt',
      'createdAt'
    ])
    expect(ITEM_COLUMNS.session).toEqual([
      'restaurant',
      'pendingSince',
      'status',
      'paymentMethod',
      'linkedAmount'
    ])
    expect(ITEM_COLUMNS.addonPurchase).toEqual([
      'restaurant',
      'kind',
      'count',
      'plan',
      'expiresAt',
      'status',
      'linkedAmount'
    ])
  })

  it('gives every severity an icon, so colour is never alone', () => {
    for (const s of ['critical', 'warning', 'info'] as const) {
      expect(SEVERITY_STYLES[s].icon).toMatch(/^pi pi-/)
    }
  })
})

describe('itemRailKey', () => {
  it('maps known rails (any case) and leaves unknown ones null', () => {
    expect(itemRailKey('Card')).toBe('card')
    expect(itemRailKey('FAWRY')).toBe('fawry')
    expect(itemRailKey('Vodafone')).toBeNull()
  })
})
