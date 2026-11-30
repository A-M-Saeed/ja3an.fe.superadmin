import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { AuthService } from '@core/auth/auth.service'
import { MOCK_ADMINS } from '@core/auth/mock/auth-mock.data'
import { shiftMockClock } from '@core/mocks/mock-clock'
import { mockStore } from '@core/mocks/mock-store'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { NotificationsMockRealtime } from '@core/notifications/mock/notifications-mock-realtime'
import {
  StoredNotification,
  grantLink,
  seedInboxFor
} from '@core/notifications/mock/notifications-mock.data'
import { NOTIFICATION_CATEGORY } from '@core/notifications/notifications-api.types'
import { LanguageService } from '@core/transloco/language.service'
import { HOUR_MS } from '../grant-rules'
import { GRANT_IDS, loadGrants } from './grants-mock.data'
import { GrantsMockSweeper, SWEEP_INTERVAL_MS } from './grants-mock.sweeper'

const MIN = 60_000

describe('GrantsMockSweeper', () => {
  installMockStateReset()
  let sweeper: GrantsMockSweeper
  let pings: jest.Mock

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        {
          provide: AuthService,
          useValue: { userId: signal(MOCK_ADMINS[0].id) }
        },
        { provide: LanguageService, useValue: { lang: signal('en') } }
      ]
    })
    sweeper = TestBed.inject(GrantsMockSweeper)
    pings = jest.fn()
    TestBed.inject(NotificationsMockRealtime).ping$.subscribe(pings)
  })

  afterEach(() => jest.useRealTimers())

  const inboxOf = (id: string): StoredNotification[] =>
    mockStore<StoredNotification[]>(`notifications.${id}`).get() ??
    seedInboxFor(id)
  const expiringFor = (adminId: string, grantId: string) =>
    inboxOf(adminId).filter(
      (n) =>
        n.categoryCode === NOTIFICATION_CATEGORY.supportGrantExpiring &&
        n.actionLink === grantLink(grantId)
    ).length
  const grant = (id: string) => loadGrants().find((g) => g.id === id)!

  it('adds nothing for the seeded urgent grant (persisted flag is true)', () => {
    expect(grant(GRANT_IDS.urgent).expiringNotified).toBe(true)
    const rows = MOCK_ADMINS.map((a) => expiringFor(a.id, GRANT_IDS.urgent))
    expect(rows).toEqual(MOCK_ADMINS.map(() => 1))
    sweeper.sweep()
    sweeper.sweep()
    expect(MOCK_ADMINS.map((a) => expiringFor(a.id, GRANT_IDS.urgent))).toEqual(
      rows
    )
  })

  it('notifies every admin exactly once when a grant crosses under 24 h', () => {
    const boundary = grant(GRANT_IDS.boundaryRed)
    // The "expires in 2 minutes" seed is already under 24 h: notified now.
    expect(sweeper.sweep()).toBe(1)
    expect(expiringFor(MOCK_ADMINS[0].id, boundary.id)).toBe(0)
    expect(pings).toHaveBeenCalledTimes(1)
    expect(sweeper.sweep()).toBe(0)

    // The "turns red in 2 minutes" seed crosses after the clock moves.
    shiftMockClock(3 * MIN)
    expect(sweeper.sweep()).toBe(1)
    for (const a of MOCK_ADMINS) {
      expect(expiringFor(a.id, boundary.id)).toBe(1)
    }
    expect(grant(boundary.id).expiringNotified).toBe(true)
    expect(pings).toHaveBeenCalledTimes(2)

    // Never a second time, however often it runs or the clock moves.
    expect(sweeper.sweep()).toBe(0)
    shiftMockClock(HOUR_MS)
    expect(sweeper.sweep()).toBe(0)
    for (const a of MOCK_ADMINS) {
      expect(expiringFor(a.id, boundary.id)).toBe(1)
    }
    expect(pings).toHaveBeenCalledTimes(2)
  })

  it('skips Done and expired grants', () => {
    grant(GRANT_IDS.done) // seed relative to real time first
    shiftMockClock(30 * 24 * HOUR_MS)
    expect(sweeper.sweep()).toBe(0)
    expect(grant(GRANT_IDS.done).expiringNotified).toBe(false)
    expect(grant(GRANT_IDS.expired).expiringNotified).toBe(false)
  })

  it('runs after every mock clock shift and on a timer once started', () => {
    jest.useFakeTimers()
    grant(GRANT_IDS.done)
    const spy = jest.spyOn(sweeper, 'sweep')
    sweeper.start()
    expect(spy).toHaveBeenCalledTimes(1)
    sweeper.start()
    expect(spy).toHaveBeenCalledTimes(1)

    shiftMockClock(3 * MIN)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(grant(GRANT_IDS.boundaryRed).expiringNotified).toBe(true)

    jest.advanceTimersByTime(SWEEP_INTERVAL_MS)
    expect(spy).toHaveBeenCalledTimes(3)
  })
})
