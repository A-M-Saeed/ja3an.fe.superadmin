import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Observable, Subject, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError } from '@core/http/api-error'
import { NOTIFICATIONS_REALTIME } from '@core/notifications/notifications-realtime'
import { ServerClock } from '@core/time/server-clock.service'
import { HOUR_MS } from './grant-rules'
import { GrantsChangedService } from './grants-changed.service'
import { GRANTS_API } from './support-requests-api'
import {
  GrantListItem,
  GrantTabCounts,
  GrantsAllPage,
  GrantsAllQuery,
  GrantsApi,
  GrantsNew
} from './support-requests-api.types'
import {
  BOUNDARY_MARGIN_MS,
  RETRY_BASE_MS,
  SupportRequestsStore,
  VIEW_TRIGGER_WINDOW_MS
} from './support-requests.store'

const NOW = Date.parse('2026-11-20T10:00:00Z')
const iso = (ms: number) => new Date(ms).toISOString()

const COUNTS: GrantTabCounts = {
  all: 7,
  red: 1,
  expired: 1,
  new: 2,
  inProgress: 2,
  done: 1
}

function item(
  id: string,
  createdMs: number,
  status: GrantListItem['status'] = 'New'
): GrantListItem {
  return {
    id,
    number: 1,
    message: 'm',
    createdAt: iso(createdMs),
    expiresAt: iso(createdMs + 168 * HOUR_MS),
    status,
    isUrgent: false,
    holder: null,
    version: 1,
    restaurantId: 'r',
    restaurantNameAr: null,
    restaurantNameEn: 'R'
  }
}

