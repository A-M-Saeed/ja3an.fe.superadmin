import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { of } from 'rxjs'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import { RestaurantOptionsApi } from '@core/restaurant-options/restaurant-options-api.types'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { RESTAURANTS_REVENUE_API } from './restaurants-revenue-api'
import { RestaurantsRevenuePageComponent } from './restaurants-revenue.page'
import {
  REFRESH_INTERVAL_MS,
  RestaurantsRevenueStore
} from './restaurants-revenue.store'

describe('RestaurantsRevenuePageComponent lifecycle', () => {
  afterEach(() => jest.useRealTimers())

  it('makes no further requests after the page is destroyed', () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
    let overviewCalls = 0
    const never = () => of()
    const optionsApi: RestaurantOptionsApi = {
      getOptions: () => of([]),
      getBranches: () => of([])
    }
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        { provide: RESTAURANT_OPTIONS_API, useValue: optionsApi },
        {
          provide: RESTAURANTS_REVENUE_API,
          useValue: {
            getOverview: () => {
              overviewCalls++
              return never()
            },
            getOperations: never,
            getHeatmap: never,
            getTopItems: never,
            getRestaurantsRanking: never
          }
        }
      ]
    })
    const fixture: ComponentFixture<RestaurantsRevenuePageComponent> =
      TestBed.createComponent(RestaurantsRevenuePageComponent)
    // The store is the page's own, not a root singleton.
    const store = fixture.debugElement.injector.get(RestaurantsRevenueStore)
    expect(
      TestBed.inject(RestaurantsRevenueStore, null, { optional: true })
    ).toBeNull()
    fixture.detectChanges()
    jest.advanceTimersByTime(REFRESH_INTERVAL_MS)
    const afterOne = overviewCalls
    expect(afterOne).toBeGreaterThan(1)
    const spy = jest.spyOn(store, 'stopAutoRefresh')
    fixture.destroy()
    expect(spy).toHaveBeenCalled()
    jest.advanceTimersByTime(REFRESH_INTERVAL_MS * 3)
    expect(overviewCalls).toBe(afterOne)
  })
})
