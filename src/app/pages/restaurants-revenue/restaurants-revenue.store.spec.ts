import { TestBed } from '@angular/core/testing'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import {
  RestaurantOption,
  RestaurantOptionsApi
} from '@core/restaurant-options/restaurant-options-api.types'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { periodFor } from '@shared/models/period'
import { RESTAURANTS_REVENUE_API } from './restaurants-revenue-api'
import {
  DashboardQuery,
  HeatmapResult,
  MAX_RESTAURANT_IDS,
  OperationsResult,
  OverviewResult,
  RestaurantsRankingResult,
  RestaurantsRevenueApi,
  TopItemsResult
} from './restaurants-revenue-api.types'
import {
  REFRESH_INTERVAL_MS,
  RestaurantsRevenueStore
} from './restaurants-revenue.store'

const opt = (
  id: string,
  nameEn: string | null,
  over: Partial<RestaurantOption> = {}
): RestaurantOption => ({
  id,
  nameEn,
  nameAr: null,
  isActive: true,
  currency: 'EGP',
  branchCount: 0,
  ...over
})

const OPTIONS: RestaurantOption[] = [
  opt('a', 'Alpha Grill', { branchCount: 2 }),
  opt('b', 'Beta Cafe'),
  opt('c', 'Gamma House'),
  opt('d', 'Dollar Diner', { currency: 'USD' }),
  opt('e', 'No Currency', { currency: null })
]

const kpi = (current: number, previous: number) => ({
  current,
  previous,
  changePercent: null
})

function overviewOf(orders: number, previousOrders = 0): OverviewResult {
  return {
    period: {
      from: '2026-11-01',
      to: '2026-11-02',
      previousFrom: '2026-10-30',
      previousTo: '2026-10-31',
      granularity: 'day',
      timeZone: 'Africa/Cairo',
      comparedUntil: null
    },
    currency: 'EGP',
    restaurantCount: orders ? 2 : 0,
    kpis: {
      revenue: kpi(orders * 100, previousOrders * 100),
      orders: kpi(orders, previousOrders),
      averageOrder: kpi(orders ? 100 : 0, previousOrders ? 100 : 0)
    },
    series: {
      granularity: 'day',
      current: [{ bucket: '2026-11-01', orders, revenue: orders * 100 }],
      previous: []
    },
    channels: [],
    orderTypes: [],
    payments: {
      cash: { orders: 0, amount: 0 },
      online: { orders: 0, amount: 0 },
      refunded: { orders: 0, amount: 0 }
    },
    platformAverage: {
      restaurantCount: orders ? 2 : 0,
      kpis: {
        revenue: kpi(orders * 50, 0),
        orders: kpi(orders / 2, 0),
        averageOrder: kpi(100, 0)
      },
      series: { current: [], previous: [] }
    }
  }
}

const OPERATIONS: OperationsResult = {
  decided: 0,
  accepted: 0,
  rejected: 0,
  acceptedPercent: null,
  rejectedPercent: null,
  topRejectionReasons: [],
  medianAcceptSeconds: null,
  medianCompleteSeconds: null,
  live: { pendingNow: 0, awaitingCompletion: 0, refundIssues: 0 }
}
const HEATMAP: HeatmapResult = { days: [], maxOrders: 0, totalOrders: 0 }
const TOP: TopItemsResult = { items: [] }
const RANKING: RestaurantsRankingResult = { restaurants: [] }

const apiError = (code: string, status = 400): Observable<never> =>
  throwError(() => new ApiError({ status, code }))

const tick = (): Promise<void> => new Promise((r) => setTimeout(r))

type CardName = 'overview' | 'operations' | 'heatmap' | 'topItems' | 'ranking'

interface Fakes {
  store: RestaurantsRevenueStore
  calls: Record<CardName, DashboardQuery[]>
  branchCalls: string[]
}

