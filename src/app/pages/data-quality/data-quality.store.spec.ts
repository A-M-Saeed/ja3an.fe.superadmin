import { TestBed } from '@angular/core/testing'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import type { RevenueQuery } from '../revenue/revenue-api.types'
import { DATA_QUALITY_API } from './data-quality-api'
import { DataQualityApi, RevenueDataQuality } from './data-quality-api.types'
import { DataQualityStore } from './data-quality.store'
import { report } from './testing/data-quality-fixtures'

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
      return over.getDataQuality ? over.getDataQuality(q) : of(report())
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
  it('loads on creation with the fixed last 30 days ending today (Cairo)', () => {
    const { store, api } = setup()
    const today = todayInCairo()
    expect(api.qualityCalls).toEqual([{ from: addDays(today, -29), to: today }])
    expect(store.dataQuality().status).toBe('ready')
  })

  it('owns no period state', () => {
    const { store } = setup()
    expect(store).not.toHaveProperty('period')
    expect(store).not.toHaveProperty('setPeriod')
  })

  it('reload sends the same fixed range again', () => {
    const { store, api } = setup()
    store.reload()
    expect(api.qualityCalls).toHaveLength(2)
    expect(api.qualityCalls[1]).toEqual(api.qualityCalls[0])
  })

  it('cancels the in-flight load when it reloads', () => {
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
    store.reload()
    expect(unsubscribed).toBe(1)
    first.next(report({ restaurantMissing: 1 })) // the cancelled request is ignored
    expect(store.dataQuality().data).toBeNull()
    second.next(report({ restaurantMissing: 2 }))
    second.complete()
    expect(
      store
        .dataQuality()
        .data?.checks.find((c) => c.code === 'restaurantMissing')?.count
    ).toBe(2)
  })

  it('a failure shows its error code and reload (Retry) recovers', () => {
    let fail = true
    const { store, api } = setup({
      getDataQuality: () => (fail ? apiError('Server') : of(report()))
    })
    expect(store.dataQuality().status).toBe('error')
    expect(store.dataQuality().errorCode).toBe('Server')
    fail = false
    store.reload()
    expect(api.qualityCalls).toHaveLength(2)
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
