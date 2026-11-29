import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { provideRouter } from '@angular/router'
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
import { Financials } from './restaurant-financials.types'
import { RestaurantDetailsPageComponent } from './restaurant-details.page'
import { RestaurantDetailsStore } from './restaurant-details.store'
import { RestaurantFinancialsStore } from './restaurant-financials.store'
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

describe('RestaurantDetailsPageComponent', () => {
  let fixture: ComponentFixture<RestaurantDetailsPageComponent>
  let detailCalls: number
  let finCalls: number
  const el = (): HTMLElement => fixture.nativeElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const retryButtons = (): HTMLButtonElement[] =>
    Array.from(el().querySelectorAll('button')).filter((b) =>
      (b.textContent ?? '').includes('Retry')
    )

  async function render(
    getDetails: () => Observable<RestaurantDetails>,
    getFinancials: () => Observable<Financials>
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
        RestaurantDetailsPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        RestaurantDetailsStore,
        RestaurantFinancialsStore,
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
    fixture = TestBed.createComponent(RestaurantDetailsPageComponent)
    fixture.componentRef.setInput('restaurantId', 'r1')
    await settle()
  }

  it('renders the header, back link and the seven sections in order', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    expect(el().querySelector('h1')?.textContent).toContain('Diner')
    expect(el().querySelector('.rd__back')?.getAttribute('href')).toBe(
      '/restaurants'
    )
    const ids = Array.from(el().querySelectorAll('.rd__section')).map(
      (s) => s.id
    )
    expect(ids).toEqual([
      'basics',
      'branches',
      'settings',
      'plan',
      'menu-counts',
      'devices',
      'financials'
    ])
    const headings = Array.from(el().querySelectorAll('h2')).map((h) =>
      (h.textContent ?? '').trim()
    )
    expect(headings).toEqual([
      'Basics',
      'Branches',
      'Settings',
      'Current plan',
      'Menu counts',
      'Devices',
      'Shifts and expenses'
    ])
    expect(el().querySelectorAll('.rd__nav a')).toHaveLength(7)
    expect(detailCalls).toBe(1)
    expect(finCalls).toBe(1)
  })

  it('shows no editing control in the six detail sections', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    for (const id of [
      'basics',
      'branches',
      'settings',
      'plan',
      'menu-counts',
      'devices'
    ]) {
      expect(hasEditingControl(el().querySelector('#' + id)!)).toBe(false)
    }
  })

  it('shows one error and one Retry for the six sections while financials stays', async () => {
    let fail = true
    await render(
      () => (fail ? serverError() : of(details())),
      () => of(financials())
    )
    expect(text()).toContain('Could not load the restaurant details.')
    expect(retryButtons()).toHaveLength(1)
    expect(el().querySelector('#basics')).toBeNull()
    expect(el().querySelector('#financials .fin__totals')).not.toBeNull()
    fail = false
    retryButtons()[0].click()
    await settle()
    expect(detailCalls).toBe(2)
    expect(finCalls).toBe(1)
    expect(el().querySelector('#basics')).not.toBeNull()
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

  it('keeps the six sections and shows a compact banner when a refresh fails', async () => {
    let fail = false
    await render(
      () => (fail ? serverError() : of(details())),
      () => of(financials())
    )
    fail = true
    TestBed.inject(RestaurantDetailsStore).refresh()
    await settle()
    expect(el().querySelector('#basics')).not.toBeNull()
    expect(el().querySelector('#devices')).not.toBeNull()
    expect(el().querySelector('.rd__error--banner')).not.toBeNull()
    expect(text()).toContain('Could not load the restaurant details.')
    expect(retryButtons()).toHaveLength(1)
    fail = false
    retryButtons()[0].click()
    await settle()
    expect(el().querySelector('.rd__error--banner')).toBeNull()
  })

  it('keeps the details when only financials fails and retries only it', async () => {
    let fail = true
    await render(
      () => of(details()),
      () => (fail ? serverError() : of(financials()))
    )
    expect(el().querySelector('#basics')).not.toBeNull()
    expect(el().querySelector('#financials')?.textContent).toContain(
      'Could not load shifts and expenses.'
    )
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
    expect(el().querySelector('.rd__section')).toBeNull()
    expect(el().querySelector('.rd__nav')).toBeNull()
    expect(el().querySelector('.rd__back')).not.toBeNull()
  })

  it('gives each section its own empty state', async () => {
    await render(
      () =>
        of(
          details({
            branches: [],
            devices: [],
            currentPlan: null
          })
        ),
      () => of(financials())
    )
    const t = text()
    expect(t).toContain('This restaurant has no branches.')
    expect(t).toContain('This restaurant has no registered devices.')
    expect(t).toContain('There is no current plan.')
    expect(t).toContain('There are no shifts in this period.')
    expect(t).toContain('There are no expenses in this period.')
  })

  it('shows the delivery fee in the restaurant currency', async () => {
    await render(
      () => of(details()),
      () => of(financials())
    )
    expect(el().querySelector('#branches')?.textContent).toContain('15.00 USD')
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
