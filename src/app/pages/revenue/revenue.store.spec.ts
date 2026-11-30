import { TestBed } from '@angular/core/testing'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { periodFor } from '@shared/models/period'
import { REVENUE_API } from './revenue-api'
import {
  RevenueApi,
  RevenueDataQuality,
  RevenueQuery,
  RevenueSeries,
  RevenueSummary
} from './revenue-api.types'
import { RevenueStore } from './revenue.store'

const summaryOf = (n: number): RevenueSummary => ({
  from: '2026-01-01',
  to: '2026-01-02',
  currency: 'EGP',
  totalInclVat: n,
  totalExclVat: n,
  vatAmount: 0,
  payingRestaurants: 1,
  failedPaymentAttempts: 0,
  failedAttempts: {
    total: 0,
    byReason: [],
    byRail: [],
    retried: 0,
    topRestaurants: []
  }
})

const qualityOf = (count: number): RevenueDataQuality => ({
  from: '2026-01-01',
  to: '2026-01-02',
  currency: 'EGP',
  checks: [
    { code: 'taxMismatch', count, amountAffected: count, scope: 'period' }
  ]
})

const seriesOf = (n: number): RevenueSeries => ({
  granularity: 'day',
  currency: 'EGP',
  points: [
    {
      date: '2026-01-01',
      inclVat: n,
      exclVat: n,
      byPaymentType: { newSubscription: n, renewal: 0, planChange: 0, addOn: 0 }
    }
  ],
  paymentTypeTotals: { newSubscription: n, renewal: 0, planChange: 0, addOn: 0 }
})

const apiError = (code: string, status = 500): Observable<never> =>
  throwError(() => new ApiError({ status, code }))

interface FakeApi extends RevenueApi {
  summaryCalls: RevenueQuery[]
  seriesCalls: RevenueQuery[]
  qualityCalls: RevenueQuery[]
}

function setup(over: Partial<RevenueApi> = {}): {
  store: RevenueStore
  api: FakeApi
} {
  const api: FakeApi = {
    summaryCalls: [],
    seriesCalls: [],
    qualityCalls: [],
    getSummary(q) {
      api.summaryCalls.push(q)
      return over.getSummary ? over.getSummary(q) : of(summaryOf(1))
    },
    getSeries(q) {
      api.seriesCalls.push(q)
      return over.getSeries ? over.getSeries(q) : of(seriesOf(1))
    },
    getDataQuality(q) {
      api.qualityCalls.push(q)
      return over.getDataQuality ? over.getDataQuality(q) : of(qualityOf(0))
    },
    getDataQualityItems(code, q) {
      return over.getDataQualityItems
        ? over.getDataQualityItems(code, q)
        : of({ items: [], pageNumber: 1, pageSize: 10, totalCount: 0 })
    }
  }
  TestBed.configureTestingModule({
    providers: [RevenueStore, { provide: REVENUE_API, useValue: api }]
  })
  return { store: TestBed.inject(RevenueStore), api }
}

const flush = (): Promise<void> => new Promise((r) => setTimeout(r))

