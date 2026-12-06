import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { MessageService } from 'primeng/api'
import { Observable, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError } from '@core/http/api-error'
import { NOTIFICATIONS_REALTIME } from '@core/notifications/notifications-realtime'
import { Subject } from 'rxjs'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { HOUR_MS } from './grant-rules'
import { GRANTS_API } from './support-requests-api'
import {
  ChangesPage,
  Grant,
  GrantListItem,
  GrantsAllPage,
  GrantsAllQuery,
  GrantsApi,
  GrantsNew
} from './support-requests-api.types'
import { SUPPORT_REQUESTS_ROUTES } from './support-requests.routes'
import { SupportRequestsStore } from './support-requests.store'

function row(id: string, message = 'msg', status = 'New'): GrantListItem {
  const created = Date.now() - HOUR_MS
  return {
    id,
    number: 7,
    message,
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(created + 168 * HOUR_MS).toISOString(),
    status: status as GrantListItem['status'],
    isUrgent: false,
    holder: null,
    version: 1,
    restaurantId: 'r',
    restaurantNameAr: null,
    restaurantNameEn: `Rest ${id}`
  }
}

function grant(id: string): Grant {
  const base = row(id)
  return {
    ...base,
    restaurant: { id: 'r', nameAr: null, nameEn: 'Rest' },
    startedAt: null,
    completedAt: null,
    permissions: {
      canStart: false,
      canContinue: false,
      canTakeOver: false,
      canComplete: false
    },
    serverNow: new Date().toISOString()
  }
}