function setup(
  over: {
    overview?: (q: DashboardQuery, n: number) => Observable<OverviewResult>
    operations?: (q: DashboardQuery, n: number) => Observable<OperationsResult>
    getOptions?: () => Observable<RestaurantOption[]>
  } = {}
): Fakes {
  const calls: Fakes['calls'] = {
    overview: [],
    operations: [],
    heatmap: [],
    topItems: [],
    ranking: []
  }
  const branchCalls: string[] = []
  const optionsApi: RestaurantOptionsApi = {
    getOptions: () => (over.getOptions ? over.getOptions() : of(OPTIONS)),
    getBranches: (id) => {
      branchCalls.push(id)
      return of([{ id: 'br1', nameAr: 'فرع', nameEn: 'Branch' }])
    }
  }
  const api: RestaurantsRevenueApi = {
    getOverview: (q) => {
      calls.overview.push(q)
      return over.overview
        ? over.overview(q, calls.overview.length)
        : of(overviewOf(calls.overview.length))
    },
    getOperations: (q) => {
      calls.operations.push(q)
      return over.operations
        ? over.operations(q, calls.operations.length)
        : of(OPERATIONS)
    },
    getHeatmap: (q) => {
      calls.heatmap.push(q)
      return of(HEATMAP)
    },
    getTopItems: (q) => {
      calls.topItems.push(q)
      return of(TOP)
    },
    getRestaurantsRanking: (q) => {
      calls.ranking.push(q)
      return of(RANKING)
    }
  }
  TestBed.configureTestingModule({
    providers: [
      RestaurantsRevenueStore,
      { provide: RESTAURANT_OPTIONS_API, useValue: optionsApi },
      { provide: RESTAURANTS_REVENUE_API, useValue: api }
    ]
  })
  return { store: TestBed.inject(RestaurantsRevenueStore), calls, branchCalls }
}

