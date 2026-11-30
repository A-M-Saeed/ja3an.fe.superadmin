import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { NEVER, Observable, of, throwError, firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import { RestaurantOptionsApi } from '@core/restaurant-options/restaurant-options-api.types'
import { LineChartComponent } from '@shared/components/line-chart/line-chart.component'
import { LineChartData } from '@shared/components/line-chart/line-chart.config'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { USERS_API } from './users-api'
import {
  PlanSummary,
  SignUpSeries,
  UsersApi,
  UsersPage,
  UsersSummary
} from './users-api.types'
import { UsersPageComponent } from './users.page'
import { UsersStore } from './users.store'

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

const SUMMARY: UsersSummary = {
  from: '2026-11-01',
  to: '2026-11-29',
  counts: {
    customerAccounts: 1234,
    restaurantOwners: 12,
    restaurantStaff: 34,
    platformUsers: 5
  },
  newSignUps: 77
}
const PLAN: PlanSummary = {
  paidRestaurantUsers: 8,
  freeRestaurantUsers: 21,
  asOf: '2026-11-29T10:00:00+02:00'
}
const SIGNUPS: SignUpSeries = {
  granularity: 'day',
  points: [
    { date: '2026-11-01', count: 3 },
    { date: '2026-11-02', count: 5 }
  ]
}
const PAGE: UsersPage = {
  items: [
    {
      id: 'u1',
      name: 'Mona Ali',
      email: 'mona@example.com',
      roles: ['RestaurantOwner'],
      restaurantId: 'r1',
      restaurantNameAr: 'النيل',
      restaurantNameEn: 'Nile',
      signUpDate: '2026-03-04T10:00:00+02:00',
      isBlocked: false
    }
  ],
  pageNumber: 1,
  pageSize: 20,
  totalCount: 1,
  totalPages: 1
} as UsersPage

const serverError = (): Observable<never> =>
  throwError(() => new ApiError({ status: 500, code: 'Server' }))

describe('UsersPageComponent', () => {
  let fixture: ComponentFixture<UsersPageComponent>
  const el = (): HTMLElement => fixture.nativeElement

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(over: Partial<UsersApi> = {}): Promise<void> {
    const api: UsersApi = {
      getSummary: () => of(SUMMARY),
      getPlanSummary: () => of(PLAN),
      getSignUps: () => of(SIGNUPS),
      search: () => of(PAGE),
      ...over
    }
    const optionsApi: RestaurantOptionsApi = {
      getOptions: () => of([]),
      getBranches: () => of([])
    }
    TestBed.configureTestingModule({
      imports: [
        UsersPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        UsersStore,
        { provide: USERS_API, useValue: api },
        { provide: RESTAURANT_OPTIONS_API, useValue: optionsApi }
      ]
    })
    TestBed.overrideComponent(UsersPageComponent, {
      remove: { imports: [LineChartComponent] },
      add: { imports: [LineStub] }
    })
    fixture = TestBed.createComponent(UsersPageComponent)
    await settle()
  }

  it('asks the table for restaurant owners only', async () => {
    const search = jest.fn(() => of(PAGE))
    await render({ search })
    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({ userType: 'RestaurantOwner' })
    )
    const select = el().querySelectorAll('app-users-filters p-select')
    expect(select.length).toBe(3)
    expect(el().querySelector('app-users-filters p-multiselect')).toBeNull()
    expect(el().querySelector('app-users-table a')?.getAttribute('href')).toBe(
      '/users/owners/u1'
    )
  })

  const charts = (): LineChartData[] =>
    fixture.debugElement
      .queryAll(By.directive(LineStub))
      .map((d) => (d.componentInstance as LineStub).data()!)

  it('renders the title, period filter, figures, plan card, chart, filters and table', async () => {
    await render()
    expect(el().querySelector('h1')?.textContent?.trim()).toBe(
      'Restaurant owners'
    )
    for (const sel of [
      'app-period-filter',
      'app-users-figures',
      'app-plan-summary-card',
      'app-viz-card',
      'app-users-filters',
      'app-users-table'
    ]) {
      expect(el().querySelector(sel)).not.toBeNull()
    }
    expect(el().textContent).toContain('1,234')
    expect(el().querySelector('app-users-figures')?.textContent).not.toContain(
      'Platform users'
    )
    expect(el().textContent).toContain('Mona Ali')
    const [chart] = charts()
    expect(chart.series[0].data).toEqual([3, 5])
    expect(chart.series[0].label).toBe(en.USERS.signUpsChart.series)
  })

  it('has no sort control, no customer rows and no profit wording', async () => {
    await render()
    expect(el().querySelector('[aria-sort]')).toBeNull()
    expect(el().querySelectorAll('th button')).toHaveLength(0)
    expect(el().textContent?.toLowerCase()).not.toContain('profit')
    expect(el().querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('shows the sign-ups empty state for an all-zero period', async () => {
    await render({
      getSignUps: () =>
        of({
          granularity: 'day',
          points: [{ date: '2026-11-01', count: 0 }]
        } as SignUpSeries)
    })
    expect(el().textContent).toContain(en.USERS.signUpsChart.emptyPeriod)
    expect(el().querySelector('.stub-line')).toBeNull()
    expect(el().textContent).toContain('Mona Ali')
  })

  it('a sign-ups failure has its own Retry that reloads only sign-ups', async () => {
    let fail = true
    let summaryCalls = 0
    let tableCalls = 0
    await render({
      getSummary: () => {
        summaryCalls++
        return of(SUMMARY)
      },
      search: () => {
        tableCalls++
        return of(PAGE)
      },
      getSignUps: () => (fail ? serverError() : of(SIGNUPS))
    })
    const card = el().querySelector('app-viz-card')!
    expect(card.querySelector('[role="alert"]')).not.toBeNull()
    expect(el().textContent).toContain('1,234')
    expect(el().querySelector('app-plan-summary-card')?.textContent).toContain(
      '21'
    )
    expect(el().textContent).toContain('Mona Ali')

    const store = TestBed.inject(UsersStore)
    const spy = jest.spyOn(store, 'retrySignUps')
    fail = false
    ;(card.querySelector('[role="alert"] button') as HTMLButtonElement).click()
    await settle()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(summaryCalls).toBe(1)
    expect(tableCalls).toBe(1)
    expect(el().querySelectorAll('.stub-line')).toHaveLength(1)
  })

  it('a never-resolving plan summary leaves everything else rendered', async () => {
    await render({ getPlanSummary: () => NEVER })
    const plan = el().querySelector('app-plan-summary-card')!
    expect(plan.querySelector('p-skeleton, .p-skeleton')).not.toBeNull()
    expect(el().textContent).toContain('1,234')
    expect(el().querySelectorAll('.stub-line')).toHaveLength(1)
    expect(el().textContent).toContain('Mona Ali')
  })

  it('a failing plan summary has its own Retry and blanks nothing else', async () => {
    let fail = true
    await render({ getPlanSummary: () => (fail ? serverError() : of(PLAN)) })
    const plan = el().querySelector('app-plan-summary-card')!
    expect(plan.querySelector('[role="alert"]')).not.toBeNull()
    expect(el().querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(el().textContent).toContain('1,234')
    expect(el().querySelectorAll('.stub-line')).toHaveLength(1)
    expect(el().textContent).toContain('Mona Ali')

    fail = false
    ;(plan.querySelector('[role="alert"] button') as HTMLButtonElement).click()
    await settle()
    expect(plan.querySelector('[role="alert"]')).toBeNull()
    expect(plan.textContent).toContain('21')
  })

  it('a table failure keeps the figures, plan card and chart', async () => {
    await render({ search: () => serverError() })
    expect(el().querySelector('app-users-table [role="alert"]')).not.toBeNull()
    expect(el().textContent).toContain('1,234')
    expect(el().querySelectorAll('.stub-line')).toHaveLength(1)
  })

  it('re-translates the chart series label after a language switch', async () => {
    await render()
    const transloco = TestBed.inject(TranslocoService)
    transloco.setActiveLang('ar')
    await firstValueFrom(transloco.load('ar')) // the language file arrives after the switch
    await settle()
    expect(charts()[0].series[0].label).toBe(ar.USERS.signUpsChart.series)
    transloco.setActiveLang('en')
    await firstValueFrom(transloco.load('ar')) // the language file arrives after the switch
    await settle()
    expect(charts()[0].series[0].label).toBe(en.USERS.signUpsChart.series)
    expect(charts()[0].series[0].label).not.toContain('USERS.')
  })

  it('clear all reloads the table once', async () => {
    let tableCalls = 0
    await render({
      search: () => {
        tableCalls++
        return of(PAGE)
      }
    })
    const store = TestBed.inject(UsersStore)
    store.setPlan('paid')
    store.setIsBlocked(false)
    await settle()
    const before = tableCalls
    el().querySelector<HTMLButtonElement>('.uf__clear button')!.click()
    await settle()
    expect(tableCalls - before).toBe(1)
    expect(store.hasFilters()).toBe(false)
  })

  it('a failed table load under a filter shows the error, not the old rows', async () => {
    let fail = false
    await render({
      search: () => (fail ? serverError() : of(PAGE))
    })
    expect(el().textContent).toContain('Mona Ali')
    fail = true
    TestBed.inject(UsersStore).setPlan('paid')
    await settle()
    expect(el().querySelector('app-users-table [role="alert"]')).not.toBeNull()
    expect(el().querySelectorAll('tbody tr')).toHaveLength(0)
    expect(el().textContent).not.toContain('Mona Ali')
  })

  it('shows a sign-up date range error inline under the filters', async () => {
    await render()
    const store = TestBed.inject(UsersStore) as unknown as {
      _dateErrorCode: { set(v: string): void }
    }
    store._dateErrorCode.set('SuperAdmin.Range.TooLong')
    await settle()
    expect(el().querySelector('.users__date-error')?.textContent).toContain(
      'cannot exceed 366 days'
    )
  })
})
