import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockStore } from '@core/mocks/mock-store'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { revenueSeed } from '../../revenue/mock/revenue-mock.data'
import type { RevenueQuery } from '../../revenue/revenue-api.types'
import { DataQualityCode } from '../data-quality-api.types'
import {
  DATA_QUALITY_CLEAN_FLAG,
  dataQualitySeed,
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

  it('answers the six checks in the contract order with their scopes', async () => {
    const r = await quality({ from: day(29), to: today })
    expect(r.currency).toBe('EGP')
    expect(r.checks.map((c) => [c.code, c.scope])).toEqual([
      ['taxMismatch', 'period'],
      ['taxRateNot14', 'period'],
      ['restaurantMissing', 'allTime'],
      ['paidWithoutPaidAt', 'allTime'],
      ['nonEgpOrEmptyCurrency', 'period'],
      ['duplicateInvoiceRows', 'allTime']
    ])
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

  it('is all clear with the clean flag', async () => {
    mockStore<boolean>(DATA_QUALITY_CLEAN_FLAG).set(true)
    const r = await quality({ from: day(364), to: day(1) })
    expect(r.checks.every((c) => c.count === 0)).toBe(true)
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
    const codes: DataQualityCode[] = [
      'taxMismatch',
      'taxRateNot14',
      'restaurantMissing',
      'paidWithoutPaidAt',
      'nonEgpOrEmptyCurrency',
      'duplicateInvoiceRows'
    ]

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

    it('returns plain rows: restaurant name or null, no extra fields', async () => {
      const page = await items('restaurantMissing', {
        from: day(1),
        to: day(1)
      })
      expect(page.items).toHaveLength(2)
      for (const i of page.items) {
        expect(i.restaurantName).toBeNull()
        expect(Object.keys(i).sort()).toEqual(
          [
            'amount',
            'createdAt',
            'currency',
            'invoiceId',
            'paidAt',
            'paymentId',
            'restaurantId',
            'restaurantName',
            'status',
            'subtotal',
            'tax'
          ].sort()
        )
      }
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
          expect(check?.count).toBe(3)
          expect(page.totalCount).toBe(check?.count)
          expect(page.items).toHaveLength(3)
          expect(c(check?.amountAffected ?? 0)).toBe(c(250))
          expect(page.items.reduce((a, i) => a + c(i.amount), 0)).toBe(
            c(check?.amountAffected ?? 0)
          )
          // The oldest row of each group is not listed.
          const created = page.items.map((i) => i.createdAt.slice(0, 10))
          expect(created).not.toContain(day(30))
          expect(created).not.toContain(day(25))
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