describe('RevenueStore', () => {
  it('loads the summary and the series for Last 30 days on creation', () => {
    const { store, api } = setup()
    const today = todayInCairo()
    expect(store.period().preset).toBe('30d')
    expect(api.summaryCalls).toEqual([{ from: addDays(today, -29), to: today }])
    expect(api.seriesCalls).toEqual(api.summaryCalls)
    expect(store.summary().status).toBe('ready')
    expect(store.series().data?.points).toHaveLength(1)
  })

  it('cancels the in-flight load when the period changes', () => {
    const first = new Subject<RevenueSummary>()
    let subscribed = 0
    let unsubscribed = 0
    const second = new Subject<RevenueSummary>()
    let n = 0
    const { store } = setup({
      getSummary: () => {
        const src = n++ === 0 ? first : second
        return new Observable<RevenueSummary>((sub) => {
          subscribed++
          const s = src.subscribe(sub)
          return () => {
            unsubscribed++
            s.unsubscribe()
          }
        })
      }
    })
    expect(store.summary().status).toBe('loading')
    store.setPeriod(periodFor('7d'))
    expect(unsubscribed).toBe(1)
    first.next(summaryOf(1)) // the cancelled request is ignored
    expect(store.summary().data).toBeNull()
    second.next(summaryOf(2))
    second.complete()
    expect(subscribed).toBe(2)
    expect(store.summary().data?.totalInclVat).toBe(2)
  })

  it('keeps old data while reloading', () => {
    const next = new Subject<RevenueSummary>()
    let n = 0
    const { store } = setup({
      getSummary: () => (n++ === 0 ? of(summaryOf(1)) : next)
    })
    store.setPeriod(periodFor('7d'))
    expect(store.summary().status).toBe('loading')
    expect(store.summary().data?.totalInclVat).toBe(1)
  })

  it('a series failure fails both charts together and leaves the figures', () => {
    const { store } = setup({ getSeries: () => apiError('Server') })
    expect(store.series().status).toBe('error')
    expect(store.series().errorCode).toBe('Server')
    expect(store.summary().status).toBe('ready')
    expect(store.summary().data?.totalInclVat).toBe(1)
  })

  it('one Retry reloads the series call only', () => {
    let fail = true
    const { store, api } = setup({
      getSeries: () => (fail ? apiError('Server') : of(seriesOf(5)))
    })
    expect(api.seriesCalls).toHaveLength(1)
    fail = false
    store.retrySeries()
    expect(api.seriesCalls).toHaveLength(2)
    expect(api.summaryCalls).toHaveLength(1)
    expect(store.series().status).toBe('ready')
    expect(store.series().data?.paymentTypeTotals.newSubscription).toBe(5)
  })

  it('a summary failure leaves the charts and retries alone', () => {
    let fail = true
    const { store, api } = setup({
      getSummary: () => (fail ? apiError('Network', 0) : of(summaryOf(3)))
    })
    expect(store.summary().status).toBe('error')
    expect(store.series().status).toBe('ready')
    fail = false
    store.retrySummary()
    expect(api.seriesCalls).toHaveLength(1)
    expect(store.summary().data?.totalInclVat).toBe(3)
  })

  it('a failed reload keeps the data and flags the error', () => {
    let n = 0
    const { store } = setup({
      getSummary: () => (n++ === 0 ? of(summaryOf(1)) : apiError('Server'))
    })
    store.setPeriod(periodFor('7d'))
    expect(store.summary().status).toBe('error')
    expect(store.summary().data?.totalInclVat).toBe(1)
  })

  it('an invalid custom range never replaces the applied period', () => {
    const { store, api } = setup()
    const before = store.period()
    const today = todayInCairo()
    // periodFor would fall back to 30d for invalid input: build it by hand.
    store.setPeriod({
      preset: 'custom',
      range: { from: today, to: addDays(today, 1) }
    })
    expect(store.period()).toEqual(before)
    expect(store.serverErrorCode()).toBe('SuperAdmin.Range.FutureDate')
    expect(api.summaryCalls).toHaveLength(1)
  })

  it('a valid custom range is applied and clears the error', () => {
    const { store, api } = setup()
    const today = todayInCairo()
    const from = addDays(today, -3)
    store.setPeriod({ preset: 'custom', range: { from, to: today } })
    expect(store.period().range).toEqual({ from, to: today })
    expect(store.serverErrorCode()).toBeNull()
    expect(api.seriesCalls.at(-1)).toEqual({ from, to: today })
  })

  it('a server SuperAdmin.Range error keeps the previous period', async () => {
    const today = todayInCairo()
    const bad = addDays(today, -5)
    const { store, api } = setup({
      getSummary: (q) =>
        q.from === bad
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : of(summaryOf(1)),
      getSeries: (q) =>
        q.from === bad
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : of(seriesOf(1))
    })
    const before = store.period()
    store.setPeriod({ preset: 'custom', range: { from: bad, to: today } })
    await flush()
    expect(store.period()).toEqual(before)
    expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
    expect(store.summary().status).toBe('ready')
    expect(store.series().status).toBe('ready')
    // Both requests failed at once: the previous period reloads once more.
    expect(api.summaryCalls.at(-1)).toEqual(before.range)
  })

  it('A -> B -> C in quick succession falls back to A, not the unvalidated B', async () => {
    const today = todayInCairo()
    const b = addDays(today, -5)
    const c = addDays(today, -6)
    const { store } = setup({
      getSummary: (q) =>
        q.from === c
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : q.from === b
            ? new Subject<RevenueSummary>()
            : of(summaryOf(1)),
      getSeries: (q) =>
        q.from === c
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : q.from === b
            ? new Subject<RevenueSeries>()
            : of(seriesOf(1))
    })
    const a = store.period()
    store.setPeriod({ preset: 'custom', range: { from: b, to: today } })
    store.setPeriod({ preset: 'custom', range: { from: c, to: today } })
    await flush()
    expect(store.period()).toEqual(a)
    expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
  })

  it('a Range error on Retry never reverts to a period that already loaded', async () => {
    const today = todayInCairo()
    const b = addDays(today, -5)
    let bFails = false
    const { store } = setup({
      getSummary: (q) =>
        q.from === b && bFails
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : of(summaryOf(1))
    })
    store.setPeriod({ preset: 'custom', range: { from: b, to: today } })
    bFails = true
    store.retrySummary()
    await flush()
    // B itself loaded fine earlier: it is the last good period, so no revert.
    expect(store.period().range.from).toBe(b)
    expect(store.summary().status).toBe('error')
  })

  it('cancels its requests when the page is destroyed', () => {
    const src = new Subject<RevenueSummary>()
    let unsubscribed = 0
    setup({
      getSummary: () =>
        new Observable<RevenueSummary>((sub) => {
          const s = src.subscribe(sub)
          return () => {
            unsubscribed++
            s.unsubscribe()
          }
        })
    })
    TestBed.resetTestingModule()
    expect(unsubscribed).toBe(1)
  })

  it('does not reload after being destroyed while a revert is queued', async () => {
    const today = todayInCairo()
    const bad = addDays(today, -5)
    const { store, api } = setup({
      getSummary: (q) =>
        q.from === bad
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : of(summaryOf(1)),
      getSeries: (q) =>
        q.from === bad
          ? apiError('SuperAdmin.Range.TooLong', 400)
          : of(seriesOf(1))
    })
    store.setPeriod({ preset: 'custom', range: { from: bad, to: today } })
    const calls = api.summaryCalls.length
    TestBed.resetTestingModule()
    await flush()
    expect(api.summaryCalls).toHaveLength(calls)
  })

  it('re-reads Cairo today at the start of every load', () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'queueMicrotask'] })
    try {
      jest.setSystemTime(new Date('2026-06-10T12:00:00Z'))
      const { store, api } = setup()
      expect(api.summaryCalls.at(-1)?.to).toBe('2026-06-10')
      jest.setSystemTime(new Date('2026-06-12T12:00:00Z'))
      store.retrySeries()
      expect(api.seriesCalls.at(-1)?.to).toBe('2026-06-12')
      expect(store.period().range.to).toBe('2026-06-12')
    } finally {
      jest.useRealTimers()
    }
  })

  it('loads the data quality with the other two and reloads it on a new period', () => {
    const { store, api } = setup()
    expect(api.qualityCalls).toEqual(api.summaryCalls)
    expect(store.dataQuality().status).toBe('ready')
    store.setPeriod(periodFor('7d'))
    expect(api.qualityCalls).toHaveLength(2)
    expect(api.qualityCalls.at(-1)).toEqual(api.summaryCalls.at(-1))
  })

  it('a data quality failure leaves the figures and the charts, and Retry reloads it alone', () => {
    let fail = true
    const { store, api } = setup({
      getDataQuality: () => (fail ? apiError('Server') : of(qualityOf(2)))
    })
    expect(store.dataQuality().status).toBe('error')
    expect(store.dataQuality().errorCode).toBe('Server')
    expect(store.summary().status).toBe('ready')
    expect(store.series().status).toBe('ready')
    fail = false
    store.retryDataQuality()
    expect(api.qualityCalls).toHaveLength(2)
    expect(api.summaryCalls).toHaveLength(1)
    expect(api.seriesCalls).toHaveLength(1)
    expect(store.dataQuality().data?.checks[0].count).toBe(2)
  })

  it('a summary or series failure leaves the data quality card', () => {
    const { store } = setup({
      getSummary: () => apiError('Server'),
      getSeries: () => apiError('Server')
    })
    expect(store.dataQuality().status).toBe('ready')
  })

  it('cancels the data quality request when the page is destroyed', () => {
    const src = new Subject<RevenueDataQuality>()
    let unsubscribed = 0
    setup({
      getDataQuality: () =>
        new Observable<RevenueDataQuality>((sub) => {
          const s = src.subscribe(sub)
          return () => {
            unsubscribed++
            s.unsubscribe()
          }
        })
    })
    TestBed.resetTestingModule()
    expect(unsubscribed).toBe(1)
  })

  it('exposes no refund, net income or product field', () => {
    const { store } = setup()
    const text = JSON.stringify([store.summary(), store.series()])
    expect(text).not.toMatch(/refund|net|profit|product/i)
  })
})
