import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input
} from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { RESTAURANTS_SEED } from '@core/mocks/seed/restaurants-seed'
import {
  LineTooltip,
  RevenueLineChartComponent
} from '@shared/components/charts/revenue-line-chart/revenue-line-chart.component'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { RevenueCardComponent } from './components/revenue-card.component'
import { RESTAURANTS_REVENUE_API } from './restaurants-revenue-api'
import {
  OverviewResult,
  RestaurantsRevenueApi
} from './restaurants-revenue-api.types'
import { RestaurantsRevenueMockService } from './mock/restaurants-revenue-mock.service'
import { RestaurantsRevenuePageComponent } from './restaurants-revenue.page'
import { RestaurantsRevenueStore } from './restaurants-revenue.store'

// A canvas is not available in jsdom: a stand-in keeps the data it is given.
@Component({
  selector: 'app-revenue-line-chart',
  template:
    '<div class="stub-line" [attr.data-average]="average().length" [attr.data-lines]="lines().length" [attr.data-current]="current().length">{{ ariaLabel() }}</div>',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class LineStub {
  labels = input<string[]>([])
  current = input<number[]>([])
  previous = input<(number | null)[]>([])
  average = input<(number | null)[]>([])
  lines = input<{ data: (number | null)[] }[]>([])
  tooltipFor = input<(i: number) => LineTooltip | null>(() => null)
  rtl = input(false)
  themeKey = input('')
  play = input(0)
  ariaLabel = input('')
}

const pause = (ms = 25): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

// Rendering the whole dashboard (jsdom, many cards) takes ~1.5 s alone and
// well over the 5 s default when the parallel workers saturate the machine.
jest.setTimeout(30000)

describe('RestaurantsRevenuePageComponent', () => {
  installMockStateReset()
  let fixture: ComponentFixture<RestaurantsRevenuePageComponent>
  let store: RestaurantsRevenueStore
  const el = (): HTMLElement => fixture.nativeElement
  const q = (selector: string): HTMLElement | null =>
    el().querySelector(selector)
  const alSham = RESTAURANTS_SEED.find(
    (r) => r.nameEn === 'Al Sham Restaurant'
  )!

  async function settle(until: () => boolean = () => true): Promise<void> {
    const resources = (): { status: string }[] => [
      store.overviewRes(),
      store.operationsRes(),
      store.heatmapRes(),
      store.topItemsRes(),
      store.rankingRes()
    ]
    const deadline = Date.now() + 10000
    let quiet = 0
    // Wait for the real condition (no resource loading, overview resolved),
    // seen on two consecutive passes, instead of a fixed delay.
    while (Date.now() < deadline && quiet < 2) {
      fixture.detectChanges()
      await fixture.whenStable()
      await pause(5)
      const all = resources()
      const done =
        store.overviewRes().status !== 'idle' &&
        all.every((r) => r.status !== 'loading') &&
        !store.refreshing() &&
        until()
      quiet = done ? quiet + 1 : 0
    }
    fixture.detectChanges()
  }

  /** The real mock for every call a spec does not replace. */
  async function render(api?: Partial<RestaurantsRevenueApi>): Promise<void> {
    TestBed.configureTestingModule({
      imports: [
        RestaurantsRevenuePageComponent,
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
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true },
        RestaurantsRevenueStore,
        ...(api
          ? [
              {
                provide: RESTAURANTS_REVENUE_API,
                useFactory: (): RestaurantsRevenueApi => {
                  const real = inject(RestaurantsRevenueMockService)
                  return {
                    getOverview: (query) => real.getOverview(query),
                    getOperations: (query) => real.getOperations(query),
                    getHeatmap: (query) => real.getHeatmap(query),
                    getTopItems: (query) => real.getTopItems(query),
                    getRestaurantsRanking: (query) =>
                      real.getRestaurantsRanking(query),
                    ...api
                  }
                }
              }
            ]
          : [])
      ]
    })
    TestBed.overrideComponent(RevenueCardComponent, {
      remove: { imports: [RevenueLineChartComponent] },
      add: { imports: [LineStub] }
    })
    fixture = TestBed.createComponent(RestaurantsRevenuePageComponent)
    store = fixture.debugElement.injector.get(RestaurantsRevenueStore)
    await settle()
  }

  it('renders the dashboard: header, filters, four KPI tiles and every card', async () => {
    await render()
    expect(q('.dash__title')?.textContent).toContain('Restaurants revenue')
    expect(q('app-currency-select')).not.toBeNull()
    expect(q('app-restaurant-picker')).not.toBeNull()
    expect(q('app-period-filter')).not.toBeNull()
    expect(el().querySelectorAll('app-kpi-tile')).toHaveLength(4)
    for (const tag of [
      'app-revenue-card',
      'app-sources-card',
      'app-handling-card',
      'app-busiest-card',
      'app-payments-card',
      'app-restaurants-card'
    ]) {
      expect(q(tag)).not.toBeNull()
    }
    expect(q('.stub-line')).not.toBeNull()
    expect(q('.dash__updated')?.textContent).toContain('Updated just now')
  })

  it('hides the top items card and the branch filter without a selection', async () => {
    await render()
    expect(q('app-top-items-card')).toBeNull()
    expect(q('app-branch-filter')).toBeNull()
  })

  it('shows the average per restaurant, and only its line, without a selection', async () => {
    await render()
    const tiles = Array.from(el().querySelectorAll('app-kpi-tile'))
    expect(tiles[0].textContent).toContain('Revenue')
    expect(tiles[0].textContent).toContain('EGP')
    expect(tiles[0].textContent).toContain('Average per restaurant')
    expect(tiles[1].textContent).toContain('Average per restaurant')
    const stub = q('.stub-line')
    expect(stub?.getAttribute('data-average')).toBe('0')
    expect(stub?.getAttribute('data-lines')).toBe('0')
    expect(Number(stub?.getAttribute('data-current'))).toBeGreaterThan(0)
    expect(q('.legend__line--avg')).toBeNull()
  })

  it('degrades the conversion tile without an error', async () => {
    await render()
    const conversion = el().querySelectorAll('app-kpi-tile')[3]
    expect(conversion.textContent).toContain('Conversion')
    expect(conversion.textContent).toContain("Menu views aren't available yet")
    expect(conversion.textContent).toContain('—')
    expect(q('[role="alert"]')).toBeNull()
  })

  it('shows the top items and branch filter for one restaurant, and hides the ranking', async () => {
    await render()
    store.selectRestaurants([alSham.id])
    await settle(() => !!q('app-top-items-card'))
    expect(q('app-top-items-card')).not.toBeNull()
    expect(q('app-restaurants-card')).toBeNull()
    expect(q('app-branch-filter')).not.toBeNull()
    const tiles = Array.from(el().querySelectorAll('app-kpi-tile'))
    expect(tiles[0].textContent).toContain('Average: ')
    expect(q('.stub-line')?.getAttribute('data-average')).not.toBe('0')
    expect(q('.stub-line')?.getAttribute('data-lines')).toBe('0')
    expect(q('.legend__line--avg')).not.toBeNull()
    store.selectRestaurants([alSham.id, RESTAURANTS_SEED[1].id])
    await settle(() => !q('app-top-items-card'))
    expect(q('app-top-items-card')).toBeNull()
    expect(q('app-branch-filter')).toBeNull()
  })

  it('draws one line per restaurant, with their combined figures, for several', async () => {
    await render()
    store.selectRestaurants([alSham.id, RESTAURANTS_SEED[1].id])
    await settle(() => store.overview()?.series.restaurantLines.length === 2)
    const tiles = Array.from(el().querySelectorAll('app-kpi-tile'))
    expect(tiles[0].textContent).toContain('2 restaurants selected')
    expect(tiles[0].textContent).toContain('Average per restaurant: ')
    const stub = q('.stub-line')
    expect(stub?.getAttribute('data-lines')).toBe('2')
    expect(stub?.getAttribute('data-average')).not.toBe('0')
    expect(el().querySelectorAll('.legend__item')).toHaveLength(3)
    expect(q('app-revenue-card .note')).toBeNull()
  })

  it('shows the empty state instead of the cards when there are no orders', async () => {
    const empty = (): Observable<OverviewResult> =>
      of({
        period: {
          from: '2026-11-01',
          to: '2026-11-02',
          previousFrom: '2026-10-30',
          previousTo: '2026-10-31',
          granularity: 'day',
          timeZone: 'Africa/Cairo',
          comparedUntil: null
        },
        currency: 'EGP',
        restaurantCount: 0,
        kpis: {
          revenue: { current: 0, previous: 0, changePercent: null },
          orders: { current: 0, previous: 0, changePercent: null },
          averageOrder: { current: 0, previous: 0, changePercent: null }
        },
        series: { granularity: 'day', current: [], previous: [] },
        channels: [],
        orderTypes: [],
        payments: {
          cash: { orders: 0, amount: 0 },
          online: { orders: 0, amount: 0 },
          refunded: { orders: 0, amount: 0 }
        },
        platformAverage: {
          restaurantCount: 0,
          kpis: {
            revenue: { current: 0, previous: 0, changePercent: null },
            orders: { current: 0, previous: 0, changePercent: null },
            averageOrder: { current: 0, previous: 0, changePercent: null }
          },
          series: { current: [], previous: [] }
        }
      })
    await render({ getOverview: empty })
    expect(q('app-revenue-empty')).not.toBeNull()
    expect(q('app-revenue-card')).toBeNull()
    expect(q('app-restaurants-card')).toBeNull()
    expect(q('.empty__title')?.textContent).toContain('No orders yet')
  })

  it('shows one failing card with its own retry while the others stay', async () => {
    let failing = true
    await render({
      getOperations: (query) =>
        failing
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : TestBed.inject(RestaurantsRevenueMockService).getOperations(query)
    })
    const card = q('app-handling-card') as HTMLElement
    expect(card.querySelector('[role="alert"]')?.textContent).toContain(
      'The server hit a problem'
    )
    expect(q('app-revenue-card [role="alert"]')).toBeNull()
    expect(q('app-busiest-card [role="alert"]')).toBeNull()
    failing = false
    ;(card.querySelector('.card__retry') as HTMLButtonElement).click()
    await settle()
    expect(
      (q('app-handling-card') as HTMLElement).querySelector('[role="alert"]')
    ).toBeNull()
    expect(q('app-handling-card .meter__fill')).not.toBeNull()
  })

  it('shows the whole-page error with a retry when the overview fails', async () => {
    await render({
      getOverview: () =>
        throwError(() => new ApiError({ status: 500, code: 'Server' }))
    })
    expect(q('app-kpi-tile')).toBeNull()
    expect(q('.dash > app-dash-card [role="alert"]')).not.toBeNull()
  })

  it('refreshes from the button, which re-reads the date', async () => {
    await render()
    const refresh = jest.spyOn(store, 'refresh')
    ;(q('.dash__refresh') as HTMLButtonElement).click()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('switches to Arabic with Latin digits and a right-to-left caption', async () => {
    await render()
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await settle()
    expect(q('.dash__title')?.textContent).toContain('إيرادات المطاعم')
    const text = q('app-kpi-tile')?.textContent ?? ''
    expect(text).toContain('الإيرادات')
    expect(text).toMatch(/[0-9]/)
    expect(text).not.toMatch(/[٠-٩]/)
    expect(q('.dash__caption')?.textContent).toContain('مقارنة')
  })
})
