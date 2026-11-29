import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import {
  RestaurantOption,
  RestaurantOptionsApi
} from '@core/restaurant-options/restaurant-options-api.types'
import { periodFor } from '@shared/models/period'
import { LineChartComponent } from '@shared/components/line-chart/line-chart.component'
import { LineChartData } from '@shared/components/line-chart/line-chart.config'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { RESTAURANTS_SALES_API } from './restaurants-sales-api'
import {
  RestaurantsSalesApi,
  SalesLine,
  SalesResult
} from './restaurants-sales-api.types'
import { RestaurantsSalesPageComponent } from './restaurants-sales.page'
import { RestaurantsSalesStore } from './restaurants-sales.store'

// p-chart needs a canvas, which jsdom does not have: a stand-in keeps the data.
@Component({
  selector: 'app-line-chart',
  template: '<div class="stub-line">{{ ariaLabel() }}</div>',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class LineStub {
  data = input<LineChartData>()
  ariaLabel = input<string>()
}

const OPTIONS: RestaurantOption[] = [
  {
    id: 'a',
    nameEn: 'Alpha',
    nameAr: 'ألفا',
    isActive: true,
    currency: 'EGP',
    branchCount: 2
  },
  {
    id: 'c',
    nameEn: 'Closed',
    nameAr: null,
    isActive: false,
    currency: 'EGP',
    branchCount: 0
  },
  {
    id: 'd',
    nameEn: 'Dollar Diner',
    nameAr: null,
    isActive: true,
    currency: 'USD',
    branchCount: 0
  }
]

const line = (
  key: string,
  kind: SalesLine['kind'],
  sales: number[]
): SalesLine => ({
  key,
  kind,
  restaurantId: kind === 'restaurant' ? key : undefined,
  nameEn: kind === 'restaurant' ? `R ${key}` : null,
  nameAr: null,
  salesPoints: sales,
  netSalesPoints: sales.map((v) => v / 2),
  totalSales: sales.reduce((a, b) => a + b, 0),
  totalNetSales: 0
})

function resultOf(over: Partial<SalesResult> = {}): SalesResult {
  return {
    currency: 'EGP',
    granularity: 'day',
    labels: ['2026-11-01', '2026-11-02'],
    series: [
      line('r1', 'restaurant', [10, 20]),
      line('avg', 'average', [5, 5])
    ],
    averageOf: 3,
    // Deliberately different from the sum of the drawn lines.
    totals: { sales: 1234.5, netSales: 617.25, restaurantCount: 5 },
    ...over
  }
}

describe('RestaurantsSalesPageComponent', () => {
  let fixture: ComponentFixture<RestaurantsSalesPageComponent>
  const el = (): HTMLElement => fixture.nativeElement

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    over: {
      getSales?: () => Observable<SalesResult>
      getOptions?: () => Observable<RestaurantOption[]>
    } = {}
  ): Promise<void> {
    const optionsApi: RestaurantOptionsApi = {
      getOptions: over.getOptions ?? (() => of(OPTIONS)),
      getBranches: () => of([])
    }
    const salesApi: RestaurantsSalesApi = {
      getSales: over.getSales ?? (() => of(resultOf()))
    }
    TestBed.configureTestingModule({
      imports: [
        RestaurantsSalesPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        RestaurantsSalesStore,
        { provide: RESTAURANT_OPTIONS_API, useValue: optionsApi },
        { provide: RESTAURANTS_SALES_API, useValue: salesApi }
      ]
    })
    TestBed.overrideComponent(RestaurantsSalesPageComponent, {
      remove: { imports: [LineChartComponent] },
      add: { imports: [LineStub] }
    })
    fixture = TestBed.createComponent(RestaurantsSalesPageComponent)
    await settle()
  }

  const tiles = (): string[] =>
    Array.from(el().querySelectorAll('app-stat-tile')).map((t) =>
      (t.textContent ?? '').replace(/\s+/g, ' ').trim()
    )
  const charts = (): LineChartData[] =>
    fixture.debugElement
      .queryAll(By.directive(LineStub))
      .map((d) => (d.componentInstance as LineStub).data()!)

  it('renders the toolbar with EGP as the default currency', async () => {
    await render()
    expect(el().querySelector('h1')?.textContent?.trim()).toBe(
      'Restaurants sales'
    )
    expect(el().querySelector('app-currency-select')).not.toBeNull()
    expect(el().querySelector('app-restaurant-picker')).not.toBeNull()
    expect(el().querySelector('app-period-filter')).not.toBeNull()
    expect(el().querySelector('app-branch-filter')).toBeNull()
    const store = TestBed.inject(RestaurantsSalesStore)
    expect(store.currency()).toBe('EGP')
    expect(store.currencies()).toEqual(['EGP', 'USD'])
  })

  it('shows the server totals, not the sum of the drawn lines, in the currency', async () => {
    await render()
    const t = tiles()
    expect(t).toHaveLength(2)
    expect(t[0]).toContain('Total sales')
    expect(t[0]).toContain('1,234.50 EGP')
    expect(t[1]).toContain('Total net sales')
    expect(t[1]).toContain('617.25 EGP')
    expect(t.join(' ')).not.toContain('35.00')
  })

  it('draws the series as received and the average line dashed', async () => {
    await render()
    const [sales, net] = charts()
    expect(sales.series.map((s) => s.label)).toEqual(['R r1', en.SALES.average])
    expect(sales.series.map((s) => s.data)).toEqual([
      [10, 20],
      [5, 5]
    ])
    expect(sales.series.map((s) => !!s.dashed)).toEqual([false, true])
    expect(net.series.map((s) => s.data)).toEqual([
      [5, 10],
      [2.5, 2.5]
    ])
    expect(sales.points).toEqual(['2026-11-01', '2026-11-02'])
    expect(sales.granularity).toBe('day')
  })

  it.each([
    [1, 'total of 1 restaurant', 'إجمالي مطعم واحد'],
    [0, 'total of 0 restaurants', 'إجمالي 0 مطعمًا'],
    [2, 'total of 2 restaurants', 'إجمالي مطعمين'],
    [4, 'total of 4 restaurants', 'إجمالي 4 مطاعم'],
    [12, 'total of 12 restaurants', 'إجمالي 12 مطعمًا']
  ])(
    'labels the totals for %i restaurants in both languages',
    async (n, en_, ar_) => {
      await render({
        getSales: () =>
          of(
            resultOf({ totals: { sales: 1, netSales: 1, restaurantCount: n } })
          )
      })
      expect(tiles()[0]).toContain(en_)
      TestBed.inject(TranslocoService).setActiveLang('ar')
      await settle()
      expect(tiles()[0]).toContain(ar_)
    }
  )

  it('shows the hourly caption and 24 hour points for a single day', async () => {
    const hours = Array.from(
      { length: 24 },
      (_, i) => `${String(i).padStart(2, '0')}:00`
    )
    await render({
      getSales: () =>
        of(
          resultOf({
            granularity: 'hour',
            labels: hours,
            series: [
              line(
                'r1',
                'restaurant',
                hours.map(() => 1)
              )
            ]
          })
        )
    })
    expect(charts()[0].granularity).toBe('hour')
    expect(charts()[0].points).toHaveLength(24)
    expect(el().textContent).toContain(en.SALES.hourlyAxis)
  })

  it('shows the empty state for a period without sales and zero totals', async () => {
    await render({
      getSales: () =>
        of(
          resultOf({
            series: [line('r1', 'restaurant', [0, 0])],
            totals: { sales: 0, netSales: 0, restaurantCount: 3 }
          })
        )
    })
    expect(el().textContent).toContain('No sales in this period')
    expect(el().querySelector('.stub-line')).toBeNull()
    expect(tiles()[0]).toContain('0.00 EGP')
  })

  it('a sales failure shows one error with Retry in charts and totals and keeps the list', async () => {
    let fail = true
    await render({
      getSales: () =>
        fail
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(resultOf())
    })
    expect(el().querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(el().querySelector('app-viz-card')).toBeNull()
    expect(el().querySelector('app-stat-tile')).toBeNull()
    expect(el().querySelector('app-restaurant-picker')).not.toBeNull()
    fail = false
    ;(
      el().querySelector('.sales__error--block button') as HTMLButtonElement
    ).click()
    await settle()
    expect(el().querySelectorAll('.stub-line')).toHaveLength(2)
    expect(tiles()[0]).toContain('1,234.50 EGP')
  })

  it('a failure after a changed period never shows the old figures', async () => {
    let fail = false
    await render({
      getSales: () =>
        fail
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(resultOf())
    })
    expect(tiles()[0]).toContain('1,234.50 EGP')
    fail = true
    TestBed.inject(RestaurantsSalesStore).setPeriod(periodFor('7d'))
    await settle()
    expect(el().textContent).not.toContain('1,234.50')
    expect(el().querySelectorAll('.stub-line')).toHaveLength(0)
    expect(el().querySelectorAll('.sales__error--block button')).toHaveLength(1)
    expect(el().querySelectorAll('app-restaurant-picker')).toHaveLength(1)
  })

  it('a series without names shows the unnamed label, never the raw key', async () => {
    await render({
      getSales: () =>
        of(
          resultOf({
            series: [
              {
                ...line('9f3c-guid', 'restaurant', [1, 2]),
                nameEn: null,
                nameAr: null
              }
            ]
          })
        )
    })
    expect(charts()[0].series.map((s) => s.label)).toEqual([en.SALES.unnamed])
  })

  it('a restaurant list failure has its own Retry and never blanks the charts', async () => {
    let fail = true
    await render({
      getOptions: () =>
        fail
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(OPTIONS)
    })
    expect(el().querySelector('app-restaurant-picker')).toBeNull()
    expect(
      el().querySelector('.sales__field--restaurants [role="alert"]')
    ).not.toBeNull()
    expect(el().querySelectorAll('.stub-line')).toHaveLength(2)
    expect(el().querySelector('app-viz-card [role="alert"]')).toBeNull()
    fail = false
    ;(
      el().querySelector(
        '.sales__field--restaurants button'
      ) as HTMLButtonElement
    ).click()
    await settle()
    expect(el().querySelector('app-restaurant-picker')).not.toBeNull()
  })

  it('shows the branch filter only for one restaurant with branches', async () => {
    await render()
    const store = TestBed.inject(RestaurantsSalesStore)
    store.selectRestaurants(['c'])
    await settle()
    expect(el().querySelector('app-branch-filter')).toBeNull()
    store.selectRestaurants(['a'])
    await settle()
    expect(el().querySelector('app-branch-filter')).not.toBeNull()
    store.selectRestaurants(['a', 'c'])
    await settle()
    expect(el().querySelector('app-branch-filter')).toBeNull()
  })

  it('never uses the word profit in either language', async () => {
    await render()
    const transloco = TestBed.inject(TranslocoService)
    for (const lang of ['en', 'ar']) {
      transloco.setActiveLang(lang)
      await settle()
      const text = (el().textContent ?? '').toLowerCase()
      expect(text).not.toMatch(/profit|ربح|أرباح/)
    }
  })
})
