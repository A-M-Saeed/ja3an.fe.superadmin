import { TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import {
  Router,
  provideRouter,
  withComponentInputBinding
} from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { LOOKUPS_API } from '@core/lookups/lookups-api'
import { LookupsStore } from '@core/lookups/lookups.store'
import {
  MAP_ADAPTER_FACTORY,
  type MapAdapter,
  type MapAdapterFactory,
  type MapPoint
} from '@shared/components/zones-map/map-adapter'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { RESTAURANTS_API } from './restaurants-api'
import { RestaurantsApi } from './restaurants-api.types'
import { RestaurantDetails } from './restaurant-details.types'
import { RestaurantDetailsStore } from './restaurant-details.store'
import { Financials } from './restaurant-financials.types'
import { RESTAURANTS_ROUTES } from './restaurants.routes'
import {
  hasEditingControl,
  makeBasics,
  makeBranch,
  makeDevice,
  makeSettings
} from './restaurants-testing'

class FakeMapAdapter implements MapAdapter {
  readonly clicked$ = new Subject<MapPoint>().asObservable()
  setView = jest.fn()
  fitBounds = jest.fn()
  drawPolygons = jest.fn()
  setMarker = jest.fn()
  moveMarker = jest.fn()
  destroy = jest.fn()
}

const details = (over: Partial<RestaurantDetails> = {}): RestaurantDetails => ({
  id: 'r1',
  isActive: true,
  basics: makeBasics(),
  settings: makeSettings({ currency: 'USD' }),
  branches: [makeBranch()],
  currentPlan: {
    productNameAr: 'جعان',
    productNameEn: 'Ja3an',
    isPaid: true
  },
  menuCounts: { items: 12, categories: 3 },
  devices: [makeDevice()],
  ...over
})

const financials = (over: Partial<Financials> = {}): Financials => ({
  from: '2026-11-01',
  to: '2026-11-30',
  currency: 'USD',
  shifts: [],
  expenses: [],
  totals: { shiftCount: 7, totalSales: 1000, expensesTotal: 50 },
  isTruncated: false,
  ...over
})

const notFound = (): Observable<never> =>
  throwError(() => new ApiError({ status: 404, code: 'Restaurant.NotFound' }))
const serverError = (): Observable<never> =>
  throwError(() => new ApiError({ status: 500, code: 'Server.Error' }))

/** The section pages: URL segment and heading. */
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
  '/restaurants/r1' + (path ? '/' + path : '')

describe('Restaurant details (one page per section)', () => {
  let harness: RouterTestingHarness
  let detailCalls: number
  let finCalls: number
  let startLang: 'en' | 'ar' = 'en'
  beforeEach(() => {
    startLang = 'en'
    window.scrollTo = jest.fn()
  })
  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')

  async function settle(): Promise<void> {
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  const retryButtons = (): HTMLButtonElement[] =>
    Array.from(el().querySelectorAll('button')).filter((b) =>
      (b.textContent ?? '').includes('Retry')
    )
  const headings = (): string[] =>
    Array.from(el().querySelectorAll('h2')).map((h) =>
      (h.textContent ?? '').trim()
    )

  async function render(
    getDetails: () => Observable<RestaurantDetails>,
    getFinancials: () => Observable<Financials>,
    url = '/restaurants/r1'
  ): Promise<void> {
    detailCalls = 0
    finCalls = 0
    const api = {
      getDetails: () => {
        detailCalls++
        return getDetails()
      },
      getFinancials: () => {
        finCalls++
        return getFinancials()
      }
    } as unknown as RestaurantsApi
    const factory: MapAdapterFactory = () =>
      Promise.resolve(new FakeMapAdapter())
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: {
            availableLangs: ['en', 'ar'],
            defaultLang: startLang
          }
        })
      ],
      providers: [
        provideNoopAnimations(),
        provideRouter(
          [{ path: 'restaurants', children: RESTAURANTS_ROUTES }],
          withComponentInputBinding()
        ),
        LookupsStore,
        { provide: RESTAURANTS_API, useValue: api },
        {
          provide: LOOKUPS_API,
          useValue: {
            getLookups: () =>
              of({ cuisines: [], priceRanges: [], businessTypes: [] })
          }
        },
        { provide: MAP_ADAPTER_FACTORY, useValue: factory }
      ]
    })
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(url)
    await settle()
  }

  const go = async (url: string): Promise<void> => {
    await harness.navigateByUrl(url)
    await settle()
  }

  /** The route-scoped details store of the open restaurant. */
  const store = (): RestaurantDetailsStore =>
    harness.routeDebugElement!.injector.get(RestaurantDetailsStore)

  it('opens on the Basics content with the name, back link and section nav', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    expect(el().querySelector('h1')?.textContent).toContain('Diner')
    expect(el().querySelector('.rd__back')?.getAttribute('href')).toBe(
      '/restaurants'
    )
    expect(headings()).toEqual(['Basics'])
    const links = Array.from(el().querySelectorAll('.rsn__link'))
    expect(links.map((a) => (a.textContent ?? '').trim())).toEqual(
      PAGES.map((p) => p[1])
    )
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      PAGES.map((p) => urlOf(p[0]))
    )
    expect(finCalls).toBe(0)
  })

  it.each(PAGES)(
    'opens /restaurants/r1/%s as its own page with only that section',
    async (path, heading) => {
      await render(
        () => of(details()),
        () => of(financials()),
        urlOf(path)
      )
      expect(headings()).toEqual([heading])
      expect(el().querySelector('h1')?.textContent).toContain('Diner')
      const current = el().querySelectorAll('.rsn__link--active')
      expect(current).toHaveLength(1)
      expect(current[0].textContent).toContain(heading)
      expect(current[0].getAttribute('aria-current')).toBe('page')
      expect(el().querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    }
  )

  it('shows no editing control in the detail sections', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    for (const [path] of PAGES.filter((p) => p[0] !== 'shifts')) {
      await go(urlOf(path))
      const page = el().querySelector<HTMLElement>(
        'app-restaurant-section-page'
      )!
      expect(hasEditingControl(page)).toBe(false)
    }
  })

  it('loads the details once while switching sections, financials only on its page', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    await go(urlOf('branches'))
    await go(urlOf('devices'))
    await go(urlOf(''))
    expect(detailCalls).toBe(1)
    expect(finCalls).toBe(0)
    await go(urlOf('shifts'))
    expect(finCalls).toBe(1)
    await go(urlOf('plan'))
    await go(urlOf('shifts'))
    expect(finCalls).toBe(1)
    expect(detailCalls).toBe(1)
  })

  it('reloads the details when the restaurant id changes', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    await go('/restaurants/r2/branches')
    expect(detailCalls).toBe(2)
    await go('/restaurants/r2/shifts')
    expect(finCalls).toBe(1)
  })

  it('keeps a deep link on its section', async () => {
    await render(
      () => of(details()),
      () => of(financials()),
      urlOf('devices')
    )
    expect(headings()).toEqual(['Devices'])
    expect(TestBed.inject(Router).url).toBe(urlOf('devices'))
  })

  it('shows not-found for an unknown section', async () => {
    await render(
      () => of(details()),
      () => of(financials()),
      urlOf('nope')
    )
    expect(text()).toContain(en.COMMON.notFound)
    expect(headings()).toEqual([])
  })

  it('shows one error and one Retry for the detail sections while Shifts stays', async () => {
    let fail = true
    await render(
      () => (fail ? serverError() : of(details())),
      () => of(financials())
    )
    expect(text()).toContain('Could not load the restaurant details.')
    expect(retryButtons()).toHaveLength(1)
    expect(el().querySelector('app-basics-section')).toBeNull()
    await go(urlOf('shifts'))
    expect(el().querySelector('.fin__totals')).not.toBeNull()
    expect(text()).not.toContain('Could not load the restaurant details.')
    await go(urlOf(''))
    fail = false
    retryButtons()[0].click()
    await settle()
    expect(detailCalls).toBe(2)
    expect(el().querySelector('app-basics-section')).not.toBeNull()
    expect(retryButtons()).toHaveLength(0)
  })

  it('shows a neutral title with no skeleton when the first load fails', async () => {
    await render(
      () => serverError(),
      () => of(financials())
    )
    const h1 = el().querySelector('h1')!
    expect(h1.textContent).toContain('Restaurants')
    expect(h1.querySelector('p-skeleton')).toBeNull()
    expect(h1.textContent).not.toContain('Loading')
  })

  it('keeps the section and shows a compact banner when a refresh fails', async () => {
    let fail = false
    await render(
      () => (fail ? serverError() : of(details())),
      () => of(financials())
    )
    fail = true
    store().refresh()
    await settle()
    expect(el().querySelector('app-basics-section')).not.toBeNull()
    expect(el().querySelector('.rds__error--banner')).not.toBeNull()
    expect(retryButtons()).toHaveLength(1)
    fail = false
    retryButtons()[0].click()
    await settle()
    expect(el().querySelector('.rds__error--banner')).toBeNull()
  })

  it('keeps the details when only financials fails and retries only it', async () => {
    let fail = true
    await render(
      () => of(details()),
      () => (fail ? serverError() : of(financials())),
      urlOf('shifts')
    )
    expect(text()).toContain('Could not load shifts and expenses.')
    expect(retryButtons()).toHaveLength(1)
    fail = false
    retryButtons()[0].click()
    await settle()
    expect(detailCalls).toBe(1)
    expect(finCalls).toBe(2)
  })

  it('replaces the page body with "restaurant not found" on a 404', async () => {
    await render(
      () => notFound(),
      () => notFound()
    )
    expect(text()).toContain('Restaurant not found.')
    expect(el().querySelector('.rsn')).toBeNull()
    expect(el().querySelector('.rd__back')).not.toBeNull()
  })

  it('gives each section its own empty state', async () => {
    await render(
      () => of(details({ branches: [], devices: [], currentPlan: null })),
      () => of(financials())
    )
    await go(urlOf('branches'))
    expect(text()).toContain('This restaurant has no branches.')
    await go(urlOf('devices'))
    expect(text()).toContain('This restaurant has no registered devices.')
    await go(urlOf('plan'))
    expect(text()).toContain('There is no current plan.')
    await go(urlOf('shifts'))
    expect(text()).toContain('There are no shifts in this period.')
    expect(text()).toContain('There are no expenses in this period.')
  })

  it('shows the delivery fee in the restaurant currency', async () => {
    await render(
      () => of(details()),
      () => of(financials()),
      urlOf('branches')
    )
    expect(text()).toContain('15.00 USD')
  })

  it('shows the nav labels in Arabic and keeps one current section', async () => {
    startLang = 'ar'
    await render(
      () => of(details()),
      () => of(financials()),
      urlOf('plan')
    )
    await settle()
    const labels = Array.from(el().querySelectorAll('.rsn__link')).map((a) =>
      (a.textContent ?? '').trim()
    )
    expect(labels[0]).toBe(ar.RESTAURANTS.sections.basics)
    expect(labels[3]).toBe(ar.RESTAURANTS.sections.plan)
    const current = el().querySelectorAll('.rsn__link--active')
    expect(current).toHaveLength(1)
    expect(current[0].textContent).toContain(ar.RESTAURANTS.sections.plan)
  })

  it('renders no forbidden data', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    const t = text().toLowerCase()
    for (const word of ['token', 'password', 'ip address', 'mac address']) {
      expect(t).not.toContain(word)
    }
  })
})
