import { type ProviderToken, type WritableSignal, signal } from '@angular/core'
import { By } from '@angular/platform-browser'
import { TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import {
  Router,
  provideRouter,
  withComponentInputBinding
} from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Subject, of } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { LOOKUPS_API } from '@core/lookups/lookups-api'
import { LookupsStore } from '@core/lookups/lookups.store'
import {
  MAP_ADAPTER_FACTORY,
  type MapAdapter,
  type MapPoint
} from '@shared/components/zones-map/map-adapter'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { GRANTS_API } from '@pages/support-requests/support-requests-api'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { RESTAURANTS_API } from '../restaurants-api'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import { RESTAURANTS_ROUTES } from '../restaurants.routes'
import {
  makeBasics,
  makeBranch,
  makeDevice,
  makeSettings
} from '../restaurants-testing'
import { UnsavedWorkDialogService } from '@shared/unsaved-changes/unsaved-work-dialog.service'
import { EditStore } from './edit.store'
import { RestaurantEditSectionPageComponent } from './restaurant-edit-section.page'
import { GRANT_EDIT_API } from './grant-edit-api'

class FakeMapAdapter implements MapAdapter {
  readonly clicked$ = new Subject<MapPoint>().asObservable()
  setView = jest.fn()
  fitBounds = jest.fn()
  drawPolygons = jest.fn()
  setMarker = jest.fn()
  moveMarker = jest.fn()
  destroy = jest.fn()
}

const grantOf = (canContinue: boolean, restaurantId = 'r1') => ({
  id: 'g1',
  number: 12,
  message: 'Please update the hours',
  createdAt: '2026-01-09T12:00:00Z',
  expiresAt: '2099-01-16T12:00:00Z',
  status: 'InProgress',
  isUrgent: false,
  holder: { id: 'me', name: 'Me' },
  version: 1,
  restaurant: { id: restaurantId, nameAr: null, nameEn: 'Diner' },
  startedAt: null,
  completedAt: null,
  permissions: {
    canStart: false,
    canContinue,
    canTakeOver: false,
    canComplete: true
  },
  serverNow: '2026-01-10T12:00:00Z'
})

/** Edit pages: URL segment and heading. */
const PAGES = [
  ['', 'Basics'],
  ['branches', 'Branches'],
  ['settings', 'Settings'],
  ['plan', 'Current plan'],
  ['menu', 'Menu counts'],
  ['devices', 'Devices'],
  ['shifts', 'Shifts and expenses']
] as const

const urlOf = (path: string): string =>
  '/restaurants/r1/edit/g1' + (path ? '/' + path : '')

