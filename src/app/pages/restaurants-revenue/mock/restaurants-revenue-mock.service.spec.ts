import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockToday } from '@core/mocks/mock-range'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { RESTAURANTS_SEED } from '@core/mocks/seed/restaurants-seed'
import { addDays } from '@core/time/cairo-time'
import { DashboardQuery } from '../restaurants-revenue-api.types'
import { previousRange } from '../restaurants-revenue.period'
import {
  KNOWN_RESTAURANT_NAME,
  knownDate
} from './restaurants-revenue-mock.data'
import { RestaurantsRevenueMockService } from './restaurants-revenue-mock.service'

const seed = (name: string) => {
  const found = RESTAURANTS_SEED.find((r) => r.nameEn === name)
  if (!found) throw new Error(name)
  return found
}

describe('RestaurantsRevenueMockService', () => {
  installMockStateReset()
  let svc: RestaurantsRevenueMockService
  const alSham = seed(KNOWN_RESTAURANT_NAME)

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(RestaurantsRevenueMockService)
  })

  const known = (over: Partial<DashboardQuery> = {}): DashboardQuery => ({
    from: knownDate(),
    to: knownDate(),
    currency: 'EGP',
    restaurantIds: [alSham.id],
    branchIds: [],
    ...over
  })
  const last30 = (over: Partial<DashboardQuery> = {}): DashboardQuery => ({
    from: addDays(mockToday(), -29),
    to: mockToday(),
    currency: 'EGP',
    restaurantIds: [],
    branchIds: [],
    ...over
  })
  const code = async (p: Promise<unknown>): Promise<string> =>
    ((await p.catch((e: unknown) => e)) as ApiError).code

  describe('the known day (hand-checkable)', () => {
    it('counts only sale orders: cancelled, rejected and test never count', async () => {
      const ov = await firstValueFrom(svc.getOverview(known()))
      expect(ov.kpis.revenue.current).toBe(300)
      expect(ov.kpis.orders.current).toBe(3)
      expect(ov.kpis.averageOrder.current).toBe(100)
      expect(ov.period.granularity).toBe('hour')
      expect(ov.series.current.map((p) => p.bucket)).toEqual([
        `${knownDate()}T10:00`,
        `${knownDate()}T12:00`,
        `${knownDate()}T20:00`
      ])
    })

    it('splits channels, order types and payments; refunds are apart', async () => {
      const ov = await firstValueFrom(svc.getOverview(known()))
      const by = (list: { key: string; orders: number }[], key: string) =>
        list.find((s) => s.key === key)?.orders
      expect(by(ov.channels, 'Website')).toBe(2)
      expect(by(ov.channels, 'App')).toBe(1)
      expect(by(ov.orderTypes, 'Delivery')).toBe(1)
      expect(by(ov.orderTypes, 'Pickup')).toBe(1)
      expect(by(ov.orderTypes, 'DineIn')).toBe(1)
      expect(ov.payments.online).toEqual({ orders: 2, amount: 200 })
      expect(ov.payments.cash).toEqual({ orders: 1, amount: 100 })
      expect(ov.payments.refunded).toEqual({ orders: 1, amount: 20 })
      // Refunds are not netted from revenue.
      expect(ov.kpis.revenue.current).toBe(300)
    })

    it('reports operations', async () => {
      const op = await firstValueFrom(svc.getOperations(known()))
      expect(op).toMatchObject({
        decided: 4,
        accepted: 3,
        rejected: 1,
        acceptedPercent: 75,
        rejectedPercent: 25,
        medianAcceptSeconds: 120,
        medianCompleteSeconds: 1500
      })
      expect(op.topRejectionReasons).toEqual([{ reason: 'Too busy', count: 1 }])
    })

    it('fills the heatmap by Cairo weekday and hour', async () => {
      const hm = await firstValueFrom(svc.getHeatmap(known()))
      const weekday = new Date(`${knownDate()}T00:00:00Z`).getUTCDay()
      expect(hm.totalOrders).toBe(3)
      expect(hm.maxOrders).toBe(1)
      const hours = hm.days.find((d) => d.weekday === weekday)?.hours
      expect([hours?.[10], hours?.[12], hours?.[20]]).toEqual([1, 1, 1])
    })

    it('filters by branch', async () => {
      const [a] = alSham.branches
      const ov = await firstValueFrom(
        svc.getOverview(known({ branchIds: [a.id] }))
      )
      expect(ov.kpis.revenue.current).toBe(200)
      expect(ov.kpis.orders.current).toBe(2)
    })

    it('ranks the selected restaurant and lists its top items', async () => {
      const rank = await firstValueFrom(svc.getRestaurantsRanking(known()))
      expect(rank.restaurants).toHaveLength(1)
      expect(rank.restaurants[0]).toMatchObject({
        restaurantId: alSham.id,
        orders: 3,
        revenue: 300,
        averageOrder: 100,
        medianAcceptSeconds: 120
      })
      const top = await firstValueFrom(svc.getTopItems(known()))
      expect(top.items).toHaveLength(1)
      expect(top.items[0]).toMatchObject({ orders: 3, revenue: 300 })
    })
  })

  describe('currencies', () => {
    it.each(['EGP', 'USD', 'SAR'])(
      'has data for %s and never mixes currencies',
      async (currency) => {
        const q = last30({ currency })
        const ov = await firstValueFrom(svc.getOverview(q))
        expect(ov.currency).toBe(currency)
        expect(ov.restaurantCount).toBeGreaterThan(0)
        expect(ov.kpis.orders.current).toBeGreaterThan(0)
        const rank = await firstValueFrom(svc.getRestaurantsRanking(q))
        const ids = new Set(
          RESTAURANTS_SEED.filter((r) => r.currency === currency).map(
            (r) => r.id
          )
        )
        expect(rank.restaurants.length).toBeGreaterThan(0)
        expect(rank.restaurants.every((r) => ids.has(r.restaurantId))).toBe(
          true
        )
      }
    )

    it('rejects a restaurant of another currency', async () => {
      expect(
        await code(firstValueFrom(svc.getOverview(known({ currency: 'USD' }))))
      ).toBe('SuperAdmin.Dashboard.CurrencyMismatch')
    })
  })

  describe('restaurant lines', () => {
    const egp = RESTAURANTS_SEED.filter(
      (r) => r.currency === 'EGP' && r.reserved !== 'failing'
    )

    it('has none for no selection or one restaurant', async () => {
      const none = await firstValueFrom(svc.getOverview(last30()))
      expect(none.series.byRestaurant).toBeUndefined()
      const one = await firstValueFrom(
        svc.getOverview(last30({ restaurantIds: [alSham.id] }))
      )
      expect(one.series.byRestaurant).toBeUndefined()
      expect(one.series.totalSelected).toBeUndefined()
    })

    it('has one line per restaurant for two or more, highest revenue first', async () => {
      const ids = egp.slice(0, 3).map((r) => r.id)
      const ov = await firstValueFrom(
        svc.getOverview(last30({ restaurantIds: ids }))
      )
      const lines = ov.series.byRestaurant ?? []
      expect(lines.length).toBeGreaterThanOrEqual(2)
      expect(lines.length).toBeLessThanOrEqual(3)
      const total = (l: (typeof lines)[number]) =>
        l.current.reduce((sum, p) => sum + (p.revenue ?? 0), 0)
      for (let i = 1; i < lines.length; i++) {
        expect(total(lines[i - 1])).toBeGreaterThanOrEqual(total(lines[i]))
      }
      expect(lines[0].name).toBeTruthy()
      expect(ov.series.byRestaurantTruncated).toBe(false)
      expect(ov.series.totalSelected).toBe(3)
    })

    it('cuts the lines to the top 6 and says how many were selected', async () => {
      const ids = egp.slice(0, 8).map((r) => r.id)
      expect(ids.length).toBeGreaterThan(6)
      const ov = await firstValueFrom(
        svc.getOverview(last30({ restaurantIds: ids }))
      )
      expect(ov.series.byRestaurant).toHaveLength(6)
      expect(ov.series.byRestaurantTruncated).toBe(true)
      expect(ov.series.totalSelected).toBe(ids.length)
    })

    it('carries the average per restaurant with its previous series', async () => {
      const ov = await firstValueFrom(svc.getOverview(last30()))
      expect(ov.platformAverage.series.current.length).toBeGreaterThan(0)
      expect(ov.platformAverage.series.previous.length).toBeGreaterThan(0)
    })
  })

  describe('platform average', () => {
    it('is the total divided by the restaurants that have sales', async () => {
      const ov = await firstValueFrom(svc.getOverview(last30()))
      const avg = ov.platformAverage
      expect(avg.restaurantCount).toBe(ov.restaurantCount)
      expect(avg.restaurantCount).toBeGreaterThan(1)
      expect(
        Math.abs(
          avg.kpis.revenue.current * avg.restaurantCount -
            ov.kpis.revenue.current
        )
      ).toBeLessThanOrEqual(avg.restaurantCount * 0.01)
      // Weighted: total revenue / total orders, not a mean of means.
      expect(avg.kpis.averageOrder.current).toBeCloseTo(
        ov.kpis.averageOrder.current,
        2
      )
    })

    it('still includes the selected restaurant', async () => {
      const all = await firstValueFrom(svc.getOverview(last30()))
      const one = await firstValueFrom(
        svc.getOverview(last30({ restaurantIds: [alSham.id] }))
      )
      expect(one.platformAverage.restaurantCount).toBe(
        all.platformAverage.restaurantCount
      )
      expect(one.platformAverage.kpis.revenue.current).toBe(
        all.platformAverage.kpis.revenue.current
      )
      expect(one.restaurantCount).toBeLessThanOrEqual(1)
    })

    it('excludes zero-sales restaurants', async () => {
      const zero = RESTAURANTS_SEED.filter(
        (r) => r.currency === 'EGP' && r.zeroSales
      ).length
      const egp = RESTAURANTS_SEED.filter(
        (r) => r.currency === 'EGP' && r.reserved !== 'failing'
      ).length
      const ov = await firstValueFrom(svc.getOverview(last30()))
      expect(zero).toBeGreaterThan(0)
      expect(ov.platformAverage.restaurantCount).toBeLessThanOrEqual(egp - zero)
    })
  })

  describe('periods', () => {
    it('the previous KPI equals the same call over the previous range', async () => {
      const q = last30()
      const ov = await firstValueFrom(svc.getOverview(q))
      const before = previousRange({ from: q.from, to: q.to })
      const prev = await firstValueFrom(svc.getOverview({ ...q, ...before }))
      expect(ov.kpis.revenue.previous).toBe(prev.kpis.revenue.current)
      expect(ov.kpis.orders.previous).toBe(prev.kpis.orders.current)
      expect(ov.period).toMatchObject({
        previousFrom: before.from,
        previousTo: before.to,
        granularity: 'day',
        timeZone: 'Africa/Cairo'
      })
    })

    it('today is hourly and compared with yesterday until now', async () => {
      const today = mockToday()
      const ov = await firstValueFrom(
        svc.getOverview(last30({ from: today, to: today }))
      )
      expect(ov.period.granularity).toBe('hour')
      expect(ov.period.comparedUntil).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)
      const hour = Number((ov.period.comparedUntil as string).slice(11, 13))
      expect(
        ov.series.previous.every((p) => Number(p.bucket.slice(11, 13)) < hour)
      ).toBe(true)
    })

    it('rejects a range in the future, reversed or over 366 days', async () => {
      const today = mockToday()
      expect(
        await code(
          firstValueFrom(svc.getOverview(last30({ to: addDays(today, 1) })))
        )
      ).toBe('SuperAdmin.Range.FutureDate')
      expect(
        await code(
          firstValueFrom(
            svc.getOverview(last30({ from: today, to: addDays(today, -1) }))
          )
        )
      ).toBe('SuperAdmin.Range.Invalid')
      expect(
        await code(
          firstValueFrom(
            svc.getOverview(last30({ from: addDays(today, -366) }))
          )
        )
      ).toBe('SuperAdmin.Range.TooLong')
    })
  })

  describe('validation and failures', () => {
    it('branches need exactly one restaurant', async () => {
      expect(
        await code(
          firstValueFrom(
            svc.getOverview(last30({ branchIds: [alSham.branches[0].id] }))
          )
        )
      ).toBe('SuperAdmin.Dashboard.BranchesRequireSingleRestaurant')
    })

    it('a branch must belong to the restaurant', async () => {
      const other = seed('Cairo Kebab').branches[0].id
      expect(
        await code(
          firstValueFrom(svc.getOverview(known({ branchIds: [other] })))
        )
      ).toBe('SuperAdmin.Dashboard.BranchNotInRestaurant')
    })

    it('an unknown restaurant is 404 and malformed ids are invalid', async () => {
      expect(
        await code(
          firstValueFrom(
            svc.getOverview(
              known({
                restaurantIds: ['11111111-1111-4111-8111-111111111111']
              })
            )
          )
        )
      ).toBe('Restaurant.NotFound')
      expect(
        await code(
          firstValueFrom(svc.getOverview(known({ restaurantIds: ['x'] })))
        )
      ).toBe('SuperAdmin.Validation.Failed')
    })

    it('top items need exactly one restaurant', async () => {
      expect(await code(firstValueFrom(svc.getTopItems(last30())))).toBe(
        'SuperAdmin.Dashboard.TopItemsRequireSingleRestaurant'
      )
    })

    it('the failing restaurant answers 500 and the dashboardFail flag fails every call', async () => {
      const failing = seed('Failing Grill')
      expect(
        await code(
          firstValueFrom(
            svc.getOverview(known({ restaurantIds: [failing.id] }))
          )
        )
      ).toBe('Server')
      localStorage.setItem('sa.mock.dashboardFail', 'true')
      expect(await code(firstValueFrom(svc.getHeatmap(known())))).toBe('Server')
    })
  })
})
