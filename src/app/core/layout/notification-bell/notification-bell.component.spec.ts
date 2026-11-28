import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { NOTIFICATIONS_API } from '@core/notifications/notifications-api'
import type {
  NotificationItem,
  NotificationsApi
} from '@core/notifications/notifications-api.types'
import { NotificationsStore } from '@core/notifications/notifications.store'
import { LanguageService } from '@core/transloco/language.service'
import { ToasterService } from '@shared/services/toaster.service'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { NotificationBellComponent } from './notification-bell.component'

function item(
  id: string,
  createdAt: string,
  over: Partial<NotificationItem> = {}
): NotificationItem {
  return {
    id,
    title: `Title ${id}`,
    body: `Body ${id}`,
    categoryCode: 'support_request_new',
    categoryName: 'New support request',
    icon: 'support_agent',
    color: '#2563EB',
    priority: 'ActionNeeded',
    imageUrl: null,
    actionLink: `superadmin:support-requests/${id}`,
    isRead: false,
    readAt: null,
    createdAt,
    ...over
  }
}

describe('NotificationBellComponent', () => {
  let fixture: ComponentFixture<NotificationBellComponent>
  let api: jest.Mocked<NotificationsApi>
  let count: number
  let rows: NotificationItem[]
  let getLatest: () => Observable<NotificationItem[]>

  async function create(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        NotificationBellComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: {
            availableLangs: ['en', 'ar'],
            defaultLang: 'en',
            reRenderOnLangChange: true
          }
        })
      ],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: NOTIFICATIONS_API, useValue: api },
        { provide: AuthService, useValue: { userId: signal('u1') } },
        { provide: LanguageService, useValue: { lang: signal('en') } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(NotificationBellComponent)
    TestBed.inject(NotificationsStore)
    await settle()
  }

  async function settle(): Promise<void> {
    await fixture.whenStable()
    fixture.detectChanges()
    await fixture.whenStable()
  }

  async function openPanel(): Promise<void> {
    trigger().click()
    await settle()
  }

  const trigger = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('button.sa-icon-btn')
  const badge = (): HTMLElement | null => {
    const el = fixture.nativeElement.querySelector('.p-badge') as HTMLElement
    return el && el.style.display !== 'none' ? el : null
  }
  const panel = (): HTMLElement | null =>
    document.body.querySelector('.sa-bell')
  const titles = (): string[] =>
    Array.from(document.body.querySelectorAll('.sa-bell__item-title')).map(
      (e) => e.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    )

  beforeEach(() => {
    count = 3
    rows = [
      item('1', '2026-01-01T10:00:00+02:00'),
      item('3', '2026-01-03T10:00:00+02:00'),
      item('2', '2026-01-02T10:00:00+02:00', { isRead: true })
    ]
    getLatest = () => of(rows)
    api = {
      getMy: jest.fn(),
      getMyLatest: jest.fn(() => getLatest()),
      getMyUnreadCount: jest.fn(() => of(count)),
      markAsRead: jest.fn<Observable<void>, [string]>(() =>
        of(undefined as void)
      ),
      markAllAsRead: jest.fn(() => of({ updated: 3 }))
    }
  })

  afterEach(() => {
    document.body.querySelectorAll('.p-popover').forEach((n) => n.remove())
  })

  it('shows the exact unread count as the badge', async () => {
    await create()
    expect(badge()?.textContent?.trim()).toBe('3')
    expect(trigger().getAttribute('aria-label')).toBe('Notifications, 3 unread')
  })

  it('caps the badge at 99+ and hides it at zero', async () => {
    count = 100
    await create()
    expect(badge()?.textContent?.trim()).toBe('99+')
    // Isolated so the sign keeps its place in RTL.
    expect(badge()?.style.direction).toBe('ltr')
    expect(badge()?.style.unicodeBidi).toBe('isolate')

    count = 0
    TestBed.inject(NotificationsStore).refresh()
    await settle()
    expect(badge()).toBeNull()
  })

  it('lists the newest first', async () => {
    await create()
    await openPanel()
    expect(titles()).toEqual(['Unread: Title 3', 'Title 2', 'Unread: Title 1'])
  })

  it('marks one read and lowers the badge at once', async () => {
    await create()
    await openPanel()
    count = 2
    const mark = document.body.querySelector(
      '.sa-bell__mark'
    ) as HTMLButtonElement
    mark.click()
    // Optimistic update: before the server answers.
    expect(TestBed.inject(NotificationsStore).unreadCount()).toBe(2)
    expect(api.markAsRead).toHaveBeenCalledTimes(1)
  })

  it('marks all read and clears the badge', async () => {
    await create()
    await openPanel()
    count = 0
    const all = document.body.querySelector(
      '.sa-bell__link'
    ) as HTMLButtonElement
    all.click()
    await settle()
    expect(api.markAllAsRead).toHaveBeenCalledTimes(1)
    expect(TestBed.inject(NotificationsStore).unreadCount()).toBe(0)
    expect(badge()).toBeNull()
  })

  it('marks a clicked support notification read and opens its request', async () => {
    await create()
    const navigate = jest
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true)
    await openPanel()
    // Newest first: the first row is "Title 3".
    const row = document.body.querySelector('.sa-bell__row') as HTMLElement
    row.click()
    await settle()
    expect(api.markAsRead).toHaveBeenCalledWith('3')
    expect(navigate).toHaveBeenCalledWith('/support-requests/3')
  })

  it('shows the toast when marking read fails', async () => {
    api.markAsRead.mockReturnValue(throwError(() => ({ status: 500 })))
    await create()
    const error = jest
      .spyOn(TestBed.inject(ToasterService), 'error')
      .mockImplementation()
    await openPanel()
    ;(document.body.querySelector('.sa-bell__mark') as HTMLElement).click()
    await settle()
    expect(error).toHaveBeenCalledWith('TOAST.markReadFailed')
  })

  it('shows the empty state', async () => {
    rows = []
    count = 0
    await create()
    await openPanel()
    expect(panel()?.textContent).toContain('You have no notifications.')
  })

  it('shows the error state with Retry that reloads the list', async () => {
    getLatest = () => throwError(() => ({ status: 500 }))
    await create()
    await openPanel()
    expect(panel()?.textContent).toContain('Notifications could not be loaded.')
    const retry = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('.sa-bell button')
    ).find((b) => b.textContent?.includes('Retry'))
    expect(retry).toBeDefined()

    getLatest = () => of(rows)
    retry?.click()
    await settle()
    expect(titles()).toHaveLength(3)
  })

  it('switches the text with the language', async () => {
    await create()
    await openPanel()
    expect(panel()?.textContent).toContain('Notifications')
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await settle()
    expect(panel()?.textContent).toContain(ar.NOTIFICATIONS.title)
  })

  it('expires the Just now label while the panel stays open', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'queueMicrotask'] })
    try {
      rows = [item('1', new Date(Date.now() - 5_000).toISOString())]
      await create()
      await openPanel()
      const time = (): string =>
        document.body.querySelector('.sa-bell__time')?.textContent?.trim() ?? ''
      expect(time()).toBe('Just now')
      jest.advanceTimersByTime(90_000)
      await settle()
      expect(time()).not.toBe('Just now')
    } finally {
      jest.useRealTimers()
    }
  })
})
