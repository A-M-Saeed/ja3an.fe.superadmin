import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '../../auth/auth.service'
import { MOCK_ADMINS } from '../../auth/mock/auth-mock.data'
import { mockStore } from '../../mocks/mock-store'
import { provideZeroLatencyMocks } from '../../mocks/testing/mock-test-providers'
import { installMockStateReset } from '../../mocks/testing/reset-mock-state'
import { USE_MOCKS } from '../../mocks/use-mocks'
import { LanguageService } from '../../transloco/language.service'
import { NOTIFICATIONS_API } from '../notifications-api'
import { NOTIFICATIONS_REALTIME } from '../notifications-realtime'
import {
  DEMO_NOTIFY_DELAY_MS,
  resetDemoNotificationForTests
} from './notifications-mock-realtime'
import { grantLink, MOCK_GRANT_IDS } from './notifications-mock.data'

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

  it('gives the demo notification a seeded grant action link', async () => {
    const realtime = TestBed.inject(NOTIFICATIONS_REALTIME)
    const api = TestBed.inject(NOTIFICATIONS_API)
    jest.useFakeTimers()
    realtime.start()
    await jest.advanceTimersByTimeAsync(DEMO_NOTIFY_DELAY_MS)
    jest.useRealTimers()
    const page = await firstValueFrom(api.getMyLatest())
    expect(
      page.some((n) => n.actionLink === grantLink(MOCK_GRANT_IDS.new2Hours))
    ).toBe(true)
  })
})