describe('Restaurant edit mode (one page per section)', () => {
  let harness: RouterTestingHarness
  let detailCalls: number
  let confirm: jest.Mock
  let warning: jest.Mock
  let canContinue: boolean
  let userId: WritableSignal<string | null>
  let grantCalls: number
  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')
  const headings = (): string[] =>
    Array.from(el().querySelectorAll('h2')).map((h) =>
      (h.textContent ?? '').trim()
    )
  const edit = (): EditStore =>
    harness.routeDebugElement!.injector.get(EditStore)

  async function settle(): Promise<void> {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }
  const go = async (url: string): Promise<void> => {
    await harness.navigateByUrl(url)
    await settle()
  }

  async function open(url = urlOf('')): Promise<void> {
    detailCalls = 0
    grantCalls = 0
    userId = signal<string | null>('me')
    confirm = jest.fn()
    warning = jest.fn()
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        provideRouter(
          [{ path: 'restaurants', children: RESTAURANTS_ROUTES }],
          withComponentInputBinding()
        ),
        LookupsStore,
        {
          provide: RESTAURANTS_API,
          useValue: {
            getDetails: () => {
              detailCalls++
              return of({
                id: 'r1',
                isActive: true,
                basics: makeBasics(),
                settings: makeSettings(),
                branches: [makeBranch()],
                currentPlan: null,
                menuCounts: { items: 1, categories: 1 },
                devices: [makeDevice()]
              })
            },
            getFinancials: () =>
              of({
                from: '2026-11-01',
                to: '2026-11-30',
                currency: 'EGP',
                shifts: [],
                expenses: [],
                totals: { shiftCount: 0, totalSales: 0, expensesTotal: 0 },
                isTruncated: false
              })
          }
        },
        {
          provide: LOOKUPS_API,
          useValue: {
            getLookups: () =>
              of({ cuisines: [], priceRanges: [], businessTypes: [] })
          }
        },
        {
          provide: GRANTS_API,
          useValue: {
            getGrant: () => {
              grantCalls++
              return of(grantOf(canContinue))
            }
          }
        },
        { provide: GRANT_EDIT_API, useValue: {} },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToasterService, useValue: { warning } },
        {
          provide: AuthService,
          useValue: {
            userId,
            registerSessionEndHook: () => () => undefined
          }
        },
        {
          provide: MAP_ADAPTER_FACTORY,
          useValue: () => Promise.resolve(new FakeMapAdapter())
        }
      ]
    })
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(url)
    await settle()
  }

  beforeEach(() => {
    canContinue = true
    window.scrollTo = jest.fn()
  })

  it('opens on Basics in edit mode with the banner and the section nav', async () => {
    await open()
    expect(edit().phase()).toBe('editing')
    expect(edit().grantId()).toBe('g1')
    const banner = el().querySelector('app-edit-banner')
    expect(banner?.textContent).toContain('Request 12')
    expect(banner?.textContent).toContain('Diner')
    expect(banner?.textContent).toContain('Please update the hours')
    expect(headings()).toEqual(['Basics'])
    expect(
      el().querySelector('[data-edit-slot="basics"] app-basics-edit')
    ).not.toBeNull()
    expect(
      el().querySelector('[data-edit-slot="basics"] app-logo-edit')
    ).not.toBeNull()
    expect(
      el().querySelector('[data-edit-slot="basics"] app-ordering-settings-edit')
    ).not.toBeNull()
    expect(el().querySelector<HTMLInputElement>('#be-nameEn')?.value).toBe(
      'Diner'
    )
    // The read values stay visible next to the forms.
    expect(text()).toContain('diner.example.com')
    expect(text()).toContain('Domain, subdomain and business type')
  })

  it('links every section under the edit route and labels editable vs read-only', async () => {
    await open()
    const links = Array.from(el().querySelectorAll('.rsn__link'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      PAGES.map((p) => urlOf(p[0]))
    )
    const tags = Array.from(el().querySelectorAll('.rsn__tag')).map((t) =>
      (t.textContent ?? '').trim()
    )
    expect(tags).toEqual([
      'Editable',
      'Editable',
      'Editable',
      'Read only',
      'Read only',
      'Editable',
      'Read only'
    ])
  })

  it.each(PAGES)(
    'opens /restaurants/r1/edit/g1/%s as its own page and keeps one current link',
    async (path, heading) => {
      await open(urlOf(path))
      expect(headings()).toEqual([heading])
      expect(el().querySelector('app-edit-banner')).not.toBeNull()
      const current = el().querySelectorAll('.rsn__link--active')
      expect(current).toHaveLength(1)
      expect(current[0].getAttribute('aria-current')).toBe('page')
      expect(current[0].textContent).toContain(heading)
    }
  )

  it('shows the forms of Branches, Settings and Devices and none for the read-only pages', async () => {
    await open()
    await go(urlOf('branches'))
    expect(el().querySelector('[data-edit-slot="branch:b1"]')).not.toBeNull()
    for (const tag of [
      'app-branch-info-edit',
      'app-working-hours-edit',
      'app-location-edit',
      'app-delivery-edit'
    ]) {
      expect(el().querySelector(tag)).not.toBeNull()
    }
    await go(urlOf('settings'))
    expect(
      el().querySelector('[data-edit-slot="settings"] app-settings-edit')
    ).not.toBeNull()
    await go(urlOf('devices'))
    expect(el().querySelector('app-device-edit')).not.toBeNull()
    await go(urlOf('plan'))
    expect(text()).toContain('The current plan cannot be changed here.')
    expect(el().querySelector('input, select, textarea')).toBeNull()
    await go(urlOf('menu'))
    expect(text()).toContain('Menu counts cannot be changed here.')
    await go(urlOf('shifts'))
    expect(text()).toContain('Shifts and expenses cannot be changed.')
  })

  it('has no add or delete control for branches and devices', async () => {
    await open()
    for (const path of ['branches', 'devices']) {
      await go(urlOf(path))
      const labels = Array.from(el().querySelectorAll('button')).map((b) =>
        (b.textContent ?? '').toLowerCase()
      )
      expect(labels.some((l) => /add|delete|remove/.test(l))).toBe(false)
    }
    await go(urlOf('branches'))
    expect(text()).toContain('cannot be added or deleted')
  })

  it('keeps the same EditStore and loads the details once across sections', async () => {
    await open()
    const store = edit()
    const details = harness.routeDebugElement!.injector.get(
      RestaurantDetailsStore
    )
    await go(urlOf('branches'))
    await go(urlOf('devices'))
    await go(urlOf('shifts'))
    await go(urlOf(''))
    expect(edit()).toBe(store)
    expect(
      harness.routeDebugElement!.injector.get(RestaurantDetailsStore)
    ).toBe(details)
    expect(store.phase()).toBe('editing')
    expect(detailCalls).toBe(1)
    expect(
      harness
        .routeDebugElement!.injector.get(RestaurantFinancialsStore)
        .restaurantId()
    ).toBe('r1')
  })

  it('gives the section pages the same stores as the shell', async () => {
    await open()
    const section = harness.fixture.debugElement.query(
      By.directive(RestaurantEditSectionPageComponent)
    )
    const shell = harness.routeDebugElement!.injector
    for (const token of [
      EditStore,
      RestaurantDetailsStore,
      RestaurantFinancialsStore
    ] as ProviderToken<unknown>[]) {
      expect(section.injector.get(token)).toBe(shell.get(token))
    }
  })

  it('ends edit mode when the shell is left and builds a new store on re-entry', async () => {
    await open()
    const first = edit()
    await go('/restaurants/r1')
    expect(first.phase()).toBe('ended')
    expect(first.endReason()).toBe('left')
    const grantsBefore = grantCalls
    await go(urlOf(''))
    const second = edit()
    expect(second).not.toBe(first)
    expect(second.phase()).toBe('editing')
    // The banner grant is loaded again (guard + the new store).
    expect(grantCalls).toBeGreaterThan(grantsBefore + 1)
    expect(second.grant()?.number).toBe(12)
  })

  it('does not show the lost-edit dialog when the user changes after edit mode was left', async () => {
    await open()
    const dialog = TestBed.inject(UnsavedWorkDialogService)
    const show = jest.spyOn(dialog, 'show').mockResolvedValue()
    await go('/restaurants/r1')
    userId.set('someone-else')
    await settle()
    expect(show).not.toHaveBeenCalled()
    expect(TestBed.inject(Router).url).toBe('/restaurants/r1')
  })

  it('moves focus to the section heading after navigating, not on load', async () => {
    window.scrollTo = jest.fn()
    await open()
    await settle()
    expect(el().contains(document.activeElement)).toBe(false)
    expect(window.scrollTo).not.toHaveBeenCalled()
    await go(urlOf('branches'))
    await settle()
    const h2 = el().querySelector('h2')!
    expect(h2.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(h2)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
    expect(el().querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Restaurant sections'
    )
  })

  it('moves between sections without a question when nothing is unsaved', async () => {
    await open()
    await go(urlOf('branches'))
    expect(confirm).not.toHaveBeenCalled()
    expect(TestBed.inject(Router).url).toBe(urlOf('branches'))
  })

  it('asks before leaving a section with unsaved changes and stays on Stay', async () => {
    await open()
    edit().markDirty('basics', {
      label: 'Basic information',
      getText: () => 'x'
    })
    confirm.mockResolvedValue(false)
    await go(urlOf('branches'))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm.mock.calls[0][0].header).toBe('COMMON.unsaved.leaveTitle')
    expect(TestBed.inject(Router).url).toBe(urlOf(''))
    expect(headings()).toEqual(['Basics'])
    expect(edit().hasUnsaved()).toBe(true)
  })

  it('leaves and discards the unsaved state on Leave', async () => {
    await open()
    edit().markDirty('basics', {
      label: 'Basic information',
      getText: () => 'x'
    })
    confirm.mockResolvedValue(true)
    await go(urlOf('branches'))
    expect(TestBed.inject(Router).url).toBe(urlOf('branches'))
    expect(headings()).toEqual(['Branches'])
    expect(edit().hasUnsaved()).toBe(false)
    expect(edit().sectionState('basics')().status).toBe('pristine')
  })

  it('asks once when leaving the edit pages for the details', async () => {
    await open()
    edit().markDirty('basics', {
      label: 'Basic information',
      getText: () => 'x'
    })
    confirm.mockResolvedValue(true)
    await go('/restaurants/r1')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(TestBed.inject(Router).url).toBe('/restaurants/r1')
  })

  it('redirects a deep link to the read-only details when the grant guard denies it', async () => {
    canContinue = false
    await open(urlOf('branches'))
    expect(warning).toHaveBeenCalledWith('RESTAURANTS.edit.guard.notHolder')
    expect(TestBed.inject(Router).url).toBe('/restaurants/r1')
    expect(el().querySelector('app-edit-banner')).toBeNull()
  })

  it('shows not-found for an unknown edit section', async () => {
    await open(urlOf('nope'))
    expect(text()).toContain(en.COMMON.notFound)
    expect(headings()).toEqual([])
  })
})
