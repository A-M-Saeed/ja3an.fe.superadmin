import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Observable, Subject, of, throwError } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { LanguageService } from '../transloco/language.service'
import { NOTIFICATIONS_API } from './notifications-api'
import type {
  NotificationItem,
  NotificationsApi
} from './notifications-api.types'
import { NotificationsStore } from './notifications.store'

function item(id: string, isRead = false): NotificationItem {
  return {
    id,
    title: `t${id}`,
    body: `b${id}`,
    categoryCode: 'support_request_new',
    categoryName: 'c',
    icon: 'support_agent',
    color: '#2563EB',
    priority: 'ActionNeeded',
    imageUrl: null,
    actionLink: null,
    isRead,
    readAt: null,
    createdAt: '2026-01-01T10:00:00+02:00'
  }
}

describe('NotificationsStore', () => {
  let api: jest.Mocked<NotificationsApi>
  let userId: ReturnType<typeof signal<string | null>>
  let lang: ReturnType<typeof signal<'ar' | 'en'>>

  function create(): NotificationsStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: NOTIFICATIONS_API, useValue: api },
        { provide: AuthService, useValue: { userId } },
        { provide: LanguageService, useValue: { lang } }
      ]
    })
    const store = TestBed.inject(NotificationsStore)
    TestBed.tick()
    return store
  }

  beforeEach(() => {
    userId = signal<string | null>('u1')
    lang = signal<'ar' | 'en'>('ar')
    api = {
      getMy: jest.fn(),
      getMyLatest: jest.fn(() => of([item('1'), item('2')])),
      getMyUnreadCount: jest.fn(() => of(2)),
      markAsRead: jest.fn<Observable<void>, [string]>(() =>
        of(undefined as void)
      ),
      markAllAsRead: jest.fn(() => of({ updated: 2 }))
    }
  })

  it('loads the count and the latest rows for the signed-in user', () => {
    const store = create()
    expect(store.unreadCount()).toBe(2)
    expect(store.latest().map((n) => n.id)).toEqual(['1', '2'])
    expect(store.latestState()).toBe('loaded')
  })

  it('does nothing without a signed-in user', () => {
    userId.set(null)
    const store = create()
    expect(api.getMyUnreadCount).not.toHaveBeenCalled()
    expect(store.latestState()).toBe('idle')
  })

  it('coalesces refreshes made while one runs into a single follow-up', () => {
    const count$ = new Subject<number>()
    api.getMyUnreadCount.mockReturnValue(count$)
    const store = create()
    store.refresh()
    store.refresh()
    store.refresh()
    expect(api.getMyUnreadCount).toHaveBeenCalledTimes(1)
    api.getMyUnreadCount.mockReturnValue(of(3))
    count$.next(1)
    count$.complete()
    expect(api.getMyUnreadCount).toHaveBeenCalledTimes(2)
    expect(store.unreadCount()).toBe(3)
  })

  it('caps the badge at 99+ and hides it at zero', () => {
    const store = create()
    const set = (n: number) => {
      api.getMyUnreadCount.mockReturnValue(of(n))
      store.refresh()
      return store.badge()
    }
    expect(set(0)).toBeNull()
    expect(set(7)).toBe('7')
    expect(set(99)).toBe('99')
    expect(set(100)).toBe('99+')
    expect(set(250)).toBe('99+')
    expect(store.unreadCount()).toBe(250)
  })

  it('updates the badge immediately on mark read, before the request ends', async () => {
    const mark$ = new Subject<void>()
    api.markAsRead.mockReturnValue(mark$ as Observable<void>)
    const store = create()
    const done = store.markRead('1')
    expect(store.unreadCount()).toBe(1)
    expect(store.latest()[0].isRead).toBe(true)
    api.getMyUnreadCount.mockReturnValue(of(1))
    mark$.complete()
    await expect(done).resolves.toBe(true)
  })

  it('makes no request for a row that is already read', async () => {
    api.getMyLatest.mockReturnValue(of([item('1', true)]))
    api.getMyUnreadCount.mockReturnValue(of(0))
    const store = create()
    await store.markRead('1')
    expect(api.markAsRead).not.toHaveBeenCalled()
  })

  it('re-reads the server state and reports false when mark read fails', async () => {
    api.markAsRead.mockReturnValue(throwError(() => new Error('down')))
    const store = create()
    api.getMyUnreadCount.mockClear()
    await expect(store.markRead('1')).resolves.toBe(false)
    expect(api.getMyUnreadCount).toHaveBeenCalled()
    expect(store.unreadCount()).toBe(2)
  })

  it('zeroes the badge immediately on mark all read', async () => {
    const store = create()
    api.getMyUnreadCount.mockReturnValue(of(0))
    api.getMyLatest.mockReturnValue(of([item('1', true), item('2', true)]))
    const done = store.markAllRead()
    expect(store.unreadCount()).toBe(0)
    expect(store.latest().every((n) => n.isRead)).toBe(true)
    await expect(done).resolves.toBe(true)
    expect(api.markAllAsRead).toHaveBeenCalledTimes(1)
  })

  it('reloads the list when the language changes', () => {
    const store = create()
    api.getMyLatest.mockClear()
    lang.set('en')
    TestBed.tick()
    expect(api.getMyLatest).toHaveBeenCalledTimes(1)
    expect(store.latestState()).toBe('loaded')
  })

  it('does not reload on a language change while the inbox is idle', () => {
    userId.set(null)
    create()
    lang.set('en')
    TestBed.tick()
    expect(api.getMyLatest).not.toHaveBeenCalled()
  })

  it('shows an error state when the latest rows fail, and Retry recovers', () => {
    api.getMyLatest.mockReturnValue(throwError(() => new Error('down')))
    const store = create()
    expect(store.latestState()).toBe('error')
    expect(store.latest()).toEqual([])
    api.getMyLatest.mockReturnValue(of([item('9')]))
    store.refresh()
    expect(store.latestState()).toBe('loaded')
    expect(store.latest()[0].id).toBe('9')
  })

  it('reset() empties the store and ignores a response still in flight', () => {
    const count$ = new Subject<number>()
    api.getMyUnreadCount.mockReturnValue(count$)
    const store = create()
    store.reset()
    count$.next(5)
    count$.complete()
    expect(store.unreadCount()).toBe(0)
    expect(store.latest()).toEqual([])
    expect(store.latestState()).toBe('idle')
  })

  it('does not accumulate subscriptions across refreshes', () => {
    const store = create()
    const size = () =>
      (
        (store as unknown as { subs: { _finalizers: unknown[] | null } }).subs
          ._finalizers ?? []
      ).length
    for (let i = 0; i < 5; i++) {
      const count$ = new Subject<number>()
      const latest$ = new Subject<NotificationItem[]>()
      api.getMyUnreadCount.mockReturnValue(count$)
      api.getMyLatest.mockReturnValue(latest$)
      store.refresh()
      expect(size()).toBe(2)
      count$.complete()
      latest$.complete()
      expect(size()).toBe(0)
    }
  })

  it('resets on logout (user id becomes null) without a refresh', () => {
    const store = create()
    api.getMyUnreadCount.mockClear()
    userId.set(null)
    TestBed.tick()
    expect(store.unreadCount()).toBe(0)
    expect(store.latestState()).toBe('idle')
    expect(api.getMyUnreadCount).not.toHaveBeenCalled()
  })

  it('does ONE coalesced reset and refresh when the user id changes', () => {
    const store = create()
    api.getMyUnreadCount.mockClear()
    api.getMyLatest.mockClear()
    api.getMyUnreadCount.mockReturnValue(of(120))
    userId.set('u2')
    TestBed.tick()
    expect(api.getMyUnreadCount).toHaveBeenCalledTimes(1)
    expect(api.getMyLatest).toHaveBeenCalledTimes(1)
    expect(store.badge()).toBe('99+')
    TestBed.tick()
    expect(api.getMyUnreadCount).toHaveBeenCalledTimes(1)
  })
})
