import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { STORAGE_KEYS } from '@core/storage/storage-keys'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { RESTAURANTS_API } from './restaurants-api'
import {
  RestaurantListItem,
  RestaurantsApi,
  RestaurantsPage,
  RestaurantsQuery
} from './restaurants-api.types'
import { RestaurantsListPageComponent } from './restaurants-list.page'
import { RestaurantsListStore } from './restaurants-list.store'

const item = (id: string, over: Partial<RestaurantListItem> = {}) => ({
  id,
  nameEn: `Rest ${id}`,
  nameAr: null,
  logoUrl: null,
  planNameEn: 'Ja3an',
  planNameAr: null,
  isPaid: true,
  isActive: true,
  branchCount: 2,
  ...over
})

const page = (
  items: RestaurantListItem[],
  totalCount = items.length
): RestaurantsPage => ({
  items,
  totalCount,
  pageNumber: 1,
  pageSize: 20
})

describe('RestaurantsListPageComponent', () => {
  let fixture: ComponentFixture<RestaurantsListPageComponent>
  let queries: RestaurantsQuery[]
  const el = (): HTMLElement => fixture.nativeElement

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    getList: (q: RestaurantsQuery) => Observable<RestaurantsPage>
  ): Promise<void> {
    queries = []
    const api = {
      getList: (q: RestaurantsQuery) => {
        queries.push(q)
        return getList(q)
      }
    } as unknown as RestaurantsApi
    TestBed.configureTestingModule({
      imports: [
        RestaurantsListPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideRouter([]),
        RestaurantsListStore,
        { provide: RESTAURANTS_API, useValue: api }
      ]
    })
    fixture = TestBed.createComponent(RestaurantsListPageComponent)
    await settle()
  }

  beforeEach(() => localStorage.removeItem(STORAGE_KEYS.view))
  afterEach(() => jest.useRealTimers())

  it('shows the title, cards by default and the total', async () => {
    await render(() => of(page([item('a'), item('b')], 45)))
    expect(el().querySelector('h1')?.textContent).toContain('Restaurants')
    expect(el().querySelectorAll('app-restaurant-card')).toHaveLength(2)
    expect(el().querySelector('app-restaurant-row')).toBeNull()
    expect(el().querySelector('app-paginator')?.textContent).toContain('45')
  })

  it('limits the search box to 100 characters', async () => {
    await render(() => of(page([item('a')])))
    const input = el().querySelector('input[type="search"]')!
    expect(input.getAttribute('maxlength')).toBe('100')
  })

  it('searches after the debounce with the trimmed text', async () => {
    await render(() => of(page([item('a')])))
    jest.useFakeTimers()
    const input = el().querySelector<HTMLInputElement>('input[type="search"]')!
    input.value = '  grill  '
    input.dispatchEvent(new Event('input'))
    jest.advanceTimersByTime(500)
    jest.useRealTimers()
    await settle()
    expect(queries[queries.length - 1].q).toBe('grill')
  })

  it('switches to rows and remembers the view', async () => {
    await render(() => of(page([item('a'), item('b')])))
    const rowsBtn = Array.from(
      el().querySelectorAll<HTMLElement>(
        'p-selectbutton [role="radio"], p-selectbutton .p-togglebutton'
      )
    ).find((b) => (b.textContent ?? '').includes('Rows'))!
    rowsBtn.click()
    await settle()
    expect(el().querySelectorAll('app-restaurant-row')).toHaveLength(2)
    expect(el().querySelector('app-restaurant-card')).toBeNull()
    expect(localStorage.getItem(STORAGE_KEYS.view)).toBe('rows')
  })

  it('restores the remembered rows view', async () => {
    localStorage.setItem(STORAGE_KEYS.view, 'rows')
    await render(() => of(page([item('a')])))
    expect(el().querySelectorAll('app-restaurant-row')).toHaveLength(1)
  })

  it('shows the empty state', async () => {
    await render(() => of(page([])))
    expect(el().textContent).toContain('No matching restaurants.')
  })

  it('shows an error with Retry that reloads', async () => {
    let fail = true
    await render(() =>
      fail
        ? throwError(() => new ApiError({ status: 500, code: 'Server.Error' }))
        : of(page([item('a')]))
    )
    const retry = Array.from(el().querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Retry')
    )!
    expect(retry).toBeTruthy()
    fail = false
    retry.click()
    await settle()
    expect(el().querySelectorAll('app-restaurant-card')).toHaveLength(1)
  })

  it('a logo error reloads the list once through the store', async () => {
    await render(() => of(page([item('a', { logoUrl: 'https://x/l.png' })])))
    const before = queries.length
    const img = el().querySelector('img')!
    img.dispatchEvent(new Event('error'))
    img.dispatchEvent(new Event('error'))
    await settle()
    expect(queries.length).toBe(before + 1)
  })
})