describe('SupportRequestsStore', () => {
  let api: jest.Mocked<GrantsApi>
  let ping$: Subject<void>
  let reconnect$: Subject<void>
  let userId: ReturnType<typeof signal<string | null>>
  let newItems: GrantListItem[]
  let allItems: GrantListItem[]

  const newPage = (): GrantsNew => ({
    serverNow: iso(Date.now()),
    items: newItems
  })
  const allPage = (): GrantsAllPage => ({
    serverNow: iso(Date.now()),
    items: allItems,
    pageNumber: 1,
    pageSize: 20,
    totalCount: allItems.length,
    tabCounts: COUNTS
  })

  function create(): SupportRequestsStore {
    TestBed.configureTestingModule({
      providers: [
        SupportRequestsStore,
        { provide: GRANTS_API, useValue: api },
        { provide: AuthService, useValue: { userId } },
        { provide: NOTIFICATIONS_REALTIME, useValue: { ping$, reconnect$ } }
      ]
    })
    const store = TestBed.inject(SupportRequestsStore)
    TestBed.tick()
    return store
  }

  const calls = () => ({
    news: api.getNew.mock.calls.length,
    alls: api.getAll.mock.calls.length
  })

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['queueMicrotask'] })
    ping$ = new Subject<void>()
    reconnect$ = new Subject<void>()
    userId = signal<string | null>('u1')
    newItems = []
    allItems = []
    api = {
      getNew: jest.fn(() => of(newPage())),
      getAll: jest.fn<Observable<GrantsAllPage>, [GrantsAllQuery]>(() =>
        of(allPage())
      ),
      getGrant: jest.fn(),
      start: jest.fn(),
      takeOver: jest.fn(),
      complete: jest.fn(),
      getChanges: jest.fn()
    }
  })

  afterEach(() => jest.useRealTimers())

  it('loads both tables once and exposes the server tab counts', () => {
    newItems = [item('a', NOW - HOUR_MS)]
    allItems = [item('b', NOW - 100 * HOUR_MS, 'InProgress')]
    const store = create()
    expect(calls()).toEqual({ news: 1, alls: 1 })
    expect(store.newRows().map((r) => r.id)).toEqual(['a'])
    expect(store.allRows().map((r) => r.id)).toEqual(['b'])
    expect(store.tabCounts()).toEqual(COUNTS)
    expect(store.pageSize()).toBe(20)
    expect(api.getAll).toHaveBeenCalledWith({
      tab: 'all',
      pageNumber: 1,
      pageSize: 20
    })
  })

  it('never reclassifies a row: it shows exactly what the server sent', () => {
    // Created 100 h ago and New would be Table 2 by the rules, but the server
    // put it in Table 1.
    newItems = [item('odd', NOW - 100 * HOUR_MS)]
    const store = create()
    expect(store.newRows().map((r) => r.id)).toEqual(['odd'])
    expect(store.allRows()).toEqual([])
  })

  it('syncs ServerClock from every response', () => {
    api.getNew.mockReturnValue(of({ serverNow: iso(NOW + 5000), items: [] }))
    api.getAll.mockReturnValue(of({ ...allPage(), serverNow: iso(NOW + 5000) }))
    create()
    expect(TestBed.inject(ServerClock).offset()).toBeGreaterThan(4000)
    expect(TestBed.inject(ServerClock).offset()).toBeLessThanOrEqual(5000)
  })

  it('maps the Gray, Yellow and Green tabs to the API values', () => {
    const store = create()
    expect(store.tabs.map((t) => [t.labelKey, t.tab])).toEqual([
      ['all', 'all'],
      ['red', 'red'],
      ['expired', 'expired'],
      ['gray', 'new'],
      ['yellow', 'inProgress'],
      ['green', 'done']
    ])
    store.setTab('inProgress')
    expect(api.getAll).toHaveBeenLastCalledWith({
      tab: 'inProgress',
      pageNumber: 1,
      pageSize: 20
    })
    expect(calls().news).toBe(1)
  })

  it('setPage and setPageSize reload only Table 2 (10, 20, 50 only)', () => {
    const store = create()
    store.setPage(3)
    expect(api.getAll).toHaveBeenLastCalledWith({
      tab: 'all',
      pageNumber: 3,
      pageSize: 20
    })
    store.setPageSize(7)
    expect(store.pageSize()).toBe(20)
    store.setPageSize(50)
    expect(store.pageNumber()).toBe(1)
    expect(api.getAll).toHaveBeenLastCalledWith({
      tab: 'all',
      pageNumber: 1,
      pageSize: 50
    })
    expect(calls().news).toBe(1)
  })

  it('several rows crossing a boundary together cause ONE refetch', () => {
    // Three rows all hit the 72 h line at the same instant.
    const created = NOW - 71 * HOUR_MS
    newItems = [item('a', created), item('b', created), item('c', created)]
    create()
    expect(calls()).toEqual({ news: 1, alls: 1 })
    jest.advanceTimersByTime(HOUR_MS + BOUNDARY_MARGIN_MS - 1)
    expect(calls()).toEqual({ news: 1, alls: 1 })
    jest.advanceTimersByTime(2)
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('aims one timer at the NEXT boundary and re-arms after the refetch', () => {
    newItems = [item('a', NOW - 71 * HOUR_MS)]
    create()
    jest.advanceTimersByTime(HOUR_MS + BOUNDARY_MARGIN_MS)
    expect(calls().news).toBe(2)
    // Still the same row in the answer: the next boundary is the 1-day-left
    // line, 73 h after the start (created + 144 h).
    jest.advanceTimersByTime(71 * HOUR_MS)
    expect(calls().news).toBe(2)
    jest.advanceTimersByTime(3 * HOUR_MS)
    expect(calls().news).toBe(3)
  })

  it('sets no timer when no row is ahead of a boundary', () => {
    newItems = [item('done', NOW - 500 * HOUR_MS, 'Done')]
    create()
    jest.advanceTimersByTime(1000 * HOUR_MS)
    expect(calls()).toEqual({ news: 1, alls: 1 })
  })

  it('an inbox ping causes one coalesced refetch', () => {
    create()
    ping$.next()
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('reconnect, visibility and focus each cause one refetch', () => {
    create()
    reconnect$.next()
    expect(calls()).toEqual({ news: 2, alls: 2 })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(calls()).toEqual({ news: 3, alls: 3 })
    jest.advanceTimersByTime(VIEW_TRIGGER_WINDOW_MS)
    window.dispatchEvent(new Event('focus'))
    expect(calls()).toEqual({ news: 4, alls: 4 })
  })

  it('focus then visibility in the same tick cause ONE refetch round', () => {
    create()
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(calls()).toEqual({ news: 2, alls: 2 })
    // Still inside the window: ignored; after it: counts again.
    jest.advanceTimersByTime(VIEW_TRIGGER_WINDOW_MS - 1)
    window.dispatchEvent(new Event('focus'))
    expect(calls()).toEqual({ news: 2, alls: 2 })
    jest.advanceTimersByTime(VIEW_TRIGGER_WINDOW_MS)
    window.dispatchEvent(new Event('focus'))
    expect(calls()).toEqual({ news: 3, alls: 3 })
  })

  it('does not dedupe the other triggers against focus', () => {
    create()
    window.dispatchEvent(new Event('focus'))
    ping$.next()
    reconnect$.next()
    expect(calls()).toEqual({ news: 4, alls: 4 })
  })

  it('a focus trigger while a focus-started refresh runs adds no follow-up', async () => {
    const pendingNew = new Subject<GrantsNew>()
    const pendingAll = new Subject<GrantsAllPage>()
    create()
    api.getNew.mockReturnValueOnce(pendingNew)
    api.getAll.mockReturnValueOnce(pendingAll)
    window.dispatchEvent(new Event('focus'))
    expect(calls()).toEqual({ news: 2, alls: 2 })
    jest.advanceTimersByTime(VIEW_TRIGGER_WINDOW_MS + 1)
    document.dispatchEvent(new Event('visibilitychange'))
    pendingNew.next(newPage())
    pendingNew.complete()
    pendingAll.next(allPage())
    pendingAll.complete()
    await Promise.resolve()
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('re-arms a retry after a failed boundary refresh, backing off on repeats', () => {
    newItems = [item('a', NOW - 71 * HOUR_MS)]
    create()
    api.getNew.mockReturnValue(
      throwError(() => new ApiError({ status: 0, code: 'Network' }))
    )
    jest.advanceTimersByTime(HOUR_MS + BOUNDARY_MARGIN_MS)
    expect(calls().news).toBe(2)
    // First failure: retry after the base wait, not sooner.
    jest.advanceTimersByTime(RETRY_BASE_MS - 1)
    expect(calls().news).toBe(2)
    jest.advanceTimersByTime(1)
    expect(calls().news).toBe(3)
    // Second failure in a row waits twice as long.
    jest.advanceTimersByTime(2 * RETRY_BASE_MS - 1)
    expect(calls().news).toBe(3)
    jest.advanceTimersByTime(1)
    expect(calls().news).toBe(4)
    // A success ends the streak and re-arms from the loaded rows.
    api.getNew.mockImplementation(() => of(newPage()))
    jest.advanceTimersByTime(4 * RETRY_BASE_MS)
    expect(calls().news).toBe(5)
  })

  it('knows the tab counts only after the server answered', () => {
    api.getAll.mockReturnValueOnce(
      throwError(() => new ApiError({ status: 500, code: 'Server' }))
    )
    const store = create()
    expect(store.tabCountsKnown()).toBe(false)
    store.retryAll()
    expect(store.tabCountsKnown()).toBe(true)
  })

  it('the own action refreshes once', () => {
    const store = create()
    store.refreshAfterOwnAction()
    expect(calls()).toEqual({ news: 2, alls: 2 })
    store.onOwnAction()
    expect(calls()).toEqual({ news: 3, alls: 3 })
  })

  it('a grant change announced elsewhere (edit page Done) refetches once', () => {
    create()
    TestBed.inject(GrantsChangedService).notify()
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('the stale list is reloaded when the list page is entered again', () => {
    const store = create()
    store.refreshOnEnter() // first visit: served by the creation load
    expect(calls()).toEqual({ news: 1, alls: 1 })
    store.refreshOnEnter() // back from another page, store still alive
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('triggers during a running refresh cause exactly ONE follow-up', async () => {
    const pendingNew = new Subject<GrantsNew>()
    const pendingAll = new Subject<GrantsAllPage>()
    api.getNew.mockReturnValueOnce(pendingNew)
    api.getAll.mockReturnValueOnce(pendingAll)
    create()
    expect(calls()).toEqual({ news: 1, alls: 1 })
    ping$.next()
    reconnect$.next()
    window.dispatchEvent(new Event('focus'))
    expect(calls()).toEqual({ news: 1, alls: 1 })
    pendingNew.next(newPage())
    pendingNew.complete()
    pendingAll.next(allPage())
    pendingAll.complete()
    await Promise.resolve()
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('a changed session user refetches once', () => {
    create()
    userId.set('u2')
    TestBed.tick()
    expect(calls()).toEqual({ news: 2, alls: 2 })
  })

  it('keeps per-table states independent and shows no global toast', () => {
    const fail: Observable<GrantsAllPage> = throwError(
      () => new ApiError({ status: 500, code: 'Server' })
    )
    api.getAll.mockReturnValueOnce(fail)
    newItems = [item('a', NOW - HOUR_MS)]
    const store = create()
    expect(store.newTable().status).toBe('ready')
    expect(store.allTable().status).toBe('error')
    expect(store.allTable().errorCode).toBe('Server')
    store.retryAll()
    expect(store.allTable().status).toBe('ready')
    expect(calls().news).toBe(1)
  })

  it('a failed refresh does not block the next one', () => {
    api.getNew.mockReturnValueOnce(
      throwError(() => new ApiError({ status: 0, code: 'Network' }))
    )
    const store = create()
    expect(store.newTable().errorCode).toBe('Network')
    ping$.next()
    expect(store.newTable().status).toBe('ready')
  })

  it('goes to the last page when the current one is empty after a refresh', async () => {
    const store = create()
    api.getAll.mockReturnValueOnce(
      of({ ...allPage(), items: [], totalCount: 45, pageNumber: 4 })
    )
    store.setPage(4)
    await Promise.resolve()
    expect(store.pageNumber()).toBe(3)
    expect(api.getAll).toHaveBeenLastCalledWith({
      tab: 'all',
      pageNumber: 3,
      pageSize: 20
    })
  })

  it('exposes the notification highlight id', () => {
    const store = create()
    store.setHighlightGrantId('g1')
    expect(store.highlightGrantId()).toBe('g1')
  })

  it('cleans up: no refetch after destroy', () => {
    newItems = [item('a', NOW - 71 * HOUR_MS)]
    create()
    TestBed.resetTestingModule()
    ping$.next()
    jest.advanceTimersByTime(100 * HOUR_MS)
    expect(calls()).toEqual({ news: 1, alls: 1 })
  })
})
