import { TestBed } from '@angular/core/testing'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { periodFor } from '@shared/models/period'
import { RESTAURANTS_API } from './restaurants-api'
import { RestaurantsApi } from './restaurants-api.types'
import { Financials, Shift } from './restaurant-financials.types'
import { RestaurantFinancialsStore } from './restaurant-financials.store'

const shift = (id: string, sales: number): Shift => ({
  id,
  branchId: 'b1',
  status: 'Closed',
  openedByName: 'Mona',
  openedAt: '2026-11-01T10:00:00+02:00',
  openingCash: 0,
  cashSales: sales,
  nonCashSales: 0
})

const financialsOf = (from: string, to: string): Financials => ({
  from,
  to,
  currency: 'EGP',
  shifts: [shift('s1', 10), shift('s2', 20)],
  expenses: [],
  // deliberately NOT the sum of the rows
  totals: { shiftCount: 1500, totalSales: 99999, expensesTotal: 777 },
  isTruncated: true
})

const err = (code: string, status = 400): Observable<never> =>
  throwError(() => new ApiError({ status, code }))

type Fn = (id: string, from: string, to: string) => Observable<Financials>

function setup(fn?: Fn) {
  const calls: [string, string, string][] = []
  const details = jest.fn()
  const api = {
    getDetails: details,
    getFinancials(id: string, from: string, to: string) {
      calls.push([id, from, to])
      return fn ? fn(id, from, to) : of(financialsOf(from, to))
    }
  } as unknown as RestaurantsApi
  TestBed.configureTestingModule({
    providers: [
      RestaurantFinancialsStore,
      { provide: RESTAURANTS_API, useValue: api }
    ]
  })
  return { store: TestBed.inject(RestaurantFinancialsStore), calls, details }
}

const flush = (): Promise<void> => new Promise((r) => setTimeout(r))

describe('RestaurantFinancialsStore', () => {
  it('loads the default 30d period independently of the details', () => {
    const { store, calls, details } = setup()
    store.load('r1')
    const today = todayInCairo()
    expect(store.period().preset).toBe('30d')
    expect(calls).toEqual([['r1', addDays(today, -29), today]])
    expect(details).not.toHaveBeenCalled()
    expect(store.financials().status).toBe('ready')
  })

  it('takes the totals from the response, never from the rows', () => {
    const { store } = setup()
    store.load('r1')
    expect(store.shifts()).toHaveLength(2)
    expect(store.shiftCount()).toBe(1500)
    expect(store.totalSales()).toBe(99999)
    expect(store.expensesTotal()).toBe(777)
    expect(store.isTruncated()).toBe(true)
  })

  it('reloads only this section when the period changes', () => {
    const { store, calls, details } = setup()
    store.load('r1')
    store.setPeriod(periodFor('7d'))
    expect(calls).toHaveLength(2)
    expect(calls[1][1]).toBe(addDays(todayInCairo(), -6))
    expect(store.period().preset).toBe('7d')
    expect(details).not.toHaveBeenCalled()
  })

  it('fails with its own error and Retry', () => {
    let fail = true
    const { store, calls } = setup((_, f, t) =>
      fail ? err('Unknown', 500) : of(financialsOf(f, t))
    )
    store.load('r1')
    expect(store.failed()).toBe(true)
    expect(store.notFound()).toBe(false)
    fail = false
    store.retry()
    expect(calls).toHaveLength(2)
    expect(store.failed()).toBe(false)
    expect(store.financials().status).toBe('ready')
  })

  it('clears the old totals and rows when a period change fails (non-range)', () => {
    let fail = false
    const { store } = setup((_id, from, to) =>
      fail ? err('Server.Error', 500) : of(financialsOf(from, to))
    )
    store.load('r1')
    expect(store.shifts()).toHaveLength(2)
    fail = true
    store.setPeriod(periodFor('7d'))
    expect(store.failed()).toBe(true)
    expect(store.data()).toBeNull()
    expect(store.shifts()).toEqual([])
    expect(store.totals()).toBeNull()
  })

  it('keeps the previous period on a server Range error', async () => {
    const { store, calls } = setup((_, f, t) =>
      f === '2026-01-01'
        ? err('SuperAdmin.Range.TooLong')
        : of(financialsOf(f, t))
    )
    store.load('r1')
    store.setPeriod(
      periodFor('custom', { from: '2026-01-01', to: '2026-01-05' })
    )
    await flush()
    expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
    expect(store.period().preset).toBe('30d')
    expect(calls).toHaveLength(3)
    expect(store.financials().status).toBe('ready')
  })

  it('rejects an invalid custom range on the client without a call', () => {
    const { store, calls } = setup()
    store.load('r1')
    store.setPeriod({
      preset: 'custom',
      range: { from: '2026-02-05', to: '2026-02-01' }
    })
    expect(store.serverErrorCode()).toMatch(/^SuperAdmin\.Range\./)
    expect(calls).toHaveLength(1)
    expect(store.period().preset).toBe('30d')
  })

  it('exposes notFound for a 404 Restaurant.NotFound', () => {
    const { store } = setup(() => err('Restaurant.NotFound', 404))
    store.load('x')
    expect(store.notFound()).toBe(true)
    expect(store.failed()).toBe(false)
  })
})
