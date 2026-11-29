import { TestBed } from '@angular/core/testing'
import { NEVER, Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import {
  RestaurantOption,
  RestaurantOptionsApi
} from '@core/restaurant-options/restaurant-options-api.types'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { periodFor } from '@shared/models/period'
import { USERS_API } from './users-api'
import {
  PlanSummary,
  SignUpSeries,
  UsersApi,
  UsersPage,
  UsersQuery,
  UsersSummary
} from './users-api.types'
import { UsersStore } from './users.store'

const summaryOf = (n: number): UsersSummary => ({
  from: '2026-01-01',
  to: '2026-01-02',
  counts: {
    customerAccounts: n,
    restaurantOwners: n,
    restaurantStaff: n,
    platformUsers: n
  },
  newSignUps: n
})

const signUpsOf = (n: number): SignUpSeries => ({
  granularity: 'day',
  points: [{ date: '2026-01-01', count: n }]
})

const plan: PlanSummary = {
  paidRestaurantUsers: 2,
  freeRestaurantUsers: 1,
  asOf: '2026-11-28T10:00:00+02:00'
}

const pageOf = (n: number, query?: UsersQuery): UsersPage => ({
  items: [
    {
      id: `u${n}`,
      name: 'Mona',
      email: 'm@x.com',
      roles: ['RestaurantManager'],
      isBlocked: false
    }
  ],
  pageNumber: query?.pageNumber ?? 1,
  pageSize: query?.pageSize ?? 20,
  totalCount: 40
})

const options: RestaurantOption[] = [
  {
    id: 'r1',
    nameAr: 'a',
    nameEn: 'A',
    isActive: true,
    currency: 'EGP',
    branchCount: 0
  },
  {
    id: 'r2',
    nameAr: 'b',
    nameEn: 'B',
    isActive: false,
    currency: 'EGP',
    branchCount: 0
  }
]

const apiError = (code: string, status = 400): Observable<never> =>
  throwError(() => new ApiError({ status, code }))

interface FakeApi extends UsersApi {
  summaryCalls: [string, string][]
  signUpsCalls: [string, string][]
  planCalls: number
  searchCalls: UsersQuery[]
  optionsCalls: number
}

function setup(over: Partial<UsersApi> = {}, optionsFail = false) {
  const api: FakeApi = {
    summaryCalls: [],
    signUpsCalls: [],
    planCalls: 0,
    searchCalls: [],
    optionsCalls: 0,
    getSummary(from, to) {
      api.summaryCalls.push([from, to])
      return over.getSummary ? over.getSummary(from, to) : of(summaryOf(1))
    },
    getSignUps(from, to) {
      api.signUpsCalls.push([from, to])
      return over.getSignUps ? over.getSignUps(from, to) : of(signUpsOf(1))
    },
    getPlanSummary() {
      api.planCalls++
      return over.getPlanSummary ? over.getPlanSummary() : of(plan)
    },
    search(query) {
      api.searchCalls.push(query)
      return over.search ? over.search(query) : of(pageOf(1, query))
    }
  }
  const optionsApi: RestaurantOptionsApi = {
    getOptions() {
      api.optionsCalls++
      return optionsFail ? apiError('Unknown', 500) : of(options)
    },
    getBranches: () => of([])
  }
  TestBed.configureTestingModule({
    providers: [
      UsersStore,
      { provide: USERS_API, useValue: api },
      { provide: RESTAURANT_OPTIONS_API, useValue: optionsApi }
    ]
  })
  return { store: TestBed.inject(UsersStore), api }
}

const flush = (): Promise<void> => new Promise((r) => setTimeout(r))

describe('UsersStore', () => {
  afterEach(() => jest.useRealTimers())

  const fakeTimers = (): void => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
  }

  describe('creation', () => {
    it('loads every card, the table and the options with 30d and page size 20', () => {
      const { store, api } = setup()
      const today = todayInCairo()
      expect(store.period().preset).toBe('30d')
      expect(api.summaryCalls).toEqual([[addDays(today, -29), today]])
      expect(api.signUpsCalls).toEqual(api.summaryCalls)
      expect(api.planCalls).toBe(1)
      expect(api.searchCalls).toEqual([{ pageNumber: 1, pageSize: 20 }])
      expect(store.summary().status).toBe('ready')
      expect(store.signUps().status).toBe('ready')
      expect(store.planSummary().data).toEqual(plan)
      expect(store.table().status).toBe('ready')
      expect(store.options().data).toEqual(options)
      expect(store.pageSize()).toBe(20)
      expect(store.pageNumber()).toBe(1)
    })

    it('lists every restaurant in Options, inactive included', () => {
      const { store } = setup()
      expect(store.options().data?.some((o) => !o.isActive)).toBe(true)
    })

    it('gives the restaurant options their own error and Retry', () => {
      const { store, api } = setup({}, true)
      expect(store.options().status).toBe('error')
      expect(store.table().status).toBe('ready')
      store.retryOptions()
      expect(api.optionsCalls).toBe(2)
    })
  })

  describe('independent PlanSummary (SC-017)', () => {
    it('a PlanSummary that never resolves leaves everything else ready', () => {
      const { store } = setup({ getPlanSummary: () => NEVER })
      expect(store.planSummary().status).toBe('loading')
      expect(store.summary().status).toBe('ready')
      expect(store.signUps().status).toBe('ready')
      expect(store.table().status).toBe('ready')
      store.setPeriod(periodFor('7d'))
      store.setUserType('RestaurantOwner')
      expect(store.summary().status).toBe('ready')
      expect(store.signUps().status).toBe('ready')
      expect(store.table().status).toBe('ready')
      expect(store.planSummary().status).toBe('loading')
    })

    it('a failing PlanSummary leaves everything else ready', () => {
      const { store } = setup({ getPlanSummary: () => apiError('X', 500) })
      expect(store.planSummary().status).toBe('error')
      expect(store.planSummary().errorCode).toBe('X')
      expect(store.summary().status).toBe('ready')
      expect(store.signUps().status).toBe('ready')
      expect(store.table().status).toBe('ready')
    })

    it('has its own Retry that reloads only the card', () => {
      let fail = true
      const { store, api } = setup({
        getPlanSummary: () => (fail ? apiError('X', 500) : of(plan))
      })
      const before = {
        summary: api.summaryCalls.length,
        signUps: api.signUpsCalls.length,
        search: api.searchCalls.length
      }
      fail = false
      store.retryPlanSummary()
      expect(store.planSummary().status).toBe('ready')
      expect(api.planCalls).toBe(2)
      expect(api.summaryCalls).toHaveLength(before.summary)
      expect(api.signUpsCalls).toHaveLength(before.signUps)
      expect(api.searchCalls).toHaveLength(before.search)
    })

    it('a period change does not reload PlanSummary', () => {
      const { store, api } = setup()
      store.setPeriod(periodFor('7d'))
      expect(api.planCalls).toBe(1)
      expect(api.summaryCalls).toHaveLength(2)
      expect(api.signUpsCalls).toHaveLength(2)
    })

    it('a table plan filter waits only the table', () => {
      const slow = new Subject<UsersPage>()
      const { store } = setup({
        search: (q) => (q.plan ? slow : of(pageOf(1, q)))
      })
      store.setPlan('paid')
      expect(store.table().status).toBe('loading')
      expect(store.tableReloading()).toBe(true)
      expect(store.rows()).toHaveLength(1)
      expect(store.summary().status).toBe('ready')
      expect(store.signUps().status).toBe('ready')
      expect(store.planSummary().status).toBe('ready')
      slow.next(pageOf(2))
      expect(store.table().status).toBe('ready')
      expect(store.tableReloading()).toBe(false)
    })
  })

  describe('period', () => {
    it('reloads the figures and the chart for a new period', () => {
      const { store, api } = setup()
      store.setPeriod(periodFor('today'))
      const today = todayInCairo()
      expect(api.summaryCalls.at(-1)).toEqual([today, today])
      expect(api.signUpsCalls.at(-1)).toEqual([today, today])
      expect(store.period().preset).toBe('today')
    })

    it('a failing figures call does not fail the chart', () => {
      const { store } = setup({ getSummary: () => apiError('X', 500) })
      expect(store.summary().status).toBe('error')
      expect(store.signUps().status).toBe('ready')
    })

    it('a server Range error keeps the previous period', async () => {
      const today = todayInCairo()
      const rejected = { from: addDays(today, -40), to: today }
      const { store } = setup({
        getSummary: (from) =>
          from === rejected.from
            ? apiError('SuperAdmin.Range.TooLong')
            : of(summaryOf(1)),
        getSignUps: (from) =>
          from === rejected.from
            ? apiError('SuperAdmin.Range.TooLong')
            : of(signUpsOf(1))
      })
      const before = store.period()
      store.setPeriod({ preset: 'custom', range: rejected })
      await flush()
      expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
      expect(store.period().range).toEqual(before.range)
      expect(store.summary().status).toBe('ready')
      expect(store.signUps().status).toBe('ready')
    })

    it('an invalid custom range is rejected client side without a call', () => {
      const { store, api } = setup()
      const calls = api.summaryCalls.length
      store.setPeriod({
        preset: 'custom',
        range: { from: addDays(todayInCairo(), 1), to: todayInCairo() }
      })
      expect(store.serverErrorCode()).toMatch(/^SuperAdmin\.Range\./)
      expect(api.summaryCalls).toHaveLength(calls)
    })
  })

  describe('search', () => {
    it('applies the text after 400 ms, trimmed, and resets to page 1', () => {
      fakeTimers()
      const { store, api } = setup()
      store.setPage(3)
      const calls = api.searchCalls.length
      store.setSearchText('  mo')
      jest.advanceTimersByTime(399)
      expect(api.searchCalls).toHaveLength(calls)
      jest.advanceTimersByTime(1)
      expect(api.searchCalls).toHaveLength(calls + 1)
      expect(api.searchCalls.at(-1)).toEqual({
        q: 'mo',
        pageNumber: 1,
        pageSize: 20
      })
      expect(store.pageNumber()).toBe(1)
    })

    it('debounces: only the last of several keystrokes is sent', () => {
      fakeTimers()
      const { store, api } = setup()
      const calls = api.searchCalls.length
      store.setSearchText('m')
      jest.advanceTimersByTime(200)
      store.setSearchText('mo')
      jest.advanceTimersByTime(200)
      store.setSearchText('mon')
      jest.advanceTimersByTime(400)
      expect(api.searchCalls).toHaveLength(calls + 1)
      expect(api.searchCalls.at(-1)?.q).toBe('mon')
    })

    it('a whitespace-only text is no filter and sends nothing', () => {
      fakeTimers()
      const { store, api } = setup()
      const calls = api.searchCalls.length
      store.setSearchText('    ')
      jest.advanceTimersByTime(400)
      expect(api.searchCalls).toHaveLength(calls)
      expect(store.query().q).toBeUndefined()
    })

    it('the same trimmed text twice does not reload', () => {
      fakeTimers()
      const { store, api } = setup()
      store.setSearchText('mona')
      jest.advanceTimersByTime(400)
      const calls = api.searchCalls.length
      store.setSearchText(' mona ')
      jest.advanceTimersByTime(400)
      expect(api.searchCalls).toHaveLength(calls)
    })

    it('clearing the text removes the filter', () => {
      fakeTimers()
      const { store, api } = setup()
      store.setSearchText('mona')
      jest.advanceTimersByTime(400)
      store.setSearchText('')
      jest.advanceTimersByTime(400)
      expect(api.searchCalls.at(-1)).toEqual({ pageNumber: 1, pageSize: 20 })
    })

    it('limits the text to 100 characters', () => {
      fakeTimers()
      const { store, api } = setup()
      store.setSearchText('a'.repeat(150))
      jest.advanceTimersByTime(400)
      expect(store.searchText()).toHaveLength(100)
      expect(api.searchCalls.at(-1)?.q).toHaveLength(100)
    })

    it('does not fire after the store is destroyed', () => {
      fakeTimers()
      const { store, api } = setup()
      const calls = api.searchCalls.length
      store.setSearchText('mona')
      TestBed.resetTestingModule()
      jest.advanceTimersByTime(400)
      expect(api.searchCalls).toHaveLength(calls)
    })
  })

  describe('filters', () => {
    it('apply immediately, combine and reset to page 1', () => {
      const { store, api } = setup()
      store.setPage(4)
      store.setUserType('RestaurantStaff')
      store.setRoles(['RestaurantHR', 'BranchManager'])
      store.setRestaurantId('r1')
      store.setIsBlocked(true)
      expect(api.searchCalls.at(-1)).toEqual({
        userType: 'RestaurantStaff',
        roles: ['RestaurantHR', 'BranchManager'],
        restaurantId: 'r1',
        isBlocked: true,
        pageNumber: 1,
        pageSize: 20
      })
      expect(store.hasFilters()).toBe(true)
    })

    it('the date range applies only when both ends are chosen', () => {
      const { store, api } = setup()
      const calls = api.searchCalls.length
      store.setSignedUpRange('2026-10-01', null)
      expect(api.searchCalls).toHaveLength(calls)
      store.setSignedUpRange('2026-10-01', '2026-10-31')
      expect(api.searchCalls.at(-1)).toMatchObject({
        signedUpFrom: '2026-10-01',
        signedUpTo: '2026-10-31'
      })
      store.setSignedUpRange(null, null)
      expect(api.searchCalls.at(-1)?.signedUpFrom).toBeUndefined()
    })

    it('sends the plan filter', () => {
      const { store, api } = setup()
      store.setPlan('free')
      expect(api.searchCalls.at(-1)?.plan).toBe('free')
    })

    it('clearAll resets filters, text and page, keeps the page size', () => {
      fakeTimers()
      const { store, api } = setup()
      store.setPageSize(50)
      store.setSearchText('mona')
      jest.advanceTimersByTime(400)
      store.setUserType('PlatformUser')
      store.setPlan('paid')
      store.setSignedUpRange('2026-10-01', '2026-10-31')
      store.clearAll()
      expect(api.searchCalls.at(-1)).toEqual({ pageNumber: 1, pageSize: 50 })
      expect(store.searchText()).toBe('')
      expect(store.hasFilters()).toBe(false)
      expect(store.signedUpFrom()).toBeNull()
    })

    it('clearAll cancels a pending debounced text', () => {
      fakeTimers()
      const { store, api } = setup()
      store.setSearchText('mona')
      store.clearAll()
      const calls = api.searchCalls.length
      jest.advanceTimersByTime(400)
      expect(api.searchCalls).toHaveLength(calls)
    })

    it('a change cancels the call in flight', () => {
      let unsubscribed = 0
      const { store } = setup({
        search: (q) =>
          q.userType
            ? new Observable<UsersPage>(() => () => unsubscribed++)
            : of(pageOf(1, q))
      })
      store.setUserType('RestaurantOwner')
      expect(unsubscribed).toBe(0)
      store.setUserType('PlatformUser')
      expect(unsubscribed).toBe(1)
      store.setUserType(null)
      expect(unsubscribed).toBe(2)
      expect(store.table().status).toBe('ready')
    })

    it('a late reply of a cancelled call never replaces the newer rows', () => {
      const first = new Subject<UsersPage>()
      const { store } = setup({
        search: (q) =>
          q.userType === 'RestaurantOwner' ? first : of(pageOf(9, q))
      })
      store.setUserType('RestaurantOwner')
      store.setUserType(null)
      expect(store.rows()[0].id).toBe('u9')
    })
  })

  describe('paging', () => {
    it('defaults to 20 and accepts only 10, 20 and 50', () => {
      const { store, api } = setup()
      expect(store.pageSize()).toBe(20)
      store.setPageSize(7)
      expect(store.pageSize()).toBe(20)
      store.setPage(3)
      store.setPageSize(50)
      expect(store.pageSize()).toBe(50)
      expect(store.pageNumber()).toBe(1)
      expect(api.searchCalls.at(-1)).toEqual({ pageNumber: 1, pageSize: 50 })
    })

    it('moves to another page without touching the filters', () => {
      const { store, api } = setup()
      store.setUserType('RestaurantOwner')
      store.setPage(2)
      expect(api.searchCalls.at(-1)).toMatchObject({
        userType: 'RestaurantOwner',
        pageNumber: 2
      })
    })
  })

  describe('server errors of the table', () => {
    it('InvalidUserType resets the user type filter and reloads', async () => {
      const { store, api } = setup({
        search: (q) =>
          q.userType
            ? apiError('SuperAdmin.Users.InvalidUserType')
            : of(pageOf(1))
      })
      store.setUserType('RestaurantOwner')
      await flush()
      expect(store.userType()).toBeNull()
      expect(api.searchCalls.at(-1)?.userType).toBeUndefined()
      expect(store.table().status).toBe('ready')
    })

    it('a Range error on the dates keeps the previous applied range', async () => {
      const { store, api } = setup({
        search: (q) =>
          q.signedUpTo === '2099-01-01'
            ? apiError('SuperAdmin.Range.FutureDate')
            : of(pageOf(1, q))
      })
      store.setSignedUpRange('2026-10-01', '2026-10-31')
      store.setSignedUpRange('2026-10-01', '2099-01-01')
      await flush()
      expect(store.dateErrorCode()).toBe('SuperAdmin.Range.FutureDate')
      expect(store.signedUpFrom()).toBe('2026-10-01')
      expect(store.signedUpTo()).toBe('2026-10-31')
      expect(api.searchCalls.at(-1)).toMatchObject({
        signedUpTo: '2026-10-31'
      })
      expect(store.table().status).toBe('ready')
      store.setSignedUpRange(null, null)
      expect(store.dateErrorCode()).toBeNull()
    })

    it('a Range error with no earlier range clears the dates', async () => {
      const { store } = setup({
        search: (q) =>
          q.signedUpFrom ? apiError('SuperAdmin.Range.Invalid') : of(pageOf(1))
      })
      store.setSignedUpRange('2026-10-31', '2026-10-01')
      await flush()
      expect(store.signedUpFrom()).toBeNull()
      expect(store.dateErrorCode()).toBe('SuperAdmin.Range.Invalid')
      expect(store.table().status).toBe('ready')
    })

    it('a 404 Restaurant.NotFound clears the restaurant filter and reloads', async () => {
      const { store, api } = setup({
        search: (q) =>
          q.restaurantId ? apiError('Restaurant.NotFound', 404) : of(pageOf(1))
      })
      store.setRestaurantId('gone')
      await flush()
      expect(store.restaurantId()).toBeNull()
      expect(api.searchCalls.at(-1)?.restaurantId).toBeUndefined()
      expect(store.table().status).toBe('ready')
    })

    it('any other error fails the table only and Retry reloads it', () => {
      let fail = true
      const { store, api } = setup({
        search: () => (fail ? apiError('X', 500) : of(pageOf(1)))
      })
      expect(store.table().status).toBe('error')
      expect(store.table().errorCode).toBe('X')
      expect(store.summary().status).toBe('ready')
      expect(store.planSummary().status).toBe('ready')
      fail = false
      const calls = api.planCalls
      store.retryTable()
      expect(store.table().status).toBe('ready')
      expect(api.planCalls).toBe(calls)
    })

    it('a failed reload after a filter change drops the stale unfiltered rows', () => {
      let fail = false
      const { store } = setup({
        search: (q) => (fail ? apiError('X', 500) : of(pageOf(1, q)))
      })
      expect(store.rows()).toHaveLength(1)
      fail = true
      store.setPlan('paid')
      expect(store.table().status).toBe('error')
      expect(store.table().data).toBeNull()
      expect(store.rows()).toEqual([])
      expect(store.tableReloading()).toBe(false)
      fail = false
      store.retryTable()
      expect(store.table().status).toBe('ready')
      expect(store.rows()).toHaveLength(1)
    })

    it('a repeated InvalidUserType with no filter set is shown as an error', () => {
      const { store } = setup({
        search: () => apiError('SuperAdmin.Users.InvalidUserType')
      })
      expect(store.table().status).toBe('error')
    })
  })

  describe('shape', () => {
    it('never sends nor exposes a sort', () => {
      const { store, api } = setup()
      store.setUserType('RestaurantOwner')
      store.setPage(2)
      store.clearAll()
      for (const q of api.searchCalls) {
        expect(q).not.toHaveProperty('sortBy')
        expect(q).not.toHaveProperty('sortDir')
      }
      expect(Object.keys(store).some((k) => /sort/i.test(k))).toBe(false)
      expect(store.query()).not.toHaveProperty('sortBy')
    })

    it('holds only owner, staff and platform rows, never a customer', () => {
      const { store } = setup()
      store.setUserType('RestaurantOwner')
      expect(JSON.stringify(store.table())).not.toMatch(/customer/i)
      expect(store.query().userType).not.toBe('Customer')
    })
  })
})
