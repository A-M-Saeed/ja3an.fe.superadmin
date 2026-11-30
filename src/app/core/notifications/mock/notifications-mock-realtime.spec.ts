import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '../../auth/auth.service'
import { MOCK_ADMINS } from '../../auth/mock/auth-mock.data'
import { mockNow } from '../../mocks/mock-clock'
import { mockStore } from '../../mocks/mock-store'
import { provideZeroLatencyMocks } from '../../mocks/testing/mock-test-providers'
import { installMockStateReset } from '../../mocks/testing/reset-mock-state'
import { USE_MOCKS } from '../../mocks/use-mocks'
import { LanguageService } from '../../transloco/language.service'
import { NOTIFICATIONS_API } from '../notifications-api'
import { NOTIFICATIONS_REALTIME } from '../notifications-realtime'
import {
  DEMO_NOTIFY_DELAY_MS,
  demoRestaurantNames,
  resetDemoNotificationForTests
} from './notifications-mock-realtime'
import {
  assertAtMostOneOpenGrantPerRestaurant,
  loadGrants,
  pickRestaurantWithoutOpenGrant
} from '../../../pages/support-requests/mock/grants-mock.data'
import { GrantsMockService } from '../../../pages/support-requests/mock/grants-mock.service'
import { NOTIFICATION_CATEGORY } from '../notifications-api.types'
import {
  grantLink,
  seedInboxFor,
  StoredNotification
} from './notifications-mock.data'

describe('mock notifications realtime', () => {
  installMockStateReset()

  beforeEach(() => {
    resetDemoNotificationForTests()
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true },
        {
          provide: AuthService,
          useValue: { userId: signal(MOCK_ADMINS[1].id) }
        },
        { provide: LanguageService, useValue: { lang: signal('en') } }
      ]
    })
  })

  afterEach(() => jest.useRealTimers())

  it('after ~30 s adds a new-request notification, stamps it and pings', async () => {
    const realtime = TestBed.inject(NOTIFICATIONS_REALTIME)
    const api = TestBed.inject(NOTIFICATIONS_API)
    const before = await firstValueFrom(api.getMyUnreadCount())
    const pings = jest.fn()
    realtime.ping$.subscribe(pings)

    jest.useFakeTimers()
    realtime.start()
    await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS - 1)
    expect(pings).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)

    expect(pings).toHaveBeenCalledTimes(1)
    jest.useRealTimers()
    expect(await firstValueFrom(api.getMyUnreadCount())).toBe(before + 1)
    expect(typeof mockStore<number>('demoNotifiedAt').get()).toBe('number')
  })

  it('fires exactly once, even when start runs again after a user switch', async () => {
    const realtime = TestBed.inject(NOTIFICATIONS_REALTIME)
    const pings = jest.fn()
    realtime.ping$.subscribe(pings)
    jest.useFakeTimers()
    realtime.start()
    await jest.advanceTimersByTimeAsync(10_000)
    realtime.stop()
    realtime.start()
    await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS)
    expect(pings).toHaveBeenCalledTimes(1)
    realtime.start()
    await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS * 3)
    expect(pings).toHaveBeenCalledTimes(1)
  })

  describe('demo grant (FR-039, FR-041)', () => {
    const inboxOf = (id: string): StoredNotification[] =>
      mockStore<StoredNotification[]>(`notifications.${id}`).get() ??
      seedInboxFor(id)

    it('picks a restaurant with NO open grant and creates a New grant in Table 1', async () => {
      const realtime = TestBed.inject(NOTIFICATIONS_REALTIME)
      const picked = pickRestaurantWithoutOpenGrant()!
      const countBefore = loadGrants().length
      jest.useFakeTimers()
      realtime.start()
      await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS)
      jest.useRealTimers()

      const grants = loadGrants()
      expect(grants).toHaveLength(countBefore + 1)
      const created = grants.at(-1)!
      expect(created.restaurantId).toBe(picked.id)
      expect(created.status).toBe('New')
      expect(created.holder).toBeNull()
      // Never a restaurant that already had an open grant.
      expect(
        grants.filter(
          (g) => g.restaurantId === picked.id && g.status !== 'Done'
        )
      ).toHaveLength(1)
      expect(() =>
        assertAtMostOneOpenGrantPerRestaurant(grants, mockNow())
      ).not.toThrow()

      const api = TestBed.inject(GrantsMockService)
      const table1 = await firstValueFrom(api.getNew())
      expect(table1.items.map((i) => i.id)).toContain(created.id)
    })

    it('adds the new-request notification to EVERY mock admin inbox before the ping, links the new grant, stamps once', async () => {
      const realtime = TestBed.inject(NOTIFICATIONS_REALTIME)
      const before = MOCK_ADMINS.map((a) => inboxOf(a.id).length)
      let atPing: number[] = []
      realtime.ping$.subscribe(() => {
        atPing = MOCK_ADMINS.map((a) => inboxOf(a.id).length)
      })
      jest.useFakeTimers()
      realtime.start()
      await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS)
      jest.useRealTimers()

      expect(atPing).toEqual(before.map((n) => n + 1))
      const created = loadGrants().at(-1)!
      for (const a of MOCK_ADMINS) {
        const row = inboxOf(a.id).at(-1)!
        expect(row.categoryCode).toBe(NOTIFICATION_CATEGORY.supportRequestNew)
        expect(row.actionLink).toBe(grantLink(created.id))
      }
      const stamp = mockStore<number>('demoNotifiedAt').get()
      expect(typeof stamp).toBe('number')
      // Once: a restart does not stamp or create again.
      jest.useFakeTimers()
      realtime.stop()
      realtime.start()
      await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS * 2)
      expect(mockStore<number>('demoNotifiedAt').get()).toBe(stamp)
      expect(loadGrants().filter((g) => g.id === created.id)).toHaveLength(1)
    })
  })
})

describe('demoRestaurantNames', () => {
  it('uses each language own name', () => {
    expect(demoRestaurantNames({ nameAr: 'أ', nameEn: 'A' })).toEqual({
      ar: 'أ',
      en: 'A'
    })
  })

  it('falls back to the other language, never null', () => {
    expect(demoRestaurantNames({ nameAr: null, nameEn: 'Pasta' })).toEqual({
      ar: 'Pasta',
      en: 'Pasta'
    })
    expect(demoRestaurantNames({ nameAr: 'حلويات', nameEn: null })).toEqual({
      ar: 'حلويات',
      en: 'حلويات'
    })
  })

  it('uses a generic label when both are missing', () => {
    const n = demoRestaurantNames({ nameAr: null, nameEn: ' ' })
    expect(n.ar).not.toContain('null')
    expect(n.en).toBe('A restaurant')
  })
})