describe('SupportRequestsPageComponent', () => {
  let harness: RouterTestingHarness
  let api: jest.Mocked<GrantsApi>
  let newResult: () => Observable<GrantsNew>
  let allResult: () => Observable<GrantsAllPage>
  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement

  const newOf = (items: GrantListItem[]): GrantsNew => ({
    serverNow: new Date().toISOString(),
    items
  })
  const allOf = (items: GrantListItem[]): GrantsAllPage => ({
    serverNow: new Date().toISOString(),
    items,
    pageNumber: 1,
    pageSize: 20,
    totalCount: items.length,
    tabCounts: { all: 5, red: 1, expired: 2, new: 3, inProgress: 4, done: 6 }
  })

  async function settle(): Promise<void> {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  async function render(url = '/support-requests'): Promise<void> {
    api = {
      getNew: jest.fn(() => newResult()),
      getAll: jest.fn<Observable<GrantsAllPage>, [GrantsAllQuery]>(() =>
        allResult()
      ),
      getGrant: jest.fn((id: string) => of(grant(id))),
      getChanges: jest.fn(
        (id: string) =>
          of({
            serverNow: new Date().toISOString(),
            grantId: id,
            number: 7,
            items: [],
            pageNumber: 1,
            pageSize: 50,
            totalCount: 0
          }) as Observable<ChangesPage>
      ),
      start: jest.fn(),
      takeOver: jest.fn(),
      complete: jest.fn()
    }
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideRouter([
          { path: 'support-requests', children: SUPPORT_REQUESTS_ROUTES }
        ]),
        { provide: GRANTS_API, useValue: api },
        { provide: AuthService, useValue: { userId: signal('u1') } },
        {
          provide: NOTIFICATIONS_REALTIME,
          useValue: {
            ping$: new Subject<void>(),
            reconnect$: new Subject<void>()
          }
        }
      ]
    })
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(url)
    await settle()
  }

  beforeEach(() => {
    newResult = () => of(newOf([row('n1', 'new message')]))
    allResult = () => of(allOf([row('a1', 'all message', 'Done')]))
  })

  it('renders both tables with their titles', async () => {
    await render()
    expect(el().querySelector('h1')?.textContent).toContain('Support requests')
    const tables = el().querySelectorAll('app-requests-table')
    expect(tables).toHaveLength(2)
    expect(tables[0].textContent).toContain('new message')
    expect(tables[1].textContent).toContain('all message')
    expect(el().textContent).toContain('New requests')
    expect(el().textContent).toContain('All requests')
  })

  it('renders the six tabs with their server counts', async () => {
    await render()
    const tabs = Array.from(el().querySelectorAll<HTMLElement>('[role="tab"]'))
    const text = tabs.map((t) =>
      (t.textContent ?? '').replace(/\s+/g, ' ').trim()
    )
    expect(text).toEqual([
      'All 5',
      'Red 1',
      'Expired 2',
      'Gray 3',
      'Yellow 4',
      'Green 6'
    ])
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(tabs[1].getAttribute('aria-selected')).toBe('false')
  })

  it('shows no tab counts while Table 2 has not answered, but a real zero', async () => {
    allResult = () =>
      throwError(() => new ApiError({ status: 500, code: 'Server' }))
    await render()
    expect(el().querySelectorAll('.sr__count')).toHaveLength(0)
    allResult = () =>
      of({
        ...allOf([]),
        tabCounts: {
          all: 0,
          red: 0,
          expired: 0,
          new: 0,
          inProgress: 0,
          done: 0
        }
      })
    const store = harness.routeDebugElement!.injector.get(SupportRequestsStore)
    store.retryAll()
    await settle()
    const counts = Array.from(el().querySelectorAll('.sr__count')).map((c) =>
      c.textContent?.trim()
    )
    expect(counts).toEqual(['0', '0', '0', '0', '0', '0'])
  })

  it('wires the tabs ARIA: ids, labelled panel, roving tabindex', async () => {
    await render()
    const tabs = Array.from(el().querySelectorAll<HTMLElement>('[role="tab"]'))
    expect(tabs.map((t) => t.id)).toEqual([
      'sr-tab-all',
      'sr-tab-red',
      'sr-tab-expired',
      'sr-tab-new',
      'sr-tab-inProgress',
      'sr-tab-done'
    ])
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1'
    ])
    expect(
      el().querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')
    ).toBe('sr-tab-all')
  })

  it('arrow keys, Home and End change the tab (swapped in RTL)', async () => {
    await render()
    const tab = (i: number) =>
      el().querySelectorAll<HTMLElement>('[role="tab"]')[i]
    const press = async (i: number, key: string) => {
      tab(i).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await settle()
    }
    const selected = () =>
      Array.from(el().querySelectorAll('[role="tab"]')).findIndex(
        (t) => t.getAttribute('aria-selected') === 'true'
      )
    await press(0, 'ArrowRight')
    expect(selected()).toBe(1)
    expect(document.activeElement).toBe(tab(1))
    expect(tab(1).getAttribute('tabindex')).toBe('0')
    await press(1, 'End')
    expect(selected()).toBe(5)
    await press(5, 'ArrowRight')
    expect(selected()).toBe(0)
    await press(0, 'ArrowLeft')
    expect(selected()).toBe(5)
    await press(5, 'Home')
    expect(selected()).toBe(0)
    document.documentElement.dir = 'rtl'
    try {
      await press(0, 'ArrowLeft')
      expect(selected()).toBe(1)
    } finally {
      document.documentElement.dir = ''
    }
  })

  it('changing the tab calls setTab and reloads Table 2 with it', async () => {
    await render()
    const store = harness.routeDebugElement!.injector.get(SupportRequestsStore)
    const spy = jest.spyOn(store, 'setTab')
    el().querySelectorAll<HTMLElement>('[role="tab"]')[1].click()
    await settle()
    expect(spy).toHaveBeenCalledWith('red')
    expect(api.getAll).toHaveBeenLastCalledWith(
      expect.objectContaining({ tab: 'red' })
    )
    expect(
      el().querySelectorAll('[role="tab"]')[1].getAttribute('aria-selected')
    ).toBe('true')
  })

  it('opens a row in the panel with router state fromList', async () => {
    await render()
    const router = TestBed.inject(Router)
    const nav = jest.spyOn(router, 'navigate')
    el().querySelector<HTMLElement>('[data-grant-id="n1"]')!.click()
    await settle()
    expect(nav).toHaveBeenCalledWith(['/support-requests', 'n1'], {
      state: { fromList: true }
    })
    expect(router.url).toBe('/support-requests/n1')
    expect(api.getGrant).toHaveBeenCalledWith('n1')
    expect(el().querySelector('app-request-detail')).not.toBeNull()
    // Opened from the list: no highlight.
    const store = harness.routeDebugElement!.injector.get(SupportRequestsStore)
    expect(store.highlightGrantId()).toBeNull()
  })

  it('fails Table 1 alone, with its own Retry and no toast', async () => {
    newResult = () =>
      throwError(() => new ApiError({ status: 0, code: 'Network' }))
    await render()
    const toast = jest.spyOn(TestBed.inject(MessageService), 'add')
    const tables = el().querySelectorAll('app-requests-table')
    expect(tables[0].querySelector('[data-grant-id]')).toBeNull()
    expect(tables[0].textContent).toContain('Retry')
    expect(tables[1].textContent).toContain('all message')
    expect(tables[1].textContent).not.toContain('Retry')
    newResult = () => of(newOf([row('n2', 'recovered')]))
    const retry = Array.from(tables[0].querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Retry')
    )!
    retry.click()
    await settle()
    expect(
      el().querySelectorAll('app-requests-table')[0].textContent
    ).toContain('recovered')
    expect(toast).not.toHaveBeenCalled()
  })

  it('fails Table 2 alone and retries through retryAll', async () => {
    allResult = () =>
      throwError(() => new ApiError({ status: 500, code: 'Server' }))
    await render()
    const tables = el().querySelectorAll('app-requests-table')
    expect(tables[0].textContent).toContain('new message')
    expect(tables[1].textContent).toContain('Retry')
    const calls = api.getAll.mock.calls.length
    allResult = () => of(allOf([row('a2', 'back')]))
    Array.from(tables[1].querySelectorAll('button'))
      .find((b) => (b.textContent ?? '').includes('Retry'))!
      .click()
    await settle()
    expect(api.getAll.mock.calls.length).toBeGreaterThan(calls)
    expect(
      el().querySelectorAll('app-requests-table')[1].textContent
    ).toContain('back')
  })

  it('shows the message as plain text, never as HTML', async () => {
    newResult = () => of(newOf([row('n1', '<img src=x onerror=alert(1)>')]))
    await render()
    expect(el().querySelector('img')).toBeNull()
    expect(el().textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('shows the not-found state in the panel', async () => {
    await render()
    api.getGrant.mockReturnValue(
      throwError(() => new ApiError({ status: 404, code: 'Grant.NotFound' }))
    )
    api.getChanges.mockReturnValue(
      throwError(() => new ApiError({ status: 404, code: 'Grant.NotFound' }))
    )
    await harness.navigateByUrl('/support-requests/missing')
    await settle()
    expect(el().querySelector('app-request-detail')?.textContent).toContain(
      'Request not found.'
    )
  })

  it('highlights the row when opened by URL (as from a notification)', async () => {
    await render('/support-requests/n1')
    const store = harness.routeDebugElement!.injector.get(SupportRequestsStore)
    expect(store.highlightGrantId()).toBe('n1')
    const rowEl = el().querySelector('[data-grant-id="n1"]')!
    expect(rowEl.getAttribute('aria-current')).toBe('true')
  })

  it('closing the panel goes back to the list', async () => {
    await render('/support-requests/n1')
    el().querySelector<HTMLElement>('.panel-close button')!.click()
    await settle()
    expect(TestBed.inject(Router).url).toBe('/support-requests')
    expect(el().querySelector('app-request-detail')).toBeNull()
  })

  describe('detail panel as a modal dialog', () => {
    const panel = () =>
      el().querySelector<HTMLElement>('app-request-detail-panel')!
    const key = (target: Element, k: string, shiftKey = false) =>
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true })
      )

    async function openFromRow(): Promise<HTMLElement> {
      await render()
      const row = el().querySelector<HTMLElement>('[data-grant-id="n1"]')!
      document.body.appendChild(harness.fixture.nativeElement)
      row.focus()
      row.click()
      await settle()
      await settle()
      return row
    }

    it('is a labelled modal dialog and moves focus to the close button', async () => {
      await openFromRow()
      expect(panel().getAttribute('role')).toBe('dialog')
      expect(panel().getAttribute('aria-modal')).toBe('true')
      expect(panel().getAttribute('aria-labelledby')).toBe('rd-title')
      expect(panel().getAttribute('aria-label')).toBe('Request details')
      expect(document.activeElement).toBe(
        panel().querySelector('.panel-close button')
      )
      expect(panel().querySelector('#rd-title')).not.toBeNull()
    })

    it('Escape closes and returns focus to the row that opened it', async () => {
      const row = await openFromRow()
      key(document.activeElement!, 'Escape')
      await settle()
      await settle()
      expect(TestBed.inject(Router).url).toBe('/support-requests')
      expect(document.activeElement?.getAttribute('data-grant-id')).toBe(
        row.getAttribute('data-grant-id')
      )
    })

    it('the Close button returns focus to the row too', async () => {
      const row = await openFromRow()
      panel().querySelector<HTMLElement>('.panel-close button')!.click()
      await settle()
      await settle()
      expect(document.activeElement?.getAttribute('data-grant-id')).toBe(
        row.getAttribute('data-grant-id')
      )
    })

    it('falls back to the table heading when the row is gone', async () => {
      await render('/support-requests/unknown-id')
      document.body.appendChild(harness.fixture.nativeElement)
      panel().querySelector<HTMLElement>('.panel-close button')!.click()
      await settle()
      await settle()
      expect(document.activeElement?.id).toBe('sr-new-title')
    })

    it('keeps Tab inside the dialog', async () => {
      await openFromRow()
      const buttons = Array.from(
        panel().querySelectorAll<HTMLElement>('button')
      )
      const last = buttons[buttons.length - 1]
      last.focus()
      key(last, 'Tab')
      expect(document.activeElement).toBe(buttons[0])
      key(buttons[0], 'Tab', true)
      expect(document.activeElement).toBe(last)
    })

    it('pulls focus back when it leaves the dialog', async () => {
      await openFromRow()
      el().querySelector<HTMLElement>('[data-grant-id="n1"]')!.focus()
      expect(panel().contains(document.activeElement)).toBe(true)
    })

    it('does not pull focus back while a confirm dialog is open above it', async () => {
      await openFromRow()
      const confirm = document.createElement('div')
      confirm.className = 'p-dialog p-confirmdialog'
      const cancel = document.createElement('button')
      confirm.appendChild(cancel)
      document.body.appendChild(confirm)
      cancel.focus()
      expect(document.activeElement).toBe(cancel)
      // A reload of the panel's resources must not move focus either.
      await settle()
      expect(document.activeElement).toBe(cancel)
      // Escape belongs to the dialog, the panel stays open.
      key(cancel, 'Escape')
      await settle()
      expect(TestBed.inject(Router).url).toContain('/support-requests/n1')
      confirm.remove()
    })

    it('opens scrolled to the top', async () => {
      await openFromRow()
      expect(panel().querySelector<HTMLElement>('.panel')!.scrollTop).toBe(0)
    })
  })
})