describe('RestaurantsRevenueStore', () => {
  afterEach(() => jest.useRealTimers())

  describe('initial state', () => {
    it('loads every card but the top items, for the last 30 days in EGP', () => {
      const { store, calls } = setup()
      const today = todayInCairo()
      expect(store.currency()).toBe('EGP')
      expect(store.period().preset).toBe('30d')
      expect(store.range()).toEqual({ from: addDays(today, -29), to: today })
      expect(calls.overview).toHaveLength(1)
      expect(calls.operations).toHaveLength(1)
      expect(calls.heatmap).toHaveLength(1)
      expect(calls.ranking).toHaveLength(1)
      expect(calls.topItems).toHaveLength(0)
      expect(calls.overview[0]).toEqual({
        from: addDays(today, -29),
        to: today,
        currency: 'EGP',
        restaurantIds: [],
        branchIds: []
      })
      expect(store.overviewRes().status).toBe('ready')
      expect(store.lastUpdated()).not.toBeNull()
    })

    it('computes the previous range and the range length', () => {
      const { store } = setup()
      expect(store.rangeDays()).toBe(30)
      expect(store.previousRange()).toEqual({
        from: addDays(store.range().from, -30),
        to: addDays(store.range().from, -1)
      })
      store.setPeriod(periodFor('today'))
      expect(store.rangeDays()).toBe(1)
      expect(store.previousRange().from).toBe(addDays(todayInCairo(), -1))
    })

    it('starts on the skeleton and has no data before the first answer', () => {
      const pending = new Subject<OverviewResult>()
      const { store } = setup({ overview: () => pending })
      expect(store.initialLoading()).toBe(true)
      expect(store.kpis()).toBeNull()
      pending.next(overviewOf(5))
      expect(store.initialLoading()).toBe(false)
    })
  })

  describe('empty detection', () => {
    it('is empty with no orders in the period and the one before', () => {
      const { store } = setup({ overview: () => of(overviewOf(0, 0)) })
      expect(store.isEmpty()).toBe(true)
    })

    it('is not empty when only the previous period had orders', () => {
      const { store } = setup({ overview: () => of(overviewOf(0, 3)) })
      expect(store.isEmpty()).toBe(false)
    })

    it('is not empty when only the current period has orders', () => {
      const { store } = setup({ overview: () => of(overviewOf(4, 0)) })
      expect(store.isEmpty()).toBe(false)
    })
  })

  describe('kpis, average and conversion', () => {
    it('shows the average per restaurant, alone, without a selection', () => {
      const { store } = setup({ overview: () => of(overviewOf(10, 5)) })
      expect(store.viewMode()).toBe('average')
      const tiles = store.kpis() ?? []
      expect(tiles[0]).toMatchObject({
        current: 500,
        previous: 0,
        average: null
      })
      expect(tiles[1]).toMatchObject({ current: 5, average: null })
      expect(tiles[2]).toMatchObject({ current: 100, average: null })
    })

    it('shows the selection with the average beside it for one or several', () => {
      const { store } = setup({ overview: () => of(overviewOf(10, 5)) })
      store.selectRestaurants(['a'])
      expect(store.viewMode()).toBe('single')
      store.selectRestaurants(['a', 'b'])
      expect(store.viewMode()).toBe('multi')
      const tiles = store.kpis() ?? []
      expect(tiles.map((t) => t.key)).toEqual([
        'revenue',
        'orders',
        'averageOrder',
        'conversion'
      ])
      expect(tiles[0]).toMatchObject({
        current: 1000,
        previous: 500,
        average: 500,
        averageDecimal: false
      })
      expect(tiles[0].delta).toMatchObject({ direction: 'up', value: 100 })
      expect(tiles[1]).toMatchObject({
        current: 10,
        average: 5,
        averageDecimal: true
      })
      expect(tiles[2]).toMatchObject({ current: 100, average: 100 })
    })

    it('has no value and no average when there are no orders', () => {
      const { store } = setup({ overview: () => of(overviewOf(0, 4)) })
      const tiles = store.kpis() ?? []
      expect(tiles[0].current).toBeNull()
      expect(tiles[0].average).toBeNull()
    })

    it('degrades the conversion tile without an error', () => {
      const { store } = setup()
      const conversion = (store.kpis() ?? [])[3]
      expect(conversion).toMatchObject({
        key: 'conversion',
        current: null,
        previous: null,
        average: null,
        spark: []
      })
      expect(conversion.delta.direction).toBe('none')
      expect(store.overviewRes().status).toBe('ready')
    })
  })

  describe('selection and filters', () => {
    it('never sends more than 50 ids and sends [] for no selection', () => {
      const { store, calls } = setup()
      const many = Array.from({ length: 60 }, (_, i) => `r${i}`)
      store.selectRestaurants(many)
      expect(store.restaurantIds()).toHaveLength(MAX_RESTAURANT_IDS)
      for (const q of calls.overview) {
        expect(q.restaurantIds.length).toBeLessThanOrEqual(MAX_RESTAURANT_IDS)
      }
      store.selectRestaurants([])
      expect(calls.overview[calls.overview.length - 1].restaurantIds).toEqual(
        []
      )
    })

    it('loads the top items only with exactly one restaurant', () => {
      const { store, calls } = setup()
      store.selectRestaurants(['b'])
      expect(calls.topItems).toHaveLength(1)
      expect(calls.topItems[0].restaurantIds).toEqual(['b'])
      expect(store.showTopItems()).toBe(true)
      store.selectRestaurants(['b', 'c'])
      expect(calls.topItems).toHaveLength(1)
      expect(store.showTopItems()).toBe(false)
      expect(store.topItemsRes().status).toBe('idle')
      store.selectRestaurants([])
      expect(store.showTopItems()).toBe(false)
    })

    it('hides the ranking for one restaurant, shows it for two or more rows', () => {
      const { store } = setup()
      const row = (id: string) => ({
        restaurantId: id,
        nameEn: id,
        orders: 1,
        revenue: 10,
        averageOrder: 10,
        medianAcceptSeconds: null,
        previousRevenue: 0,
        revenueChangePercent: null
      })
      // Loaded with no rows: nothing to compare.
      expect(store.showRanking()).toBe(false)
      store.rankingRes.set({
        status: 'ready',
        data: { restaurants: [row('x'), row('y')] },
        errorCode: null,
        motion: 1
      })
      expect(store.showRanking()).toBe(true)
      store.selectRestaurants(['b'])
      expect(store.showRanking()).toBe(false)
    })

    it('shows the branch filter only for one restaurant that has branches', async () => {
      const { store, calls, branchCalls } = setup()
      expect(store.branchFilterApplies()).toBe(false)
      store.selectRestaurants(['b'])
      expect(store.branchFilterApplies()).toBe(false)
      store.selectRestaurants(['a'])
      expect(store.branchFilterApplies()).toBe(true)
      expect(branchCalls).toEqual(['a'])
      store.setBranchIds(['br1'])
      expect(store.branchIds()).toEqual(['br1'])
      const last = calls.overview[calls.overview.length - 1]
      expect(last.restaurantIds).toEqual(['a'])
      expect(last.branchIds).toEqual(['br1'])
      store.selectRestaurants(['a', 'b'])
      expect(store.branchFilterApplies()).toBe(false)
      expect(store.branchIds()).toEqual([])
      expect(calls.overview[calls.overview.length - 1].branchIds).toEqual([])
    })

    it('removes duplicate branch ids', () => {
      const { store, calls } = setup()
      store.selectRestaurants(['a'])
      store.setBranchIds(['br1', 'br1'])
      expect(store.branchIds()).toEqual(['br1'])
      expect(calls.overview[calls.overview.length - 1].branchIds).toEqual([
        'br1'
      ])
    })

    it('ignores branch picks without a single branched restaurant', () => {
      const { store, calls } = setup()
      const before = calls.overview.length
      store.setBranchIds(['br1'])
      expect(store.branchIds()).toEqual([])
      expect(calls.overview).toHaveLength(before)
    })

    it('searches client side, in the selected currency only', () => {
      const { store } = setup()
      store.setSearchText('  alp ')
      expect(store.suggestions().map((o) => o.id)).toEqual(['a'])
      store.setSearchText('dollar')
      expect(store.noSuggestions()).toBe(true)
      store.setCurrency('USD')
      store.setSearchText('dollar')
      expect(store.suggestions().map((o) => o.id)).toEqual(['d'])
    })

    it('a restaurant without a currency belongs to no currency', () => {
      const { store } = setup()
      expect(store.offeredRestaurants().map((o) => o.id)).toEqual(
        expect.arrayContaining(['a', 'b', 'c'])
      )
      expect(store.offeredRestaurants().map((o) => o.id)).not.toContain('d')
      expect(store.offeredRestaurants().map((o) => o.id)).not.toContain('e')
      store.setSearchText('no currency')
      expect(store.suggestions()).toEqual([])
      store.setCurrency('USD')
      expect(store.offeredRestaurants().map((o) => o.id)).toEqual(['d'])
    })

    it('never lists null as a currency (not EGP, not a blank option)', () => {
      const { store } = setup()
      expect(store.currencies()).toEqual(['EGP', 'USD'])
    })

    it('with only a null-currency restaurant, only the selected currency is listed', () => {
      const { store } = setup({
        getOptions: () => of([opt('e', 'No Currency', { currency: null })])
      })
      expect(store.currencies()).toEqual(['EGP'])
      expect(store.offeredRestaurants()).toEqual([])
    })

    it('changing the currency drops a selected null-currency restaurant', () => {
      const { store } = setup()
      store.selectRestaurants(['a', 'e'])
      store.setCurrency('USD')
      expect(store.restaurantIds()).toEqual([])
    })

    it('changing the currency drops other restaurants and never keeps old figures', () => {
      const { store, calls } = setup()
      store.selectRestaurants(['a', 'd'])
      store.setCurrency('usd')
      expect(store.currency()).toBe('USD')
      expect(store.restaurantIds()).toEqual(['d'])
      expect(store.branchIds()).toEqual([])
      const last = calls.overview[calls.overview.length - 1]
      expect(last.currency).toBe('USD')
      expect(last.restaurantIds).toEqual(['d'])
      store.setCurrency('not a currency')
      expect(store.currency()).toBe('USD')
    })
  })

  describe('periods and refresh', () => {
    it('applies a valid period, rejects an invalid custom range', () => {
      const { store, calls } = setup()
      const before = calls.overview.length
      store.setPeriod({
        preset: 'custom',
        range: { from: '2026-11-10', to: '2026-11-01' }
      })
      expect(store.serverErrorCode()).toBe('SuperAdmin.Range.Invalid')
      expect(store.period().preset).toBe('30d')
      expect(calls.overview).toHaveLength(before)
      store.setPeriod(periodFor('7d'))
      expect(store.serverErrorCode()).toBeNull()
      expect(store.rangeDays()).toBe(7)
      expect(calls.overview).toHaveLength(before + 1)
    })

    it('keeps the old numbers, dimmed, while a new filter loads', () => {
      const pending = new Subject<OverviewResult>()
      let first = true
      const { store } = setup({
        overview: () => {
          if (first) {
            first = false
            return of(overviewOf(3))
          }
          return pending
        }
      })
      store.setPeriod(periodFor('7d'))
      const res = store.overviewRes()
      expect(res.status).toBe('loading')
      expect(res.data).not.toBeNull()
      expect(store.initialLoading()).toBe(false)
      pending.next(overviewOf(9))
      expect(store.overviewRes().status).toBe('ready')
    })

    it('re-reads the Cairo date on refresh', () => {
      jest.useFakeTimers({ doNotFake: ['setTimeout', 'queueMicrotask'] })
      jest.setSystemTime(new Date('2026-11-17T10:00:00Z'))
      const { store, calls } = setup()
      store.setPeriod(periodFor('today'))
      expect(calls.overview[calls.overview.length - 1].from).toBe('2026-11-17')
      jest.setSystemTime(new Date('2026-11-18T10:00:00Z'))
      store.refresh()
      const last = calls.overview[calls.overview.length - 1]
      expect(last.from).toBe('2026-11-18')
      expect(last.to).toBe('2026-11-18')
      expect(store.period().range.from).toBe('2026-11-18')
    })

    it('does not animate or dim a background refresh and keeps data on failure', () => {
      let n = 0
      const { store } = setup({
        overview: () =>
          ++n === 1 ? of(overviewOf(3)) : apiError('Server', 500)
      })
      const before = store.overviewRes()
      store.refresh()
      const after = store.overviewRes()
      expect(after.status).toBe('ready')
      expect(after.data).toBe(before.data)
      expect(after.motion).toBe(before.motion)
      expect(store.refreshing()).toBe(false)
    })

    it('refreshes every 3 minutes, paused while the tab is hidden', () => {
      jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
      const { store, calls } = setup()
      store.startAutoRefresh()
      const base = calls.overview.length
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS)
      expect(calls.overview).toHaveLength(base + 1)
      const visibility = jest
        .spyOn(document, 'visibilityState', 'get')
        .mockReturnValue('hidden')
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS)
      expect(calls.overview).toHaveLength(base + 1)
      visibility.mockReturnValue('visible')
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS)
      expect(calls.overview).toHaveLength(base + 2)
      store.stopAutoRefresh()
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS * 2)
      expect(calls.overview).toHaveLength(base + 2)
      visibility.mockRestore()
    })

    it('stops refreshing when the store is destroyed', () => {
      jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
      const { store, calls } = setup()
      store.startAutoRefresh()
      TestBed.resetTestingModule()
      const base = calls.overview.length
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS * 2)
      expect(calls.overview).toHaveLength(base)
    })
  })

  describe('catch-up on tab return', () => {
    afterEach(() => jest.restoreAllMocks())

    const show = (state: 'visible' | 'hidden'): void => {
      jest.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
      document.dispatchEvent(new Event('visibilitychange'))
    }

    it('refreshes when the tab returns after more than the interval', () => {
      jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
      const { store, calls } = setup()
      store.startAutoRefresh()
      show('hidden')
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS + 1000)
      const base = calls.overview.length
      show('visible')
      expect(calls.overview).toHaveLength(base + 1)
      store.stopAutoRefresh()
    })

    it('does not refresh when the last refresh is recent', () => {
      jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
      const { store, calls } = setup()
      store.startAutoRefresh()
      show('hidden')
      jest.advanceTimersByTime(60_000)
      const base = calls.overview.length
      show('visible')
      expect(calls.overview).toHaveLength(base)
      store.stopAutoRefresh()
    })

    it('stops listening after stopAutoRefresh', () => {
      jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
      const { store, calls } = setup()
      store.startAutoRefresh()
      store.stopAutoRefresh()
      jest.advanceTimersByTime(REFRESH_INTERVAL_MS + 1000)
      const base = calls.overview.length
      show('visible')
      expect(calls.overview).toHaveLength(base)
    })
  })

  describe('refreshing flag', () => {
    it('is reset when a refresh ends through a handled error path', async () => {
      let n = 0
      const { store } = setup({
        overview: () =>
          ++n === 1 ? of(overviewOf(1)) : apiError('SuperAdmin.Range.TooLong')
      })
      await tick()
      store.refresh()
      await tick()
      expect(store.refreshing()).toBe(false)
    })
  })

  describe('per-card errors and retry', () => {
    it('one failing card does not break the others, and retry reloads only it', () => {
      let failOps = true
      const { store, calls } = setup({
        operations: () => (failOps ? apiError('Server', 500) : of(OPERATIONS))
      })
      expect(store.operationsRes()).toMatchObject({
        status: 'error',
        errorCode: 'Server',
        data: null
      })
      expect(store.overviewRes().status).toBe('ready')
      expect(store.heatmapRes().status).toBe('ready')
      failOps = false
      const overviewCalls = calls.overview.length
      store.retry('operations')
      expect(store.operationsRes().status).toBe('ready')
      expect(calls.overview).toHaveLength(overviewCalls)
    })

    it('retry gives a failed card a new motion key', () => {
      let fail = true
      const { store } = setup({
        overview: () => (fail ? apiError('Network', 0) : of(overviewOf(2)))
      })
      const motion = store.overviewRes().motion
      fail = false
      store.retry('overview')
      expect(store.overviewRes().motion).toBeGreaterThan(motion)
    })

    it('reports a generic error code for the cards', () => {
      const { store } = setup({ overview: () => apiError('Server', 500) })
      expect(store.overviewRes().errorCode).toBe('Server')
      expect(store.initialLoading()).toBe(false)
    })
  })

  describe('server error recovery', () => {
    it('restores the last good period on a server range error', async () => {
      let n = 0
      const { store, calls } = setup({
        overview: (q) => {
          n++
          return q.from === addDays(todayInCairo(), -6)
            ? apiError('SuperAdmin.Range.TooLong')
            : of(overviewOf(n))
        }
      })
      const good = store.period()
      store.setPeriod(periodFor('7d'))
      await tick()
      expect(store.period()).toEqual(good)
      expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
      expect(store.overviewRes().status).toBe('ready')
      expect(calls.overview[calls.overview.length - 1].from).toBe(
        good.range.from
      )
    })

    it('drops the branches the server refuses and reloads once', async () => {
      const { store, calls } = setup({
        overview: (q) =>
          q.branchIds.length
            ? apiError('SuperAdmin.Dashboard.BranchNotInRestaurant')
            : of(overviewOf(1))
      })
      store.selectRestaurants(['a'])
      store.setBranchIds(['br1'])
      await tick()
      expect(store.branchIds()).toEqual([])
      expect(calls.overview[calls.overview.length - 1].branchIds).toEqual([])
      expect(store.overviewRes().status).toBe('ready')
    })

    it('drops a restaurant that no longer exists after re-reading the list', async () => {
      let listed = OPTIONS
      const { store } = setup({
        getOptions: () => of(listed),
        overview: (q) =>
          q.restaurantIds.includes('gone')
            ? apiError('Restaurant.NotFound', 404)
            : of(overviewOf(1))
      })
      listed = OPTIONS.filter((o) => o.id !== 'gone')
      store.selectRestaurants(['b', 'gone'])
      await tick()
      expect(store.restaurantIds()).toEqual(['b'])
      expect(store.overviewRes().status).toBe('ready')
    })

    it('shows the error when the mismatch cannot be repaired from the list', async () => {
      const { store } = setup({
        overview: (q) =>
          q.restaurantIds.includes('b')
            ? apiError('SuperAdmin.Dashboard.CurrencyMismatch')
            : of(overviewOf(1))
      })
      store.selectRestaurants(['b'])
      await tick()
      // Options say EGP for 'b': nothing to drop, so no reload loop.
      expect(store.overviewRes().status).toBe('error')
      expect(store.overviewRes().errorCode).toBe(
        'SuperAdmin.Dashboard.CurrencyMismatch'
      )
    })
  })
})
