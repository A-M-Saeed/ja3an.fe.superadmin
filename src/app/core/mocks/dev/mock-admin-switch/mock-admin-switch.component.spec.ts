import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, firstValueFrom, of } from 'rxjs'
import { AUTH_API } from '../../../auth/auth-api'
import { AuthService } from '../../../auth/auth.service'
import { MOCK_ADMINS } from '../../../auth/mock/auth-mock.data'
import { NOTIFICATIONS_API } from '../../../notifications/notifications-api'
import type { NotificationsApi } from '../../../notifications/notifications-api.types'
import { NotificationsMockService } from '../../../notifications/mock/notifications-mock.service'
import { NotificationsStore } from '../../../notifications/notifications.store'
import { LanguageService } from '../../../transloco/language.service'
import { provideZeroLatencyMocks } from '../../testing/mock-test-providers'
import { installMockStateReset } from '../../testing/reset-mock-state'
import { MockAdminService } from '../mock-admin.service'
import { registerMockDevAction, resetMockDevActions } from '../mock-dev-actions'
import { MockAdminSwitchComponent } from './mock-admin-switch.component'

describe('MockAdminSwitchComponent', () => {
  installMockStateReset()
  afterEach(() => resetMockDevActions())

  let api: jest.Mocked<NotificationsApi>

  async function create() {
    api = {
      getMy: jest.fn(),
      getMyLatest: jest.fn(() => of([])),
      getMyUnreadCount: jest.fn(() => of(0)),
      markAsRead: jest.fn<Observable<void>, [string]>(() =>
        of(undefined as void)
      ),
      markAllAsRead: jest.fn(() => of({ updated: 0 }))
    }
    await TestBed.configureTestingModule({
      imports: [
        MockAdminSwitchComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              AUTH: {
                mock: {
                  switchLabel: 'Mock admin',
                  simulateTakeover: 'Simulate takeover',
                  simulateTakeoverHint: 'Open a grant first'
                }
              },
              X: { act: 'Do thing' }
            }
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideZeroLatencyMocks(),
        { provide: AUTH_API, useValue: { login: () => of({}) } },
        { provide: NOTIFICATIONS_API, useValue: api },
        { provide: LanguageService, useValue: { lang: signal('en') } }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(MockAdminSwitchComponent)
    await fixture.whenStable()
    return fixture
  }

  it('carries the gate marker attribute', async () => {
    const fixture = await create()
    expect(
      fixture.nativeElement.querySelector(
        '[data-mock-marker="MOCK_ADMIN_SWITCH"]'
      )
    ).not.toBeNull()
  })

  it('switching rewrites the session user and the current admin id', async () => {
    const fixture = await create()
    const auth = TestBed.inject(AuthService)
    const admin = TestBed.inject(MockAdminService)
    fixture.componentInstance['switchTo'](MOCK_ADMINS[1].id)
    expect(admin.currentAdminId()).toBe(MOCK_ADMINS[1].id)
    expect(auth.user()?.userId).toBe(MOCK_ADMINS[1].id)
    expect(auth.displayName()).toBe(MOCK_ADMINS[1].name)
  })

  it('causes ONE coalesced refetch of the notifications store', async () => {
    const fixture = await create()
    TestBed.inject(NotificationsStore)
    const component = fixture.componentInstance
    component['switchTo'](MOCK_ADMINS[0].id)
    TestBed.tick()
    await fixture.whenStable()
    api.getMyUnreadCount.mockClear()
    component['switchTo'](MOCK_ADMINS[2].id)
    TestBed.tick()
    await fixture.whenStable()
    expect(api.getMyUnreadCount).toHaveBeenCalledTimes(1)
  })

  it('each admin sees only its own inbox', async () => {
    const fixture = await create()
    const mock = TestBed.inject(NotificationsMockService)
    const component = fixture.componentInstance
    const counts: number[] = []
    for (const a of MOCK_ADMINS) {
      component['switchTo'](a.id)
      counts.push(await firstValueFrom(mock.getMyUnreadCount()))
    }
    mock.addFor([MOCK_ADMINS[0].id], {
      categoryCode: 'support_request_new',
      title: { ar: 'a', en: 'only A' },
      body: { ar: 'b', en: 'b' }
    } as never)
    component['switchTo'](MOCK_ADMINS[0].id)
    const a = await firstValueFrom(mock.getMyUnreadCount())
    component['switchTo'](MOCK_ADMINS[1].id)
    const b = await firstValueFrom(mock.getMyUnreadCount())
    expect(a).toBe(counts[0] + 1)
    expect(b).toBe(counts[1])
  })

  it('shows the takeover action disabled with its hint until registered', async () => {
    const fixture = await create()
    const host: HTMLElement = fixture.nativeElement.querySelector('p-button')
    expect(host.querySelector('button')?.disabled).toBe(true)
    expect(host.getAttribute('title')).toBe('Open a grant first')
  })

  it('lists registered actions and honours enabled', async () => {
    const enabled = signal(false)
    const run = jest.fn()
    registerMockDevAction({
      id: 'simulate-takeover',
      labelKey: 'X.act',
      enabled,
      run
    })
    const fixture = await create()
    const btn = (): HTMLButtonElement =>
      fixture.nativeElement.querySelector('button')
    expect(btn().textContent).toContain('Do thing')
    expect(btn().disabled).toBe(true)
    enabled.set(true)
    fixture.detectChanges()
    await fixture.whenStable()
    expect(btn().disabled).toBe(false)
    btn().click()
    expect(run).toHaveBeenCalledTimes(1)
  })
})
