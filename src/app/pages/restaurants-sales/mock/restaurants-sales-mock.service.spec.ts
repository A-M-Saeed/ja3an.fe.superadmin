import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockStore } from '@core/mocks/mock-store'
import { mockToday } from '@core/mocks/mock-range'
import {
  FAILING_GRILL_NAME,
  RESTAURANTS_SEED,
  SeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { addDays, diffDays } from '@core/time/cairo-time'
import { SalesLine, SalesRequest } from '../restaurants-sales-api.types'
import {
  KNOWN_SALES_RESTAURANT_NAME,
  NEGATIVE_NET_RESTAURANT_NAME,
  knownSalesDate,
  negativeNetDate,
  salesDay
} from './restaurants-sales-mock.data'
import {
  MAX_BRANCH_IDS,
  MAX_RESTAURANT_IDS,
  RestaurantsSalesMockService
} from './restaurants-sales-mock.service'

const c = (n: number): number => Math.round(n * 100)
const byName = (name: string): SeedRestaurant => {
  const r = RESTAURANTS_SEED.find((x) => x.nameEn === name)
  if (!r) throw new Error(name)
  return r
}
const ofCurrency = (cur: string): SeedRestaurant[] =>
  RESTAURANTS_SEED.filter((r) => r.currency === cur)

describe('RestaurantsSalesMockService', () => {
  installMockStateReset()
  let svc: RestaurantsSalesMockService
  let today: string

  const req = (over: Partial<SalesRequest> = {}): SalesRequest => ({
    from: addDays(today, -6),
    to: today,
    currency: 'EGP',
    restaurantIds: [],
    branchIds: [],
    ...over
  })
  const sales = (over: Partial<SalesRequest> = {}) =>
    firstValueFrom(svc.getSales(req(over)))
  const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
    try {
      await p
    } catch (e) {
      return e as ApiError
    }
    throw new Error('expected a failure')
  }
  const line = (lines: SalesLine[], r: SeedRestaurant): SalesLine => {
    const found = lines.find((l) => l.restaurantId === r.id)
    if (!found) throw new Error(`no line for ${r.nameEn}`)
    return found
  }

  /** Independent oracle: sums the rows themselves, in cents. */
  const oracle = (
    list: SeedRestaurant[],
    from: string,
    to: string,
    branches?: Set<string>
  ): { sales: number; net: number } => {
    let s = 0
    let n = 0
    const scoped = (b: string | null) => !branches || (!!b && branches.has(b))
    for (const r of list) {
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const day = salesDay(r, d)
        for (const o of day.orders) {
          if (o.kind === 'sale' && scoped(o.branchId)) {
            s += c(o.amount)
            n += c(o.amount)
          }
        }
        for (const x of [...day.refunds, ...day.expenses]) {
          if (scoped(x.branchId)) n -= c(x.amount)
        }
      }
    }
    return { sales: s / 100, net: n / 100 }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(RestaurantsSalesMockService)
    today = mockToday()
  })

  describe('known hand-checkable dataset (FR-028)', () => {
    const alSham = byName(KNOWN_SALES_RESTAURANT_NAME)
    const [branchA, branchB] = alSham.branches

    it('holds 3 normal orders of 100.00, a cancelled 500.00 and a test 900.00', () => {
      const day = salesDay(alSham, knownSalesDate(today))
      expect(day.orders.filter((o) => o.kind === 'sale')).toHaveLength(3)
      expect(
        day.orders
          .filter((o) => o.kind === 'sale')
          .every((o) => o.amount === 100)
      ).toBe(true)
      expect(day.orders.find((o) => o.kind === 'cancelled')?.amount).toBe(500)
      expect(day.orders.find((o) => o.kind === 'test')?.amount).toBe(900)
      expect(day.refunds.map((r) => r.amount)).toEqual([20])
      expect(day.expenses.map((e) => e.amount)).toEqual([30])
    })

    it('sales are 300.00 (cancelled and test excluded), net sales 250.00', async () => {
      const d = knownSalesDate(today)
      const res = await sales({ from: d, to: d, restaurantIds: [alSham.id] })
      expect(res.series).toHaveLength(1)
      expect(res.series[0]).toMatchObject({
        totalSales: 300,
        totalNetSales: 250
      })
      expect(res.totals).toEqual({
        sales: 300,
        netSales: 250,
        restaurantCount: 1
      })
    })

    it('puts each amount in its own hour (hourly chart)', async () => {
      const d = knownSalesDate(today)
      const res = await sales({ from: d, to: d, restaurantIds: [alSham.id] })
      const s = res.series[0]
      expect(res.granularity).toBe('hour')
      expect(res.labels[10]).toBe('10:00')
      expect(s.salesPoints[10]).toBe(100)
      expect(s.salesPoints[12]).toBe(100)
      expect(s.salesPoints[20]).toBe(100)
      // 13:00 cancelled 500.00 and 14:00 test 900.00 never count.
      expect(s.salesPoints[13]).toBe(0)
      expect(s.salesPoints[14]).toBe(0)
      expect(s.netSalesPoints[15]).toBe(-20)
      expect(s.netSalesPoints[16]).toBe(-30)
    })

    it('scopes sales and net sales to the picked branches', async () => {
      const d = knownSalesDate(today)
      const base = { from: d, to: d, restaurantIds: [alSham.id] }
      const a = await sales({ ...base, branchIds: [branchA.id] })
      expect(a.series[0]).toMatchObject({ totalSales: 200, totalNetSales: 180 })
      expect(a.totals).toEqual({
        sales: 200,
        netSales: 180,
        restaurantCount: 1
      })
      const b = await sales({ ...base, branchIds: [branchB.id] })
      expect(b.series[0]).toMatchObject({ totalSales: 100, totalNetSales: 70 })
      const both = await sales({
        ...base,
        branchIds: [branchA.id, branchB.id]
      })
      expect(both.totals.sales).toBe(300)
      expect(both.totals.netSales).toBe(250)
    })

    it('the same day over the daily granularity gives the same figures', async () => {
      const d = knownSalesDate(today)
      const res = await sales({
        from: addDays(d, -1),
        to: addDays(d, 1),
        restaurantIds: [alSham.id]
      })
      expect(res.granularity).toBe('day')
      expect(res.series[0].salesPoints[1]).toBe(300)
      expect(res.series[0].netSalesPoints[1]).toBe(250)
    })

    it('net sales may be negative (sale 50.00, expense 80.00)', async () => {
      const kebab = byName(NEGATIVE_NET_RESTAURANT_NAME)
      const d = negativeNetDate(today)
      const res = await sales({ from: d, to: d, restaurantIds: [kebab.id] })
      expect(res.series[0]).toMatchObject({
        totalSales: 50,
        totalNetSales: -30
      })
      expect(res.totals.netSales).toBe(-30)
    })

    it('the seed holds cancelled and test orders that would change the figures if counted', () => {
      let flagged = 0
      let flaggedRestaurants = 0
      for (const r of ofCurrency('EGP')) {
        let any = false
        for (let i = 0; i < 60; i++) {
          const day = salesDay(r, addDays(today, -i))
          const n = day.orders.filter((o) => o.kind !== 'sale').length
          flagged += n
          any ||= n > 0
        }
        if (any) flaggedRestaurants++
      }
      expect(flagged).toBeGreaterThan(50)
      expect(flaggedRestaurants).toBeGreaterThan(10)
    })

    it('a zero-sales restaurant with cancelled and test orders still shows 0 sales', async () => {
      const quiet = byName('Quiet Corner')
      let flagged = 0
      for (let i = 0; i < 90; i++) {
        flagged += salesDay(quiet, addDays(today, -i)).orders.length
      }
      expect(flagged).toBeGreaterThan(0)
      const res = await sales({
        from: addDays(today, -89),
        to: today,
        restaurantIds: [quiet.id]
      })
      expect(res.series[0]).toMatchObject({ totalSales: 0, totalNetSales: 0 })
    })
  })

  describe('currency (no conversion)', () => {
    it('lists only EGP restaurants by default and counts only them', async () => {
      const res = await sales()
      const egp = ofCurrency('EGP')
      expect(res.currency).toBe('EGP')
      expect(res.totals.restaurantCount).toBe(egp.length)
      const ids = new Set(egp.map((r) => r.id))
      res.series
        .filter((l) => l.kind === 'restaurant')
        .forEach((l) => expect(ids.has(l.restaurantId ?? '')).toBe(true))
    })

    it('USD shows exactly Dollar Diner and Liberty Burgers', async () => {
      const res = await sales({ currency: 'USD' })
      expect(res.currency).toBe('USD')
      expect(res.totals.restaurantCount).toBe(2)
      expect(res.series.map((l) => l.nameEn).sort()).toEqual(
        ['Dollar Diner', 'Liberty Burgers'].sort()
      )
    })

    it('SAR covers the three SAR restaurants and nothing else', async () => {
      const res = await sales({ currency: 'SAR' })
      expect(res.totals.restaurantCount).toBe(3)
    })

    it('totals are per currency and never mixed', async () => {
      const usd = ofCurrency('USD')
      const res = await sales({ currency: 'USD' })
      const expected = oracle(usd, addDays(today, -6), today)
      expect(res.totals.sales).toBe(expected.sales)
      expect(res.totals.netSales).toBe(expected.net)
      const egp = await sales()
      expect(egp.totals.sales).toBe(
        oracle(ofCurrency('EGP'), addDays(today, -6), today).sales
      )
    })

    it('rejects a restaurant of another currency with CurrencyMismatch', async () => {
      const usd = byName('Dollar Diner')
      const err = await errorOf(sales({ restaurantIds: [usd.id] }))
      expect(err.status).toBe(400)
      expect(err.code).toBe('SuperAdmin.Dashboard.CurrencyMismatch')
      const egp = byName('Nile Pizza')
      const err2 = await errorOf(
        sales({ currency: 'USD', restaurantIds: [usd.id, egp.id] })
      )
      expect(err2.code).toBe('SuperAdmin.Dashboard.CurrencyMismatch')
    })

    it('defaults to EGP when the currency is omitted', async () => {
      const body = { ...req() } as Partial<SalesRequest>
      delete body.currency
      const res = await firstValueFrom(svc.getSales(body as SalesRequest))
      expect(res.currency).toBe('EGP')
    })

    it('a currency without restaurants gives no series and zero totals', async () => {
      const res = await sales({ currency: 'EUR' })
      expect(res.series).toEqual([])
      expect(res.averageOf).toBe(0)
      expect(res.totals).toEqual({ sales: 0, netSales: 0, restaurantCount: 0 })
    })
  })

  describe('granularity and labels', () => {
    it('from == to gives 24 hourly labels 00:00..23:00', async () => {
      const res = await sales({ from: today, to: today })
      expect(res.granularity).toBe('hour')
      expect(res.labels).toHaveLength(24)
      expect(res.labels[0]).toBe('00:00')
      expect(res.labels[23]).toBe('23:00')
    })

    it('from != to gives one Cairo date per day, ascending', async () => {
      const from = addDays(today, -9)
      const res = await sales({ from, to: today })
      expect(res.granularity).toBe('day')
      expect(res.labels).toHaveLength(10)
      expect(res.labels[0]).toBe(from)
      expect(res.labels[9]).toBe(today)
    })

    it.each([
      ['hourly', 0],
      ['two days', 1],
      ['week', 6],
      ['366 days', 365]
    ])('every series has labels.length entries (%s)', async (_n, back) => {
      const res = await sales({ from: addDays(today, -back), to: today })
      expect(res.series.length).toBeGreaterThan(0)
      for (const s of res.series) {
        expect(s.salesPoints).toHaveLength(res.labels.length)
        expect(s.netSalesPoints).toHaveLength(res.labels.length)
      }
    })

    it('a line total equals the sum of its points', async () => {
      const res = await sales({ restaurantIds: [byName('Nile Pizza').id] })
      const s = res.series[0]
      expect(c(s.totalSales)).toBe(s.salesPoints.reduce((a, p) => a + c(p), 0))
      expect(c(s.totalNetSales)).toBe(
        s.netSalesPoints.reduce((a, p) => a + c(p), 0)
      )
    })

    it('today holds nothing in the hours that have not happened yet', async () => {
      const res = await sales({ from: today, to: today })
      const now = Number(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Africa/Cairo',
          hour: '2-digit',
          hourCycle: 'h23'
        }).format(new Date())
      )
      for (const s of res.series) {
        s.salesPoints.slice(now + 2).forEach((p) => expect(p).toBe(0))
      }
    })
  })

  describe('net sales formula', () => {
    it('net = sales - refunds - expenses for one restaurant and period', async () => {
      const r = byName('Abu Ali Grill')
      const from = addDays(today, -29)
      let sale = 0
      let refunds = 0
      let expenses = 0
      for (let d = from; d <= today; d = addDays(d, 1)) {
        const day = salesDay(r, d)
        day.orders
          .filter((o) => o.kind === 'sale')
          .forEach((o) => (sale += c(o.amount)))
        day.refunds.forEach((x) => (refunds += c(x.amount)))
        day.expenses.forEach((x) => (expenses += c(x.amount)))
      }
      expect(refunds + expenses).toBeGreaterThan(0)
      const res = await sales({ from, to: today, restaurantIds: [r.id] })
      expect(c(res.series[0].totalSales)).toBe(sale)
      expect(c(res.series[0].totalNetSales)).toBe(sale - refunds - expenses)
    })
  })

  describe('line selection and totals over the WHOLE selection', () => {
    const range = (): { from: string; to: string } => ({
      from: addDays(mockToday(), -29),
      to: mockToday()
    })

    it('none selected: every restaurant of the currency counts, 4 lines plus average', async () => {
      const { from: f, to } = range()
      const res = await sales({ from: f, to })
      const egp = ofCurrency('EGP')
      const withSales = egp.filter((r) => oracle([r], f, to).sales > 0)
      const restaurantLines = res.series.filter((l) => l.kind === 'restaurant')
      expect(restaurantLines).toHaveLength(4)
      expect(res.series[res.series.length - 1].kind).toBe('average')
      expect(res.averageOf).toBe(withSales.length - 4)
      // Zero-sales restaurants are never drawn and not averaged.
      const zero = egp.filter((r) => r.zeroSales)
      expect(zero.length).toBeGreaterThan(0)
      for (const z of zero) {
        expect(res.series.find((l) => l.restaurantId === z.id)).toBeUndefined()
      }
      // Totals cover every restaurant, not just the drawn lines.
      const all = oracle(egp, f, to)
      expect(res.totals.sales).toBe(all.sales)
      expect(res.totals.netSales).toBe(all.net)
      expect(res.totals.restaurantCount).toBe(egp.length)
      const drawn = restaurantLines.reduce((a, l) => a + c(l.totalSales), 0)
      expect(c(res.totals.sales)).toBeGreaterThan(drawn)
      // restaurantCount counts zero-sales ones; averageOf does not.
      expect(res.totals.restaurantCount).toBeGreaterThan(
        restaurantLines.length + res.averageOf
      )
    })

    it('lines are ordered by net sales descending, then the average', async () => {
      const { from: f, to } = range()
      const res = await sales({ from: f, to })
      const nets = res.series
        .filter((l) => l.kind === 'restaurant')
        .map((l) => l.totalNetSales)
      expect([...nets].sort((a, b) => b - a)).toEqual(nets)
    })

    it('the average line is the per-restaurant mean of the averaged restaurants', async () => {
      const { from: f, to } = range()
      const res = await sales({ from: f, to })
      const drawnIds = new Set(res.series.map((l) => l.restaurantId))
      const averaged = ofCurrency('EGP').filter(
        (r) => !drawnIds.has(r.id) && oracle([r], f, to).sales > 0
      )
      const avg = res.series[res.series.length - 1]
      expect(averaged).toHaveLength(res.averageOf)
      const total = averaged.reduce(
        (a, r) => a + c(oracle([r], f, to).sales),
        0
      )
      expect(c(avg.totalSales)).toBe(Math.round(total / averaged.length))
      expect(avg).toMatchObject({ key: 'average', nameAr: null, nameEn: null })
    })

    it('one selected: that restaurant only, even with zero sales', async () => {
      const { from: f, to } = range()
      const z = byName('New Spot')
      const res = await sales({ from: f, to, restaurantIds: [z.id] })
      expect(res.series).toHaveLength(1)
      expect(res.series[0].restaurantId).toBe(z.id)
      expect(res.series[0].totalSales).toBe(0)
      expect(res.averageOf).toBe(0)
      expect(res.totals).toEqual({ sales: 0, netSales: 0, restaurantCount: 1 })
    })

    it('one selected with branches: restaurantCount stays 1', async () => {
      const { from: f, to } = range()
      const r = byName('Abu Ali Grill')
      const res = await sales({
        from: f,
        to,
        restaurantIds: [r.id],
        branchIds: [r.branches[0].id, r.branches[1].id]
      })
      const expected = oracle(
        [r],
        f,
        to,
        new Set([r.branches[0].id, r.branches[1].id])
      )
      expect(res.totals).toEqual({
        sales: expected.sales,
        netSales: expected.net,
        restaurantCount: 1
      })
    })

    it('2 to 4 selected: one line each (zero-sales included), no average', async () => {
      const { from: f, to } = range()
      const picked = [
        byName('Nile Pizza'),
        byName('Abu Ali Grill'),
        byName('New Spot')
      ]
      const res = await sales({
        from: f,
        to,
        restaurantIds: picked.map((r) => r.id)
      })
      expect(res.series).toHaveLength(3)
      expect(res.series.every((l) => l.kind === 'restaurant')).toBe(true)
      expect(res.averageOf).toBe(0)
      expect(line(res.series, byName('New Spot')).totalSales).toBe(0)
      const all = oracle(picked, f, to)
      expect(res.totals.sales).toBe(all.sales)
      expect(res.totals.netSales).toBe(all.net)
      expect(res.totals.restaurantCount).toBe(3)
    })

    it('more than 4 selected: top 4 drawn plus an average, totals over all of them', async () => {
      const { from: f, to } = range()
      const picked = [
        'Nile Pizza',
        'Abu Ali Grill',
        'Cairo Kebab',
        'Al Sham Restaurant',
        'Falafel House',
        'Giza Gyros',
        'Maadi Mezze',
        'New Spot'
      ].map(byName)
      const res = await sales({
        from: f,
        to,
        restaurantIds: picked.map((r) => r.id)
      })
      const restaurantLines = res.series.filter((l) => l.kind === 'restaurant')
      expect(restaurantLines).toHaveLength(4)
      expect(res.series[res.series.length - 1].kind).toBe('average')
      const withSales = picked.filter((r) => oracle([r], f, to).sales > 0)
      expect(res.averageOf).toBe(withSales.length - 4)
      const all = oracle(picked, f, to)
      expect(res.totals.sales).toBe(all.sales)
      expect(res.totals.netSales).toBe(all.net)
      expect(res.totals.restaurantCount).toBe(8)
      const drawn = restaurantLines.reduce((a, l) => a + c(l.totalSales), 0)
      expect(c(res.totals.sales)).toBeGreaterThan(drawn)
    })

    it('exactly 5 selected, one of them zero-sales: restaurantCount 5, no average if all drawn or empty', async () => {
      const { from: f, to } = range()
      const picked = [
        'Nile Pizza',
        'Abu Ali Grill',
        'Cairo Kebab',
        'Al Sham Restaurant',
        'New Spot'
      ].map(byName)
      const res = await sales({
        from: f,
        to,
        restaurantIds: picked.map((r) => r.id)
      })
      expect(res.totals.restaurantCount).toBe(5)
      expect(res.series.filter((l) => l.kind === 'restaurant')).toHaveLength(4)
      // The fifth is the zero-sales one (net 0 ranks below the others)
      // unless another has negative net; either way the average excludes it.
      expect(res.averageOf).toBeLessThanOrEqual(1)
    })

    it('selection order in the request does not change the result', async () => {
      const { from: f, to } = range()
      const ids = ['Nile Pizza', 'Abu Ali Grill'].map((n) => byName(n).id)
      const a = await sales({ from: f, to, restaurantIds: ids })
      const b = await sales({ from: f, to, restaurantIds: [...ids].reverse() })
      expect(a).toEqual(b)
    })

    it('the same request twice gives identical data (deterministic)', async () => {
      const a = await sales()
      const b = await sales()
      expect(a).toEqual(b)
    })
  })

  describe('limits and validation', () => {
    const ids = (n: number): string[] =>
      Array.from(
        { length: n },
        (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
      )

    it('rejects more than 200 restaurant ids with TooManyIds', async () => {
      expect(MAX_RESTAURANT_IDS).toBe(200)
      const err = await errorOf(sales({ restaurantIds: ids(201) }))
      expect(err.status).toBe(400)
      expect(err.code).toBe('SuperAdmin.Dashboard.TooManyIds')
    })

    it('accepts 200 ids up to the existence check (404, not TooManyIds)', async () => {
      const err = await errorOf(sales({ restaurantIds: ids(200) }))
      expect(err.code).toBe('Restaurant.NotFound')
    })

    it('rejects more than 50 branch ids with TooManyIds', async () => {
      expect(MAX_BRANCH_IDS).toBe(50)
      const r = byName('Abu Ali Grill')
      const err = await errorOf(
        sales({ restaurantIds: [r.id], branchIds: ids(51) })
      )
      expect(err.code).toBe('SuperAdmin.Dashboard.TooManyIds')
    })

    it('rejects branch ids without exactly one restaurant', async () => {
      const branch = byName('Abu Ali Grill').branches[0].id
      for (const restaurantIds of [
        [],
        [byName('Nile Pizza').id, byName('Abu Ali Grill').id]
      ]) {
        const err = await errorOf(sales({ restaurantIds, branchIds: [branch] }))
        expect(err.status).toBe(400)
        expect(err.code).toBe(
          'SuperAdmin.Dashboard.BranchesRequireSingleRestaurant'
        )
      }
    })

    it('rejects a branch of another restaurant with BranchNotInRestaurant', async () => {
      const mine = byName('Abu Ali Grill')
      const other = byName('Al Sham Restaurant').branches[0].id
      const err = await errorOf(
        sales({ restaurantIds: [mine.id], branchIds: [other] })
      )
      expect(err.status).toBe(400)
      expect(err.code).toBe('SuperAdmin.Dashboard.BranchNotInRestaurant')
    })

    it('returns 404 Restaurant.NotFound for an unknown restaurant id', async () => {
      const err = await errorOf(
        sales({ restaurantIds: ['11111111-1111-4111-8111-111111111111'] })
      )
      expect(err.status).toBe(404)
      expect(err.code).toBe('Restaurant.NotFound')
    })

    it('returns Validation.Failed for a malformed currency or GUID', async () => {
      for (const body of [
        { currency: 'egp' },
        { currency: 'EG' },
        { currency: '' },
        { currency: 'EGPP' },
        { restaurantIds: ['not-a-guid'] },
        { restaurantIds: [byName('Nile Pizza').id, byName('Nile Pizza').id] },
        {
          restaurantIds: [byName('Abu Ali Grill').id],
          branchIds: ['nope']
        }
      ]) {
        const err = await errorOf(sales(body))
        expect(err.status).toBe(400)
        expect(err.code).toBe('SuperAdmin.Validation.Failed')
      }
    })

    it('names the offending field in validationErrors', async () => {
      const err = await errorOf(sales({ currency: 'egp' }))
      expect(err.validationErrors.map((e) => e.code)).toEqual(['currency'])
    })

    it('validates the range through mock-range', async () => {
      const bad = await errorOf(sales({ from: today, to: addDays(today, -1) }))
      expect(bad.code).toBe('SuperAdmin.Range.Invalid')
      const future = await errorOf(sales({ to: addDays(today, 1) }))
      expect(future.code).toBe('SuperAdmin.Range.FutureDate')
      const long = await errorOf(sales({ from: addDays(today, -366) }))
      expect(long.code).toBe('SuperAdmin.Range.TooLong')
      expect(diffDays(today, addDays(today, -365)) + 1).toBe(366)
      expect((await sales({ from: addDays(today, -365) })).labels).toHaveLength(
        366
      )
    })
  })

  describe('reserved failures', () => {
    it('"Failing Grill" in the request returns 500', async () => {
      const fg = byName(FAILING_GRILL_NAME)
      const err = await errorOf(sales({ restaurantIds: [fg.id] }))
      expect(err.status).toBe(500)
      const err2 = await errorOf(
        sales({ restaurantIds: [fg.id, byName('Nile Pizza').id] })
      )
      expect(err2.status).toBe(500)
    })

    it('sa.mock.dashboardFail returns 500', async () => {
      mockStore<boolean>('dashboardFail').set(true)
      expect((await errorOf(sales())).status).toBe(500)
    })

    it('sa.mock.unauthenticated returns 401 and forbidden 403', async () => {
      mockStore<boolean>('unauthenticated').set(true)
      expect((await errorOf(sales())).status).toBe(401)
      mockStore<boolean>('unauthenticated').remove()
      mockStore<boolean>('forbidden').set(true)
      expect((await errorOf(sales())).status).toBe(403)
    })
  })
})
