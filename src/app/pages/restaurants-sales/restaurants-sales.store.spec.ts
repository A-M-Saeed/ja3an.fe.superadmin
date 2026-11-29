import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import {
  BranchOption,
  RestaurantOption,
  RestaurantOptionsApi
} from '@core/restaurant-options/restaurant-options-api.types'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { periodFor } from '@shared/models/period'
import { RESTAURANTS_SALES_API } from './restaurants-sales-api'
import {
  RestaurantsSalesApi,
  SalesRequest,
  SalesResult
} from './restaurants-sales-api.types'
import { RestaurantsSalesStore } from './restaurants-sales.store'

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
  opt('a', 'Alpha Grill', { nameAr: 'ألفا', branchCount: 2 }),
  opt('b', 'Beta Cafe', { nameAr: 'إبريق' }),
  opt('c', 'Gamma House', { isActive: false }),
  opt('d', 'Dollar Diner', { currency: 'USD' }),
  opt('e', 'Liberty Burgers', { currency: ' usd ', branchCount: 3 }),
  opt('f', 'Mada', { nameAr: 'مدى' })
]

const resultOf = (n: number, currency = 'EGP'): SalesResult => ({
  currency,
  granularity: 'day',
  labels: ['2026-01-01'],
  series: [
    {
      key: 'k',
      kind: 'restaurant',
      salesPoints: [n],
      netSalesPoints: [n],
      totalSales: n,
      totalNetSales: n
    }
  ],
  averageOf: 0,
  totals: { sales: n, netSales: n, restaurantCount: 1 }
})

const apiError = (code: string, status = 400): Observable<never> =>
  throwError(() => new ApiError({ status, code }))

const tick = (): Promise<void> => new Promise((r) => setTimeout(r))

interface Fakes {
  store: RestaurantsSalesStore
  optionsCalls: number[]
  branchCalls: string[]
  salesCalls: SalesRequest[]
}

function setup(
  over: {
    getSales?: (r: SalesRequest, n: number) => Observable<SalesResult>
    getOptions?: (n: number) => Observable<RestaurantOption[]>
    getBranches?: (id: string) => Observable<BranchOption[]>
  } = {}
): Fakes {
  const optionsCalls: number[] = []
  const branchCalls: string[] = []
  const salesCalls: SalesRequest[] = []
  const optionsApi: RestaurantOptionsApi = {
    getOptions: () => {
      optionsCalls.push(optionsCalls.length)
      return over.getOptions
        ? over.getOptions(optionsCalls.length)
        : of(OPTIONS)
    },
    getBranches: (id) => {
      branchCalls.push(id)
      return over.getBranches
        ? over.getBranches(id)
        : of([{ id: 'br1', nameAr: 'فرع', nameEn: 'Branch' }])
    }
  }
  const salesApi: RestaurantsSalesApi = {
    getSales: (r) => {
      salesCalls.push(r)
      return over.getSales
        ? over.getSales(r, salesCalls.length)
        : of(resultOf(salesCalls.length, r.currency))
    }
  }
  TestBed.configureTestingModule({
    providers: [
      RestaurantsSalesStore,
      { provide: RESTAURANT_OPTIONS_API, useValue: optionsApi },
      { provide: RESTAURANTS_SALES_API, useValue: salesApi }
    ]
  })
  return {
    store: TestBed.inject(RestaurantsSalesStore),
    optionsCalls,
    branchCalls,
    salesCalls
  }
}

