import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockStore } from '@core/mocks/mock-store'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { revenueSeed } from '../../revenue/mock/revenue-mock.data'
import type { RevenueQuery } from '../../revenue/revenue-api.types'
import { DATA_QUALITY_CODES, DataQualityCode } from '../data-quality-api.types'
import {
  DATA_QUALITY_CLEAN_FLAG,
  dataQualitySeed,
  isAddonPurchaseStuck,
  isPendingTooLong,
  isTaxRateNot14
} from './data-quality-mock.data'
import { DataQualityMockService } from './data-quality-mock.service'

const c = (n: number): number => Math.round(n * 100)

describe('DataQualityMockService', () => {
  installMockStateReset()
  let svc: DataQualityMockService
  let today: string

  const quality = (q: RevenueQuery) => firstValueFrom(svc.getDataQuality(q))
  const day = (back: number) => addDays(today, -back)
  const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
    try {
      await p
    } catch (e) {
      return e as ApiError
    }
    throw new Error('expected a failure')
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(DataQualityMockService)
    today = todayInCairo()
  })

  it('answers all eight checks in the contract order with their metadata', async () => {
    const r = await quality({ from: day(29), to: today })
    expect(r.currency).toBe('EGP')
    expect(Number.isNaN(Date.parse(r.generatedAt))).toBe(false)
    expect(
      r.checks.map((c) => [c.code, c.severity, c.group, c.scope, c.entity])
    ).toEqual([
      ['taxMismatch', 'critical', 'tax', 'period', 'payment'],
      ['taxRateNot14', 'warning', 'tax', 'period', 'payment'],
      ['restaurantMissing', 'critical', 'integrity', 'allTime', 'payment'],
      ['paidWithoutPaidAt', 'critical', 'timing', 'allTime', 'payment'],
      ['nonEgpOrEmptyCurrency', 'warning', 'currency', 'period', 'payment'],
      ['duplicateInvoiceRows', 'critical', 'integrity', 'allTime', 'payment'],
      ['pendingTooLong', 'warning', 'operations', 'allTime', 'session'],
      [
        'addonPurchaseStuck',
        'critical',
        'operations',
        'allTime',
        'addonPurchase'
      ]
    ])
    for (const c of r.checks) {
      expect(typeof c.amountAffected).toBe('number')
    }
  })

  it('generatedAt is now', async () => {
    const before = Date.now()
    const r = await quality({ from: day(29), to: today })
    expect(Date.parse(r.generatedAt)).toBeGreaterThanOrEqual(before - 1000)
    expect(Date.parse(r.generatedAt)).toBeLessThanOrEqual(Date.now() + 1000)
  })

  it('seeds every visible state: 2 missing, 2 duplicates, 0 paid-without-date, 2 sessions, 2 purchases', async () => {
    const r = await quality({ from: day(29), to: today })
    const counts = Object.fromEntries(r.checks.map((c) => [c.code, c.count]))
    expect(counts).toEqual({
      taxMismatch: 0, // 100 days ago: outside the last 30 days
      taxRateNot14: 2,
      restaurantMissing: 2,
      paidWithoutPaidAt: 0,
      nonEgpOrEmptyCurrency: 1,
      duplicateInvoiceRows: 2,
      pendingTooLong: 2,
      addonPurchaseStuck: 2
    })
    const wide = await quality({ from: day(364), to: day(1) })
    expect(wide.checks.find((k) => k.code === 'taxMismatch')?.count).toBe(1)
  })

  it('applies the definitions: sessions over 2 hours, purchases 30 minutes past expiry or Failed', () => {
    const { sessions, purchases } = dataQualitySeed()
    expect(sessions.filter(isPendingTooLong).map((s) => s.sessionId)).toEqual([
      'sess-0001',
      'sess-0002'
    ])
    // a recent Pending session and a Paid one are never flagged
    expect(sessions.some((s) => !isPendingTooLong(s))).toBe(true)
    const base = purchases[0]
    expect(isAddonPurchaseStuck({ ...base, expiredMinutesAgo: 29 })).toBe(false)
    expect(isAddonPurchaseStuck({ ...base, expiredMinutesAgo: 30 })).toBe(true)
    expect(isAddonPurchaseStuck({ ...base, expiredMinutesAgo: -60 })).toBe(
      false
    )
    expect(
      isAddonPurchaseStuck({
        ...base,
        status: 'Failed',
        expiredMinutesAgo: -60
      })
    ).toBe(true)
    expect(
      isAddonPurchaseStuck({
        ...base,
        status: 'Completed',
        expiredMinutesAgo: 999
      })
    ).toBe(false)
    expect(isPendingTooLong({ ...sessions[0], pendingMinutesAgo: 120 })).toBe(
      false
    )
    expect(isPendingTooLong({ ...sessions[0], pendingMinutesAgo: 121 })).toBe(
      true
    )
    expect(isPendingTooLong({ ...sessions[0], status: 'Paid' })).toBe(false)
  })

  it('period checks follow the range, all-time checks do not', async () => {
    const wide = await quality({ from: day(364), to: day(1) })
    const narrow = await quality({ from: day(1), to: day(1) })
    const get = (r: typeof wide, code: string) =>
      r.checks.find((c) => c.code === code)
    expect(get(wide, 'taxRateNot14')?.count).toBe(2)
    expect(get(wide, 'taxRateNot14')?.amountAffected).toBe(171)
    expect(get(narrow, 'taxRateNot14')?.count).toBe(0)
    expect(get(narrow, 'restaurantMissing')?.count).toBe(
      get(wide, 'restaurantMissing')?.count
    )
    expect(get(narrow, 'restaurantMissing')?.count).toBeGreaterThan(0)
  })

  it('is all clear with the clean flag (all eight checks, amount 0)', async () => {
    mockStore<boolean>(DATA_QUALITY_CLEAN_FLAG).set(true)
    const r = await quality({ from: day(364), to: day(1) })
    expect(r.checks).toHaveLength(8)
    expect(r.checks.every((c) => c.count === 0 && c.amountAffected === 0)).toBe(
      true
    )
    for (const code of ['pendingTooLong', 'addonPurchaseStuck'] as const) {
      const page = await firstValueFrom(
        svc.getDataQualityItems(code, {
          from: day(1),
          to: day(1),
          pageNumber: 1,
          pageSize: 10
        })
      )
      expect(page.totalCount).toBe(0)
    }
  })

  it('computes taxRateNot14 from the stored rate (tolerance 0.0001)', async () => {
    const seedRows = revenueSeed()
    expect(seedRows.payments.every((p) => p.taxRate === 0.14)).toBe(true)
    expect(isTaxRateNot14(0.14)).toBe(false)
    expect(isTaxRateNot14(0.14004)).toBe(false)
    expect(isTaxRateNot14(0.1402)).toBe(true)
    expect(isTaxRateNot14(0.1)).toBe(true)
    const flagged = dataQualitySeed().qualityIssues.filter((i) =>
      isTaxRateNot14(i.taxRate)
    )
    expect(flagged).toHaveLength(2)
    const check = (await quality({ from: day(365), to: day(1) })).checks.find(
      (k) => k.code === 'taxRateNot14'
    )
    expect(check).toMatchObject({ count: 2, amountAffected: 171 })
  })

  describe('affected payments (endpoint #40)', () => {
    const items = (
      code: DataQualityCode,
      q: RevenueQuery,
      pageNumber = 1,
      pageSize = 10
    ) =>
      firstValueFrom(
        svc.getDataQualityItems(code, { ...q, pageNumber, pageSize })
      )
    const codes: readonly DataQualityCode[] = DATA_QUALITY_CODES

    it('has exactly as many rows as each check counts, with the same amount', async () => {
      for (const q of [
        { from: day(364), to: day(1) },
        { from: day(29), to: today },
        { from: day(1), to: day(1) }
      ]) {
        const report = await quality(q)
        for (const code of codes) {
          const check = report.checks.find((c) => c.code === code)
          const page = await items(code, q, 1, 50)
          expect(page.totalCount).toBe(check?.count)
          expect(page.items).toHaveLength(check?.count ?? -1)
          const sum = page.items.reduce((a, i) => a + c(i.amount), 0)
          expect(sum).toBe(c(check?.amountAffected ?? 0))
        }
      }
    })

    const COMMON_KEYS = [
      'amount',
      'count',
      'createdAt',
      'currency',
      'entity',
      'expiresAt',
      'invoiceId',
      'kind',
      'paidAt',
      'paymentId',
      'pendingSince',
      'planName',
      'purchaseId',
      'rail',
      'restaurantId',
      'restaurantName',
      'sessionId',
      'status',
      'subtotal',
      'tax'
    ]

    it('returns the one common DTO: restaurant name or null, no extra fields', async () => {
      const q = { from: day(1), to: day(1) }
      const page = await items('restaurantMissing', q)
      expect(page.items).toHaveLength(2)
      for (const i of page.items) {
        expect(i.entity).toBe('payment')
        expect(i.restaurantName).toBeNull()
        expect(Object.keys(i).sort()).toEqual(COMMON_KEYS)
      }
      for (const code of ['pendingTooLong', 'addonPurchaseStuck'] as const) {
        for (const i of (await items(code, q)).items) {
          expect(Object.keys(i).sort()).toEqual(COMMON_KEYS)
        }
      }
    })

    it('pendingTooLong lists sessions, oldest pending first, with the linked payment', async () => {
      const page = await items('pendingTooLong', { from: day(1), to: day(1) })
      expect(page.items.map((i) => i.sessionId)).toEqual([
        'sess-0001',
        'sess-0002'
      ])
      const [first, second] = page.items
      expect(first.entity).toBe('session')
      expect(first.pendingSince! < second.pendingSince!).toBe(true)
      expect(first.rail).toBe('Card')
      expect(first.paymentId).not.toBeNull()
      expect(first.amount).toBe(114)
      // no linked payment: nullable paymentId, amounts 0, unknown rail
      expect(second.rail).toBeNull()
      expect(second.paymentId).toBeNull()
      expect([second.amount, second.subtotal, second.tax]).toEqual([0, 0, 0])
      expect(Date.now() - Date.parse(second.pendingSince!)).toBeGreaterThan(
        2 * 3_600_000
      )
    })

    it('addonPurchaseStuck lists a Pending past expiry and a Failed one, expiresAt ascending', async () => {
      const page = await items('addonPurchaseStuck', {
        from: day(1),
        to: day(1)
      })
      expect(page.items.map((i) => [i.purchaseId, i.status])).toEqual([
        ['purch-0001', 'Pending'],
        ['purch-0002', 'Failed']
      ])
      const [a, b] = page.items
      expect(a.expiresAt! < b.expiresAt!).toBe(true)
      expect([a.entity, a.kind, a.count, a.planName]).toEqual([
        'addonPurchase',
        'Branch',
        2,
        'Pro'
      ])
      expect(a.amount).toBe(228)
    })

    it('pages the rows and echoes the paging', async () => {
      const q = { from: day(364), to: day(1) }
      const p1 = await items('restaurantMissing', q, 1, 10)
      expect(p1).toMatchObject({ pageNumber: 1, pageSize: 10, totalCount: 2 })
      const p2 = await items('restaurantMissing', q, 2, 10)
      expect(p2.items).toEqual([])
      expect(p2.totalCount).toBe(2)
    })

    it('period checks follow the range, all-time checks ignore it', async () => {
      const narrow = { from: day(1), to: day(1) }
      expect((await items('taxRateNot14', narrow)).totalCount).toBe(0)
      expect((await items('restaurantMissing', narrow)).totalCount).toBe(2)
    })

    it('is empty with the clean flag', async () => {
      mockStore<boolean>(DATA_QUALITY_CLEAN_FLAG).set(true)
      const page = await items('restaurantMissing', {
        from: day(364),
        to: day(1)
      })
      expect(page).toMatchObject({ items: [], totalCount: 0 })
    })

    it('duplicateInvoiceRows lists the surplus rows only, so totalCount equals the check count', async () => {
      const issues = dataQualitySeed().qualityIssues
      const before = issues.length
      const dup = (date: string, invoiceId: string, amount: number) => ({
        code: 'duplicateInvoiceRows' as const,
        date,
        amount,
        taxRate: 0.14,
        invoiceId
      })
      // Group A: 3 rows (2 surplus). Group B: 2 rows (1 surplus).
      issues.push(
        dup(day(30), 'inv-a', 100),
        dup(day(20), 'inv-a', 100),
        dup(day(10), 'inv-a', 100),
        dup(day(25), 'inv-b', 50),
        dup(day(15), 'inv-b', 50)
      )
      try {
        for (const q of [
          { from: day(364), to: day(1) },
          { from: day(1), to: day(1) }
        ]) {
          const check = (await quality(q)).checks.find(
            (k) => k.code === 'duplicateInvoiceRows'
          )
          const page = await items('duplicateInvoiceRows', q, 1, 50)
          // 2 surplus rows of the seeded invoice + 3 of groups A and B
          expect(check?.count).toBe(5)
          expect(page.totalCount).toBe(check?.count)
          expect(page.items).toHaveLength(5)
          expect(c(check?.amountAffected ?? 0)).toBe(c(250 + 228))
          expect(page.items.reduce((a, i) => a + c(i.amount), 0)).toBe(
            c(check?.amountAffected ?? 0)
          )
          // The oldest row of each group is not listed.
          const created = page.items.map((i) => i.createdAt!.slice(0, 10))
          expect(created).not.toContain(day(30))
          expect(created).not.toContain(day(25))
          expect(created).not.toContain(day(40))
        }
      } finally {
        issues.splice(before)
      }
    })

    it('rejects an unknown code with InvalidCheckCode (400)', async () => {
      const e = await errorOf(
        items('bogus' as DataQualityCode, { from: day(6), to: today })
      )
      expect(e.code).toBe('SuperAdmin.Revenue.InvalidCheckCode')
      expect(e.status).toBe(400)
    })

    it('paging needs an integer pageNumber >= 1 and an integer pageSize of 1 to 50', async () => {
      const q = { from: day(6), to: today }
      for (const [n, s] of [
        [0, 10],
        [-1, 10],
        [1.5, 10],
        [1, 51],
        [1, 100],
        [1, 0],
        [1, -5],
        [1, 2.5]
      ]) {
        expect((await errorOf(items('taxMismatch', q, n, s))).code).toBe(
          'SuperAdmin.Paging.Invalid'
        )
      }
      for (const s of [1, 5, 10, 20, 50]) {
        expect((await items('taxMismatch', q, 1, s)).pageSize).toBe(s)
      }
    })

    it('validates the range and the paging, honours the failure flags', async () => {
      expect(
        (await errorOf(items('taxMismatch', { from: today, to: day(1) }))).code
      ).toBe('SuperAdmin.Range.Invalid')
      expect(
        (
          await errorOf(
            items('taxMismatch', { from: day(6), to: today }, 0, 10)
          )
        ).code
      ).toBe('SuperAdmin.Paging.Invalid')
      expect(
        (
          await errorOf(
            items('taxMismatch', { from: day(6), to: today }, 1, 51)
          )
        ).code
      ).toBe('SuperAdmin.Paging.Invalid')
      mockStore<boolean>('dashboardFail').set(true)
      expect(
        (await errorOf(items('taxMismatch', { from: day(6), to: today })))
          .status
      ).toBe(500)
      mockStore<boolean>('dashboardFail').remove()
      mockStore<boolean>('forbidden').set(true)
      expect(
        (await errorOf(items('taxMismatch', { from: day(6), to: today })))
          .status
      ).toBe(403)
    })
  })

  it('never has the impossible checks', async () => {
    const r = await quality({ from: day(29), to: today })
    expect(JSON.stringify(r)).not.toMatch(/product|withoutInvoice/i)
  })

  it('validates the range, honours the failure flag and 403', async () => {
    expect((await errorOf(quality({ from: today, to: day(1) }))).code).toBe(
      'SuperAdmin.Range.Invalid'
    )
    mockStore<boolean>('dashboardFail').set(true)
    expect((await errorOf(quality({ from: day(6), to: today }))).status).toBe(
      500
    )
    mockStore<boolean>('dashboardFail').remove()
    mockStore<boolean>('forbidden').set(true)
    expect((await errorOf(quality({ from: day(6), to: today }))).status).toBe(
      403
    )
  })
})
