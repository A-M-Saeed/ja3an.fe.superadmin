import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Subject, of } from 'rxjs'
import { LanguageService } from '../transloco/language.service'
import { NOTIFICATIONS_API } from '../notifications/notifications-api'
import { NOTIFICATIONS_REALTIME } from '../notifications/notifications-realtime'
import { NotificationsStore } from '../notifications/notifications.store'
import { AuthService } from './auth.service'
import { provideAuth } from './provide-auth'

describe('provideAuth realtime ping', () => {
  const ping$ = new Subject<void>()
  const sessionEnded$ = new Subject<void>()
  const start = jest.fn()
  const stop = jest.fn()
  let userId: ReturnType<typeof signal<string | null>>
  let unread: number
  let getMyUnreadCount: jest.Mock

  function setup(): NotificationsStore {
    userId = signal<string | null>('u1')
    unread = 3
    getMyUnreadCount = jest.fn(() => of(unread))
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            userId,
            isAuthenticated: signal(true),
            restoreSession: jest.fn(),
            sessionEnded$
          }
        },
        { provide: LanguageService, useValue: { lang: signal('en') } },
        {
          provide: NOTIFICATIONS_API,
          useValue: {
            getMy: jest.fn(),
            getMyLatest: () => of([]),
            getMyUnreadCount,
            markAsRead: () => of(undefined),
            markAllAsRead: () => of({ updated: 0 })
          }
        },
        {
          provide: NOTIFICATIONS_REALTIME,
          useValue: { ping$, reconnect$: new Subject<void>(), start, stop }
        },
        provideAuth()
      ]
    })
    const store = TestBed.inject(NotificationsStore)
    TestBed.tick()
    return store
  }

  beforeEach(() => {
    start.mockReset()
    stop.mockReset()
  })

  it('refreshes the store (badge) on every realtime ping', () => {
    const store = setup()
    expect(start).toHaveBeenCalledTimes(1)
    expect(store.badge()).toBe('3')
    unread = 4
    ping$.next()
    expect(store.badge()).toBe('4')
  })

  it('stops refreshing after the session ends', () => {
    const store = setup()
    const calls = getMyUnreadCount.mock.calls.length
    sessionEnded$.next()
    expect(stop).toHaveBeenCalledTimes(1)
    unread = 9
    ping$.next()
    expect(getMyUnreadCount).toHaveBeenCalledTimes(calls)
    expect(store.badge()).toBe('3')
  })
})
