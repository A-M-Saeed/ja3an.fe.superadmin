import type { DataQualityCheck } from './data-quality-api.types'
import { HIDDEN_CHECK_CODES } from './data-quality.hidden-checks'
import {
  GENERIC_ITEM_COLUMNS,
  ITEM_COLUMNS,
  SEVERITY_STYLES,
  addonKindKey,
  cancelKindKey,
  changeKindKey,
  hasLinkedAmount,
  isKnownEntity,
  isVisibleCheck,
  itemColumns,
  itemRailKey,
  itemStatusKey,
  shortId,
  toDataQualityView
} from './data-quality.mappers'
import { check, report } from './testing/data-quality-fixtures'

describe('hasLinkedAmount', () => {
  it('is false for a zero, null or missing amount, true otherwise', () => {
    expect(hasLinkedAmount({ amount: 0 })).toBe(false)
    expect(hasLinkedAmount({ amount: null })).toBe(false)
    expect(hasLinkedAmount({ amount: undefined })).toBe(false)
    expect(hasLinkedAmount({ amount: 114 })).toBe(true)
  })
})

describe('addonKindKey', () => {
  it('maps Branches, Mobile and Upgrade; unknown kinds fall back to raw text', () => {
    expect(addonKindKey('Branches')).toBe('branches')
    expect(addonKindKey('Mobile')).toBe('mobile')
    expect(addonKindKey('Upgrade')).toBe('upgrade')
    expect(addonKindKey('Something')).toBeNull()
  })
})

describe('HIDDEN_CHECK_CODES', () => {
  it('lists the three removed checks', () => {
    expect([...HIDDEN_CHECK_CODES].sort()).toEqual([
      'nonEgpOrEmptyCurrency',
      'taxMismatch',
      'taxRateNot14'
    ])
  })
})

describe('toDataQualityView', () => {
  it('shows the nine visible checks in the backend order', () => {
    const v = toDataQualityView(report())
    expect(v.checks.map((c) => c.code)).toEqual([
      'restaurantMissing',
      'paidWithoutPaidAt',
      'duplicateInvoiceRows',
      'pendingTooLong',
      'addonPurchaseStuck',
      'paidSessionWithoutPayment',
      'webhookEventFailed',
      'scheduledChangeNotApplied',
      'cancellationStuck'
    ])
    expect(v.total).toBe(9)
    expect(v.allClear).toBe(true)
    expect(v.withIssues).toBe(0)
  })

  it('never counts the hidden checks (cards, all clear)', () => {
    const v = toDataQualityView(
      report({ taxMismatch: 4, taxRateNot14: 3, nonEgpOrEmptyCurrency: 2 })
    )
    expect(v.withIssues).toBe(0)
    expect(v.critical).toBe(0)
    expect(v.warnings).toBe(0)
    expect(v.allClear).toBe(true)
    expect(v.rows.map((r) => r.check.code)).not.toContain('taxMismatch')
  })

  it('counts critical, warnings of the visible checks only', () => {
    const v = toDataQualityView(
      report({
        restaurantMissing: 2, // critical
        duplicateInvoiceRows: 1, // critical
        pendingTooLong: 3, // warning
        addonPurchaseStuck: 0,
        cancellationStuck: 2, // warning
        taxMismatch: 9
      })
    )
    expect(v.withIssues).toBe(4)
    expect(v.total).toBe(9)
    expect(v.critical).toBe(2)
    expect(v.warnings).toBe(2)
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
    expect(v.total).toBe(9)
    expect(v.withIssues).toBe(1)
    expect(
      isVisibleCheck({ ...check('pendingTooLong', 1), code: 'x' as never })
    ).toBe(false)
  })

  it('keeps a check with an unknown entity (generic rows) but not an unknown severity', () => {
    const odd = (over: Partial<DataQualityCheck>): DataQualityCheck => ({
      ...check('pendingTooLong', 1),
      ...over
    })
    expect(isVisibleCheck(odd({ entity: 'invoice' }))).toBe(true)
    expect(isVisibleCheck(odd({ severity: 'fatal' as never }))).toBe(false)
    expect(isVisibleCheck(odd({}))).toBe(true)
  })

  it('makes one list: financial rows first, then operations, backend order inside each', () => {
    const v = toDataQualityView(report())
    expect(v.rows.map((r) => [r.group, r.check.code])).toEqual([
      ['financial', 'restaurantMissing'],
      ['financial', 'paidWithoutPaidAt'],
      ['financial', 'duplicateInvoiceRows'],
      ['financial', 'paidSessionWithoutPayment'],
      ['operations', 'pendingTooLong'],
      ['operations', 'addonPurchaseStuck'],
      ['operations', 'webhookEventFailed'],
      ['operations', 'scheduledChangeNotApplied'],
      ['operations', 'cancellationStuck']
    ])
    expect('headings' in v).toBe(false)
  })

  it('puts a check of an unknown entity into operations and does not crash', () => {
    const r = report()
    r.checks.push({
      ...check('webhookEventFailed', 2),
      entity: 'somethingNew',
      group: 'future'
    })
    const v = toDataQualityView(r)
    expect(v.total).toBe(10)
    expect(v.rows.at(-1)?.group).toBe('operations')
    expect(v.rows.at(-1)?.check.entity).toBe('somethingNew')
  })

  it('has no amount at stake: amounts are never summed across checks', () => {
    expect('amountAtStake' in toDataQualityView(report())).toBe(false)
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

  it('has columns for the three new entities, a variant for sessions without a payment and a generic fallback', () => {
    expect(ITEM_COLUMNS.webhookEvent).not.toContain('restaurant')
    // receivedAt equals createdAt on a webhook row: one time column only.
    expect(ITEM_COLUMNS.webhookEvent).toContain('receivedAt')
    expect(ITEM_COLUMNS.webhookEvent).not.toContain('createdAt')
    expect(ITEM_COLUMNS.scheduledChange).toContain('linkedAmount')
    expect(ITEM_COLUMNS.cancellation).toContain('hasError')
    expect(itemColumns('session', 'pendingTooLong')).toBe(ITEM_COLUMNS.session)
    expect(itemColumns('session', 'paidSessionWithoutPayment')).toContain(
      'paymentId'
    )
    expect(itemColumns('invoice', 'x')).toBe(GENERIC_ITEM_COLUMNS)
    expect(isKnownEntity('cancellation')).toBe(true)
    expect(isKnownEntity('invoice')).toBe(false)
  })

  it('maps kinds and the new statuses', () => {
    expect(changeKindKey('PlanChange')).toBe('planChange')
    expect(changeKindKey('Other')).toBeNull()
    expect(cancelKindKey('MobileAddon')).toBe('mobileAddon')
    expect(cancelKindKey('Other')).toBeNull()
    expect(itemStatusKey('Received')).toBe('received')
    expect(itemStatusKey('Succeeded')).toBe('succeeded')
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
