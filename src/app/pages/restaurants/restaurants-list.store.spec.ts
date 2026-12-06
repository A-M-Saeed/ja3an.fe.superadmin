import { TestBed } from '@angular/core/testing'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANTS_API } from './restaurants-api'
import {
  RestaurantsApi,
  RestaurantsPage,
  RestaurantsQuery
} from './restaurants-api.types'
import {
  MAX_SEARCH_LENGTH,
  RestaurantsListStore,
  SEARCH_DEBOUNCE_MS
} from './restaurants-list.store'

const pageOf = (query: RestaurantsQuery): RestaurantsPage => ({
  items: [
    {
      id: 'r1',
      nameAr: 'a',
      nameEn: 'A',
      logoUrl: 'https://cdn.example.com/l.png?sig=1',
      isPaid: true,
      isActive: true,
      branchCount: 1
    }
  ],
  pageNumber: query.pageNumber,
  pageSize: query.pageSize,
  totalCount: 40
})

function setup(listFn?: (q: RestaurantsQuery) => Observable<RestaurantsPage>) {
  const calls: RestaurantsQuery[] = []
  const api = {
    getList(q: RestaurantsQuery) {
      calls.push(q)
      return listFn ? listFn(q) : of(pageOf(q))
    }
  } as unknown as RestaurantsApi
  TestBed.configureTestingModule({
    providers: [
      RestaurantsListStore,
      { provide: RESTAURANTS_API, useValue: api }
    ]
  })
  return { store: TestBed.inject(RestaurantsListStore), calls }
}

describe('RestaurantsListStore', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    jest.useRealTimers()
    localStorage.clear()
  })

  describe('defaults and sort', () => {
    it('loads page 1 with size 20 and no sort params', () => {
      const { calls } = setup()
      expect(calls).toEqual([{ pageNumber: 1, pageSize: 20 }])
    })

    it('a new column sorts ascending and goes back to page 1', () => {
      const { store, calls } = setup()
      store.setPage(3)
      store.setSort('branchCount')
      expect(calls.at(-1)).toEqual({
        pageNumber: 1,
        pageSize: 20,
        sortBy: 'branchCount',
        sortDir: 'asc'
      })
      expect(store.sortBy()).toBe('branchCount')
    })

    it('the same column flips the direction, another one resets to asc', () => {
      const { store, calls } = setup()
      store.setSort('name')
      store.setSort('name')
      expect(calls.at(-1)).toMatchObject({ sortBy: 'name', sortDir: 'desc' })
      store.setSort('isActive')
      expect(calls.at(-1)).toMatchObject({
        sortBy: 'isActive',
        sortDir: 'asc'
      })
    })

    it('keeps the sort while searching and paging', () => {
      jest.useFakeTimers()
      const { store, calls } = setup()
      store.setSort('name')
      store.setSearchText('pizza')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      expect(calls.at(-1)).toMatchObject({ q: 'pizza', sortBy: 'name' })
      store.setPage(2)
      expect(calls.at(-1)).toMatchObject({ pageNumber: 2, sortBy: 'name' })
    })
  })

  describe('search', () => {
    beforeEach(() => jest.useFakeTimers())

    it('debounces 400 ms, trims and resets to page 1', () => {
      const { store, calls } = setup()
      store.setPage(3)
      store.setSearchText('  pi')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1)
      store.setSearchText('  pizza  ')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1)
      expect(calls).toHaveLength(2)
      jest.advanceTimersByTime(1)
      expect(calls[2]).toEqual({ q: 'pizza', pageNumber: 1, pageSize: 20 })
      expect(calls).toHaveLength(3)
    })

    it('treats whitespace only as no filter and skips unchanged text', () => {
      const { store, calls } = setup()
      store.setSearchText('   ')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      expect(calls).toHaveLength(1)
      store.setSearchText('a')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      store.setSearchText(' a ')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      expect(calls).toHaveLength(2)
      store.setSearchText('  ')
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      expect(calls[2].q).toBeUndefined()
    })

    it('limits the text to 100 characters', () => {
      const { store, calls } = setup()
      store.setSearchText('x'.repeat(150))
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      expect(store.searchText()).toHaveLength(MAX_SEARCH_LENGTH)
      expect(calls[1].q).toHaveLength(MAX_SEARCH_LENGTH)
    })
  })

  describe('paging', () => {
    it('only accepts 10, 20 and 50 and goes back to page 1', () => {
      const { store, calls } = setup()
      store.setPage(2)
      store.setPageSize(7)
      expect(store.pageSize()).toBe(20)
      store.setPageSize(50)
      expect(calls[calls.length - 1]).toEqual({ pageNumber: 1, pageSize: 50 })
    })

    it('cancels the request in flight on a change', () => {
      const unsubscribed: number[] = []
      let n = 0
      const { store } = setup(
        () =>
          new Observable<RestaurantsPage>(() => {
            const id = n++
            return () => unsubscribed.push(id)
          })
      )
      store.setPage(2)
      expect(unsubscribed).toEqual([0])
    })

    it('drops the rows on a failure so Retry shows', () => {
      let fail = false
      const { store } = setup((q) =>
        fail
          ? throwError(() => new ApiError({ status: 500, code: 'Unknown' }))
          : of(pageOf(q))
      )
      fail = true
      store.setPage(2)
      expect(store.list().status).toBe('error')
      expect(store.items()).toEqual([])
      fail = false
      store.retry()
      expect(store.list().status).toBe('ready')
    })
  })

  describe('logo error', () => {
    it('reloads once per list load and never loops', () => {
      const { store, calls } = setup()
      store.onLogoError('r1')
      expect(calls).toHaveLength(2)
      store.onLogoError('r1')
      store.onLogoError('r1')
      expect(calls).toHaveLength(2)
      // the URL is passed through untouched
      expect(store.items()[0].logoUrl).toBe(
        'https://cdn.example.com/l.png?sig=1'
      )
      store.setPage(2)
      store.onLogoError('r1')
      expect(calls).toHaveLength(4)
    })

    it('ignores an id that is not on screen', () => {
      const { store, calls } = setup()
      store.onLogoError('other')
      expect(calls).toHaveLength(1)
    })
  })
})
