import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockStore } from '@core/mocks/mock-store'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { addDays, diffDays, todayInCairo } from '@core/time/cairo-time'
import { DataQualityCode, RevenueQuery } from '../revenue-api.types'
import {
  DATA_QUALITY_CLEAN_FLAG,
  isTaxRateNot14,
  FAILURE_DEMO_DAYS_BEFORE,
  FAILURE_REASONS,
  KNOWN_DAY_DAYS_BEFORE,
  ROUNDING_DEMO_DAYS_BEFORE,
  revenueSeed,
  splitVat
} from './revenue-mock.data'
import { RevenueMockService, weekStart } from './revenue-mock.service'

const c = (n: number): number => Math.round(n * 100)

describe('RevenueMockService', () => {
  installMockStateReset()
  let svc: RevenueMockService
  let today: string

  const summary = (q: RevenueQuery) => firstValueFrom(svc.getSummary(q))
  const series = (q: RevenueQuery) => firstValueFrom(svc.getSeries(q))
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
    svc = TestBed.inject(RevenueMockService)
    today = todayInCairo()
  })

  it('computes VAT per payment: 1,140.00 gives 1,000.00 excl. and 140.00 VAT', async () => {
    expect(splitVat(1140)).toEqual({ subtotal: 1000, taxAmount: 140 })
    const d = day(KNOWN_DAY_DAYS_BEFORE)
    expect(await summary({ from: d, to: d })).toMatchObject({
      currency: 'EGP',
      totalInclVat: 1140,
      totalExclVat: 1000,
      vatAmount: 140,
      payingRestaurants: 1
    })
  })

  it('rounds per payment on the rounding-demo day (scenario 4a)', async () => {
    expect(splitVat(10)).toEqual({ subtotal: 8.77, taxAmount: 1.23 })
    const d = day(ROUNDING_DEMO_DAYS_BEFORE)
    const rows = revenueSeed().payments.filter((p) => p.date === d)
    expect(rows).toHaveLength(3)
    rows.forEach((p) => {
      expect(p.amount).toBe(10)
      expect(p.subtotal).toBe(8.77)
      expect(p.taxAmount).toBe(1.23)
    })
    const s = await summary({ from: d, to: d })
    expect(s.totalInclVat).toBe(30)
    expect(s.totalExclVat).toBe(26.31)
    expect(s.vatAmount).toBe(3.69)
    expect(s.totalExclVat).not.toBe(Math.round((30 / 1.14) * 100) / 100)
    const r = await series({ from: d, to: d })
    expect(r.points).toHaveLength(1)
    expect(r.points[0]).toMatchObject({ inclVat: 30, exclVat: 26.31 })
  })

  it('keeps inclVat = exclVat + vatAmount for every checked period', async () => {
    for (const [a, b] of [
      [29, 0],
      [89, 0],
      [364, 0],
      [200, 150]
    ]) {
      const s = await summary({ from: day(a), to: day(b) })
      expect(c(s.totalInclVat)).toBe(c(s.totalExclVat) + c(s.vatAmount))
    }
  })

  it('series points sum to the summary, split by type sums to exclVat', async () => {
    for (const back of [6, 29, 100, 364]) {
      const q = { from: day(back), to: day(1) }
      const s = await summary(q)
      const r = await series(q)
      expect(r.points.reduce((a, p) => a + c(p.inclVat), 0)).toBe(
        c(s.totalInclVat)
      )
      expect(r.points.reduce((a, p) => a + c(p.exclVat), 0)).toBe(
        c(s.totalExclVat)
      )
      for (const p of r.points) {
        const t = p.byPaymentType
        expect(
          c(t.newSubscription) + c(t.renewal) + c(t.planChange) + c(t.addOn)
        ).toBe(c(p.exclVat))
      }
      for (const key of [
        'newSubscription',
        'renewal',
        'planChange',
        'addOn'
      ] as const) {
        expect(c(r.paymentTypeTotals[key])).toBe(
          r.points.reduce((a, p) => a + c(p.byPaymentType[key]), 0)
        )
      }
    }
  })

  it('seeds 12 months over the four payment types, many restaurants', () => {
    const seed = revenueSeed()
    expect(new Set(seed.payments.map((p) => p.paymentType)).size).toBe(4)
    expect(
      new Set(seed.payments.map((p) => p.restaurantId)).size
    ).toBeGreaterThan(20)
    const dates = seed.payments.map((p) => p.date)
    expect(diffDays(dates[dates.length - 1], dates[0])).toBeGreaterThan(300)
    expect(seed.payments.some((p) => p.amount === 0)).toBe(true)
  })

  it('counts every failed attempt and never adds it to revenue', async () => {
    const seed = revenueSeed()
    const invoices = new Map<string, number>()
    seed.failedAttempts.forEach((a) =>
      invoices.set(a.invoiceId, (invoices.get(a.invoiceId) ?? 0) + 1)
    )
    expect([...invoices.values()].some((n) => n > 1)).toBe(true)
    const q = { from: day(365), to: day(1) }
    const s = await summary(q)
    expect(s.failedPaymentAttempts).toBe(seed.failedAttempts.length)
    expect(c(s.totalInclVat)).toBe(
      seed.payments.reduce((a, p) => a + c(p.amount), 0)
    )
  })

  it('does not count zero-amount rows as paying restaurants', async () => {
    const seed = revenueSeed()
    const q = { from: day(365), to: day(1) }
    const expected = new Set(
      seed.payments.filter((p) => p.amount > 0).map((p) => p.restaurantId)
    ).size
    expect((await summary(q)).payingRestaurants).toBe(expected)
    const zero = seed.payments.find((p) => p.amount === 0)
    if (!zero) throw new Error('no zero-amount seed row')
    const only = await summary({ from: zero.date, to: zero.date })
    const others = new Set(
      seed.payments
        .filter((p) => p.date === zero.date && p.amount > 0)
        .map((p) => p.restaurantId)
    )
    expect(only.payingRestaurants).toBe(others.size)
  })

  it('Today has no payments: zeros and an empty series', async () => {
    const s = await summary({ from: today, to: today })
    expect(s).toMatchObject({
      totalInclVat: 0,
      totalExclVat: 0,
      vatAmount: 0,
      payingRestaurants: 0,
      failedPaymentAttempts: 0
    })
    const r = await series({ from: today, to: today })
    expect(r.granularity).toBe('day')
    expect(r.points).toHaveLength(1)
    expect(r.points[0]).toMatchObject({ inclVat: 0, exclVat: 0 })
  })

  it('chooses granularity by day count: 31 day, 32 to 120 week, 121 month', async () => {
    expect((await series({ from: day(30), to: today })).granularity).toBe('day')
    expect((await series({ from: day(31), to: today })).granularity).toBe(
      'week'
    )
    expect((await series({ from: day(119), to: today })).granularity).toBe(
      'week'
    )
    expect((await series({ from: day(120), to: today })).granularity).toBe(
      'month'
    )
  })

  it('day series has one zero-filled ascending point per day', async () => {
    const r = await series({ from: day(29), to: today })
    expect(r.points).toHaveLength(30)
    expect(r.points[0].date).toBe(day(29))
    expect(r.points[29].date).toBe(today)
    expect(r.points.map((p) => p.date)).toEqual(
      [...r.points.map((p) => p.date)].sort()
    )
  })

  it('week buckets start on Saturday with clamped first bucket', async () => {
    expect(weekStart('2026-11-28')).toBe('2026-11-28') // a Saturday
    expect(weekStart('2026-11-27')).toBe('2026-11-21') // Friday
    expect(weekStart('2026-11-29')).toBe('2026-11-28') // Sunday
    const q = { from: day(99), to: day(1) }
    const r = await series(q)
    expect(r.granularity).toBe('week')
    expect(r.points[0].date).toBe(q.from)
    r.points.slice(1).forEach((p) => {
      expect(new Date(p.date + 'T00:00:00Z').getUTCDay()).toBe(6)
    })
    expect(r.points[r.points.length - 1].date <= q.to).toBe(true)
  })

  it('month buckets follow the first of the month, first clamped to from', async () => {
    const q = { from: day(200), to: day(1) }
    const r = await series(q)
    expect(r.granularity).toBe('month')
    expect(r.points[0].date).toBe(q.from)
    r.points.slice(1).forEach((p) => expect(p.date.endsWith('-01')).toBe(true))
  })

  it('validates the range with the contract codes', async () => {
    expect((await errorOf(summary({ from: today, to: day(1) }))).code).toBe(
      'SuperAdmin.Range.Invalid'
    )
    expect((await errorOf(series({ from: 'nope', to: today }))).code).toBe(
      'SuperAdmin.Range.Invalid'
    )
    const tooLong = await errorOf(summary({ from: day(366), to: today }))
    expect(tooLong.code).toBe('SuperAdmin.Range.TooLong')
    expect(tooLong.status).toBe(400)
    await expect(summary({ from: day(365), to: today })).resolves.toBeDefined()
    expect(
      (await errorOf(summary({ from: today, to: addDays(today, 1) }))).code
    ).toBe('SuperAdmin.Range.FutureDate')
  })

  it('sa.mock.dashboardFail returns 500 on both calls', async () => {
    mockStore<boolean>('dashboardFail').set(true)
    const q = { from: day(6), to: today }
    expect((await errorOf(summary(q))).status).toBe(500)
    expect((await errorOf(series(q))).status).toBe(500)
  })

  it('sa.mock.unauthenticated and forbidden apply', async () => {
    const q = { from: day(6), to: today }
    mockStore<boolean>('unauthenticated').set(true)
    expect((await errorOf(summary(q))).status).toBe(401)
    mockStore<boolean>('unauthenticated').remove()
    mockStore<boolean>('forbidden').set(true)
    expect((await errorOf(series(q))).status).toBe(403)
  })

  describe('failed attempts breakdown', () => {
    it('totals, reasons and rails all add up to the failed figure', async () => {
      const s = await summary({ from: day(365), to: day(1) })
      const f = s.failedAttempts!
      expect(f.total).toBe(s.failedPaymentAttempts)
      expect(f.byReason.reduce((a, r) => a + r.count, 0)).toBe(f.total)
      expect(f.byRail.reduce((a, r) => a + r.count, 0)).toBe(f.total)
      f.byReason.forEach((r) => {
        expect([...FAILURE_REASONS, '']).toContain(r.reason)
        expect(r.share).toBeCloseTo(r.count / f.total, 3)
      })
      expect(f.byReason.map((r) => r.count)).toEqual(
        [...f.byReason.map((r) => r.count)].sort((a, b) => b - a)
      )
    })

    it('returns an empty reason as the empty-string group and orders ties by key', async () => {
      const f = (await summary({ from: day(365), to: day(1) })).failedAttempts!
      expect(f.byReason.find((r) => r.reason === '')?.count).toBe(1)
      expect(f.byReason.every((r) => typeof r.reason === 'string')).toBe(true)
      const tied = (
        list: { count: number }[],
        key: (i: never) => string
      ): boolean =>
        list.every((r, i) => {
          const p = list[i - 1]
          if (!p || p.count !== r.count) return p ? p.count > r.count : true
          return key(p as never) <= key(r as never)
        })
      expect(tied(f.byReason, (r: { reason: string }) => r.reason)).toBe(true)
      expect(tied(f.byRail, (r: { rail: string | null }) => r.rail ?? '')).toBe(
        true
      )
      expect(
        tied(f.topRestaurants, (r: { restaurantId: string }) => r.restaurantId)
      ).toBe(true)
    })

    it('covers all three rails plus an unknown (null) rail', async () => {
      const f = (await summary({ from: day(365), to: day(1) })).failedAttempts!
      expect(f.byRail.map((r) => r.rail)).toEqual(
        expect.arrayContaining(['Card', 'Fawry', 'MobileWallets', null])
      )
    })

    it('counts retried sessions (parent retry count >= 2) and a nameless restaurant', async () => {
      const d = day(FAILURE_DEMO_DAYS_BEFORE)
      const f = (await summary({ from: d, to: d })).failedAttempts!
      const seed = revenueSeed()
      const retryOf = new Map(
        seed.parentPayments.map((p) => [p.id, p.retryCount])
      )
      const expected = seed.failedAttempts.filter(
        (a) => a.date === d && (retryOf.get(a.parentPaymentId) ?? 0) >= 2
      ).length
      expect(f.retried).toBe(expected)
      // The restaurant-7 demo parent failed 4 times: its 4 sessions all count.
      expect(f.retried).toBeGreaterThanOrEqual(4)
      expect(f.retried).toBeLessThanOrEqual(f.total)
      expect(f.topRestaurants[0].count).toBeGreaterThanOrEqual(4)
      expect(f.topRestaurants[0].name).toBeNull()
      expect(f.topRestaurants.length).toBeLessThanOrEqual(5)
    })

    it('has an empty breakdown for Today', async () => {
      const f = (await summary({ from: today, to: today })).failedAttempts!
      expect(f).toEqual({
        total: 0,
        byReason: [],
        byRail: [],
        retried: 0,
        topRestaurants: []
      })
    })
  })

  describe('data quality', () => {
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
      const flagged = seedRows.qualityIssues.filter((i) =>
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
        const issues = revenueSeed().qualityIssues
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
          (await errorOf(items('taxMismatch', { from: today, to: day(1) })))
            .code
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
})
