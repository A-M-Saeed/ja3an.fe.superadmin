import { TestBed } from '@angular/core/testing'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import { periodFor } from '@shared/models/period'
import type { RevenueQuery } from '../revenue/revenue-api.types'
import { DATA_QUALITY_API } from './data-quality-api'
import { DataQualityApi, RevenueDataQuality } from './data-quality-api.types'
import { DataQualityStore } from './data-quality.store'

const qualityOf = (count: number): RevenueDataQuality => ({
  from: '2026-01-01',
  to: '2026-01-02',
  currency: 'EGP',
  checks: [
    { code: 'taxMismatch', count, amountAffected: count, scope: 'period' }
  ]
})

const apiError = (code: string, status = 500): Observable<never> =>
  throwError(() => new ApiError({ status, code }))

interface FakeApi extends DataQualityApi {
  qualityCalls: RevenueQuery[]
}

function setup(over: Partial<DataQualityApi> = {}): {
  store: DataQualityStore
  api: FakeApi
} {
  const api: FakeApi = {
    qualityCalls: [],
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
    providers: [DataQualityStore, { provide: DATA_QUALITY_API, useValue: api }]
  })
  return { store: TestBed.inject(DataQualityStore), api }
}

describe('DataQualityStore', () => {
  it('loads the checks for Last 30 days on creation', () => {
    const { store, api } = setup()
    const today = todayInCairo()
    expect(store.period().preset).toBe('30d')
    expect(api.qualityCalls).toEqual([{ from: addDays(today, -29), to: today }])
    expect(store.dataQuality().status).toBe('ready')
  })

  it('reloads on a new period', () => {
    const { store, api } = setup()
    store.setPeriod(periodFor('7d'))
    expect(api.qualityCalls).toHaveLength(2)
    expect(api.qualityCalls.at(-1)).toEqual(store.period().range)
  })

  it('cancels the in-flight load when the period changes', () => {
    const first = new Subject<RevenueDataQuality>()
    const second = new Subject<RevenueDataQuality>()
    let unsubscribed = 0
    let n = 0
    const { store } = setup({
      getDataQuality: () => {
        const src = n++ === 0 ? first : second
        return new Observable<RevenueDataQuality>((sub) => {
          const s = src.subscribe(sub)
          return () => {
            unsubscribed++
            s.unsubscribe()
          }
        })
      }
    })
    expect(store.dataQuality().status).toBe('loading')
    store.setPeriod(periodFor('7d'))
    expect(unsubscribed).toBe(1)
    first.next(qualityOf(1)) // the cancelled request is ignored
    expect(store.dataQuality().data).toBeNull()
    second.next(qualityOf(2))
    second.complete()
    expect(store.dataQuality().data?.checks[0].count).toBe(2)
  })

  it('a failure shows its error code and Retry reloads', () => {
    let fail = true
    const { store, api } = setup({
      getDataQuality: () => (fail ? apiError('Server') : of(qualityOf(2)))
    })
    expect(store.dataQuality().status).toBe('error')
    expect(store.dataQuality().errorCode).toBe('Server')
    fail = false
    store.retry()
    expect(api.qualityCalls).toHaveLength(2)
    expect(store.dataQuality().status).toBe('ready')
    expect(store.dataQuality().data?.checks[0].count).toBe(2)
  })

  it('an invalid custom range never replaces the period or calls the API', () => {
    const { store, api } = setup()
    const before = store.period()
    store.setPeriod({
      preset: 'custom',
      range: { from: '2026-02-10', to: '2026-02-01' }
    })
    expect(store.serverErrorCode()).toBe('SuperAdmin.Range.Invalid')
    expect(store.period()).toBe(before)
    expect(api.qualityCalls).toHaveLength(1)
  })

  it('a range error of the server restores the last good period', async () => {
    let n = 0
    const { store, api } = setup({
      getDataQuality: () =>
        n++ === 1 ? apiError('SuperAdmin.Range.TooLong', 400) : of(qualityOf(0))
    })
    const good = store.period()
    store.setPeriod(periodFor('7d'))
    await Promise.resolve()
    expect(store.serverErrorCode()).toBe('SuperAdmin.Range.TooLong')
    expect(store.period()).toEqual(good)
    expect(api.qualityCalls).toHaveLength(3)
    expect(store.dataQuality().status).toBe('ready')
  })

  it('cancels the request when the page is destroyed', () => {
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
})