describe('RestaurantsSalesStore', () => {
  it('loads the options once and the sales for EGP and the last 30 days', () => {
    const { store, optionsCalls, salesCalls } = setup()
    expect(optionsCalls).toHaveLength(1)
    expect(store.options().status).toBe('ready')
    expect(salesCalls).toHaveLength(1)
    const p = periodFor('30d')
    expect(salesCalls[0]).toEqual({
      from: p.range.from,
      to: p.range.to,
      currency: 'EGP',
      restaurantIds: [],
      branchIds: []
    })
    expect(store.period().preset).toBe('30d')
    expect(store.sales().data?.totals.sales).toBe(1)
  })

  describe('currency and offered restaurants', () => {
    it('derives normalised distinct currencies and offers only the selected one', () => {
      const { store } = setup()
      expect(store.currencies()).toEqual(['EGP', 'USD'])
      expect(store.offeredRestaurants().map((o) => o.id)).toEqual([
        'a',
        'b',
        'c',
        'f'
      ])
      store.setCurrency('USD')
      expect(store.offeredRestaurants().map((o) => o.id)).toEqual(['d', 'e'])
    })

    it('offers inactive restaurants and flags them', () => {
      const { store } = setup()
      const c = store.offeredRestaurants().find((o) => o.id === 'c')
      expect(c?.isActive).toBe(false)
    })

    it('changing the currency drops other-currency restaurants and branches', () => {
      const { store, salesCalls } = setup()
      store.selectRestaurants(['a'])
      store.setBranchIds(['br1'])
      store.setCurrency('USD')
      expect(store.restaurantIds()).toEqual([])
      expect(store.branchIds()).toEqual([])
      expect(salesCalls.at(-1)).toMatchObject({
        currency: 'USD',
        restaurantIds: [],
        branchIds: []
      })
    })

    it('keeps restaurants that already have the new currency', () => {
      const { store } = setup()
      store.selectRestaurants(['a', 'd'])
      store.setCurrency('USD')
      expect(store.restaurantIds()).toEqual(['d'])
    })

    it('never shows the previous currency figures after a switch', async () => {
      const gate = new Subject<SalesResult>()
      const { store } = setup({
        getSales: (r, n) => (n === 1 ? of(resultOf(5)) : gate)
      })
      expect(store.sales().data?.currency).toBe('EGP')
      store.setCurrency('USD')
      expect(store.sales().data).toBeNull()
      gate.next(resultOf(7, 'USD'))
      await tick()
      expect(store.sales().data?.currency).toBe('USD')
    })
  })

  describe('selection and branch filter', () => {
    it('applies the branch filter only for one restaurant with branches', () => {
      const { store, branchCalls } = setup()
      store.selectRestaurants(['b'])
      expect(store.branchFilterApplies()).toBe(false)
      store.selectRestaurants(['a'])
      expect(store.branchFilterApplies()).toBe(true)
      expect(branchCalls).toEqual(['a'])
      expect(store.branches().data).toHaveLength(1)
      store.selectRestaurants(['a', 'b'])
      expect(store.branchFilterApplies()).toBe(false)
      expect(store.branches().data).toBeNull()
    })

    it('clears branch picks when the selection changes', () => {
      const { store, salesCalls } = setup()
      store.selectRestaurants(['a'])
      store.setBranchIds(['br1'])
      expect(salesCalls.at(-1)?.branchIds).toEqual(['br1'])
      store.selectRestaurants(['a', 'b'])
      expect(store.branchIds()).toEqual([])
      expect(salesCalls.at(-1)?.branchIds).toEqual([])
    })

    it('ignores branch picks while the filter does not apply', () => {
      const { store, salesCalls } = setup()
      store.selectRestaurants(['b'])
      const before = salesCalls.length
      store.setBranchIds(['x'])
      expect(store.branchIds()).toEqual([])
      expect(salesCalls).toHaveLength(before)
    })

    it('the same selected ids feed search picks and the filter (no duplicates)', () => {
      const { store } = setup()
      store.selectRestaurants(['a', 'b', 'a'])
      expect(store.restaurantIds()).toEqual(['a', 'b'])
    })
  })

  describe('client-side search', () => {
    it('matches Arabic with alef and ya variants and English', () => {
      const { store } = setup()
      store.setSearchText('ابريق')
      expect(store.suggestions().map((o) => o.id)).toEqual(['b'])
      store.setSearchText('الفا')
      expect(store.suggestions().map((o) => o.id)).toEqual(['a'])
      store.setSearchText('مدي')
      expect(store.suggestions().map((o) => o.id)).toEqual(['f'])
      store.setSearchText('GAMMA')
      expect(store.suggestions().map((o) => o.id)).toEqual(['c'])
    })

    it('a whitespace-only query means no suggestions and no empty state', () => {
      const { store } = setup()
      store.setSearchText('   ')
      expect(store.searchText()).toBe('')
      expect(store.suggestions()).toEqual([])
      expect(store.noSuggestions()).toBe(false)
    })

    it('flags a query without match', () => {
      const { store } = setup()
      store.setSearchText('zzz')
      expect(store.suggestions()).toEqual([])
      expect(store.noSuggestions()).toBe(true)
    })

    it('searches only the selected currency', () => {
      const { store } = setup()
      store.setSearchText('dollar')
      expect(store.suggestions()).toEqual([])
      store.setCurrency('USD')
      store.setSearchText('dollar')
      expect(store.suggestions().map((o) => o.id)).toEqual(['d'])
    })

    it('makes no request per keystroke', () => {
      const { store, optionsCalls, branchCalls, salesCalls } = setup()
      const sales = salesCalls.length
      for (const q of ['g', 'ga', 'gam', 'gamm', 'gamma', '  ']) {
        store.setSearchText(q)
      }
      expect(optionsCalls).toHaveLength(1)
      expect(branchCalls).toHaveLength(0)
      expect(salesCalls).toHaveLength(sales)
    })
  })

  describe('sales resource', () => {
    it('cancels a stale response when the request changes', async () => {
      const gates: Subject<SalesResult>[] = []
      const { store } = setup({
        getSales: () => {
          const s = new Subject<SalesResult>()
          gates.push(s)
          return s
        }
      })
      store.selectRestaurants(['b'])
      expect(gates).toHaveLength(2)
      expect(gates[0].observed).toBe(false)
      gates[1].next(resultOf(2))
      await tick()
      expect(store.sales().data?.totals.sales).toBe(2)
    })

    it('one failure fails charts and totals together and Retry reloads', async () => {
      let fail = true
      const { store } = setup({
        getSales: () => (fail ? apiError('Server', 500) : of(resultOf(3)))
      })
      expect(store.sales().status).toBe('error')
      expect(store.sales().errorCode).toBe('Server')
      expect(store.options().status).toBe('ready')
      fail = false
      store.retrySales()
      expect(store.sales().data?.totals.sales).toBe(3)
    })

    it('keeps the restaurant list independent from the sales call', () => {
      const { store } = setup({
        getOptions: () => apiError('Server', 500)
      })
      expect(store.options().status).toBe('error')
      expect(store.sales().status).toBe('ready')
    })

    it('retrying the list reloads only the options', () => {
      let fail = true
      const { store, optionsCalls, salesCalls } = setup({
        getOptions: () => (fail ? apiError('Server', 500) : of(OPTIONS))
      })
      const sales = salesCalls.length
      fail = false
      store.retryOptions()
      expect(optionsCalls).toHaveLength(2)
      expect(store.options().data).toHaveLength(OPTIONS.length)
      expect(salesCalls).toHaveLength(sales)
    })

    it('keeps the series exactly as received', () => {
      const r = resultOf(1)
      r.series.push({
        key: 'avg',
        kind: 'average',
        salesPoints: [4],
        netSalesPoints: [-2],
        totalSales: 4,
        totalNetSales: -2
      })
      r.totals = { sales: 99, netSales: 88, restaurantCount: 7 }
      const { store } = setup({ getSales: () => of(r) })
      expect(store.sales().data).toBe(r)
    })
  })

  describe('server error reactions', () => {
    it.each([
      'SuperAdmin.Dashboard.BranchNotInRestaurant',
      'SuperAdmin.Dashboard.BranchesRequireSingleRestaurant'
    ])('%s clears the branch picks and reloads', async (code) => {
      let failOnce = false
      const { store, salesCalls } = setup({
        getSales: (r) =>
          failOnce && r.branchIds.length > 0 ? apiError(code) : of(resultOf(1))
      })
      store.selectRestaurants(['a'])
      failOnce = true
      store.setBranchIds(['br1'])
      await tick()
      expect(store.branchIds()).toEqual([])
      expect(salesCalls.at(-1)?.branchIds).toEqual([])
      expect(store.sales().status).toBe('ready')
    })

    it('a branch error without picks goes to the charts', () => {
      const { store } = setup({
        getSales: () => apiError('SuperAdmin.Dashboard.BranchNotInRestaurant')
      })
      expect(store.sales().status).toBe('error')
    })

    it('Restaurant.NotFound drops the missing id and reloads', async () => {
      let list = OPTIONS
      const { store, salesCalls } = setup({
        getOptions: () => of(list),
        getSales: (r) =>
          r.restaurantIds.includes('b')
            ? apiError('Restaurant.NotFound', 404)
            : of(resultOf(1))
      })
      store.selectRestaurants(['a'])
      list = OPTIONS.filter((o) => o.id !== 'b')
      store.selectRestaurants(['a', 'b'])
      await tick()
      await tick()
      expect(store.restaurantIds()).toEqual(['a'])
      expect(salesCalls.at(-1)?.restaurantIds).toEqual(['a'])
      expect(store.sales().status).toBe('ready')
      expect(store.options().data?.some((o) => o.id === 'b')).toBe(false)
    })

    it('Restaurant.NotFound with every id still listed surfaces the error', async () => {
      const { store } = setup({
        getSales: (r) =>
          r.restaurantIds.length
            ? apiError('Restaurant.NotFound', 404)
            : of(resultOf(1))
      })
      store.selectRestaurants(['a'])
      await tick()
      await tick()
      expect(store.restaurantIds()).toEqual(['a'])
      expect(store.sales().status).toBe('error')
      expect(store.sales().errorCode).toBe('Restaurant.NotFound')
    })

    it('CurrencyMismatch drops restaurants whose Options currency differs', async () => {
      const { store, salesCalls } = setup({
        getSales: (r) =>
          r.restaurantIds.includes('d')
            ? apiError('SuperAdmin.Dashboard.CurrencyMismatch')
            : of(resultOf(1))
      })
      store.selectRestaurants(['a', 'd'])
      await tick()
      expect(store.restaurantIds()).toEqual(['a'])
      expect(salesCalls.at(-1)?.restaurantIds).toEqual(['a'])
      expect(store.sales().status).toBe('ready')
    })

    it('CurrencyMismatch with nothing to drop surfaces the error', () => {
      const { store } = setup({
        getSales: () => apiError('SuperAdmin.Dashboard.CurrencyMismatch')
      })
      expect(store.sales().errorCode).toBe(
        'SuperAdmin.Dashboard.CurrencyMismatch'
      )
    })
  })

  describe('period', () => {
    it('a server range error keeps the previous period and shows its code', async () => {
      const today = todayInCairo()
      const next = {
        preset: 'custom' as const,
        range: { from: addDays(today, -10), to: today }
      }
      const { store } = setup({
        getSales: (r) =>
          r.from === next.range.from
            ? apiError('SuperAdmin.Range.TooLong')
            : of(resultOf(1))
      })
      const before = store.period()
      store.setPeriod(next)
      await tick()
      expect(store.period()).toEqual(before)
      expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
      expect(store.sales().status).toBe('ready')
    })

    it('an invalid custom range never replaces the applied period', () => {
      const { store, salesCalls } = setup()
      const before = store.period()
      const n = salesCalls.length
      store.setPeriod({
        preset: 'custom',
        range: { from: '2026-02-02', to: '2026-02-01' }
      })
      expect(store.period()).toEqual(before)
      expect(store.serverErrorCode()).toBe('SuperAdmin.Range.Invalid')
      expect(salesCalls).toHaveLength(n)
    })

    it('Today requests a single day', () => {
      const { store, salesCalls } = setup()
      store.setPeriod(periodFor('today'))
      const last = salesCalls.at(-1)!
      expect(last.from).toBe(last.to)
    })
  })

  describe('review fixes', () => {
    it('stays loading while NotFound re-reads the list', async () => {
      const relist = new Subject<RestaurantOption[]>()
      const { store } = setup({
        getOptions: (n) => (n === 1 ? of(OPTIONS) : relist),
        getSales: (r) =>
          r.restaurantIds.includes('b')
            ? apiError('Restaurant.NotFound', 404)
            : of(resultOf(1))
      })
      store.selectRestaurants(['a', 'b'])
      await tick()
      await tick()
      expect(store.sales().status).toBe('loading')
      relist.next(OPTIONS.filter((o) => o.id !== 'b'))
      await tick()
      await tick()
      expect(store.sales().status).toBe('ready')
      expect(store.restaurantIds()).toEqual(['a'])
    })

    it('a late branches response after the selection stopped qualifying is dropped', () => {
      const late = new Subject<BranchOption[]>()
      const { store } = setup({ getBranches: () => late })
      store.selectRestaurants(['a'])
      expect(store.branches().status).toBe('loading')
      store.selectRestaurants(['b'])
      late.next([{ id: 'br1', nameAr: 'فرع', nameEn: 'Branch' }])
      expect(store.branches().status).toBe('idle')
      expect(store.branches().data).toBeNull()
    })

    it('leaves invalid currency codes out of the currency list', () => {
      const { store } = setup({
        getOptions: () =>
          of([
            opt('x', 'X', { currency: 'x1' }),
            opt('y', 'Y', { currency: '' }),
            opt('z', 'Z', { currency: 'sar' })
          ])
      })
      expect(store.currencies()).toEqual(['EGP', 'SAR'])
    })

    it('the restaurant list Retry also re-runs a failed sales call', () => {
      let failSales = true
      const { store, salesCalls } = setup({
        getSales: () => (failSales ? apiError('Server', 500) : of(resultOf(1)))
      })
      expect(store.sales().status).toBe('error')
      failSales = false
      store.retryOptions()
      expect(salesCalls).toHaveLength(2)
      expect(store.sales().status).toBe('ready')
    })

    it('sorts the filter list by the active language name', () => {
      const { store } = setup({
        getOptions: () =>
          of([
            opt('1', 'Zed', { nameAr: 'أ' }),
            opt('2', 'Abe', { nameAr: 'ب' }),
            opt('3', 'Mid', { nameAr: null })
          ])
      })
      const transloco = TestBed.inject(TranslocoService)
      transloco.setActiveLang('en')
      expect(store.offeredRestaurants().map((o) => o.id)).toEqual([
        '2',
        '3',
        '1'
      ])
      transloco.setActiveLang('ar')
      expect(store.offeredRestaurants().map((o) => o.id)).toEqual([
        '1',
        '2',
        '3'
      ])
    })
  })
})
