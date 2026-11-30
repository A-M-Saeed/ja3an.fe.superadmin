import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { RESTAURANTS_REVENUE_API } from './restaurants-revenue-api'
import { DashboardQuery } from './restaurants-revenue-api.types'
import { RESTAURANTS_REVENUE_MOCK_ACTIVE } from './restaurants-revenue-mock-active'

describe('RESTAURANTS_REVENUE_API token', () => {
  installMockStateReset()
  const query: DashboardQuery = {
    from: '2026-11-01',
    to: '2026-11-01',
    currency: 'EGP',
    restaurantIds: [],
    branchIds: []
  }

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    expect(TestBed.inject(RESTAURANTS_REVENUE_MOCK_ACTIVE)).toBe(true)
    const api = TestBed.inject(RESTAURANTS_REVENUE_API)
    expect(api.constructor.name).toBe('LazyRestaurantsRevenueApi')
    // Whatever the mock answers, it is not the "Unknown" ApiError of a
    // missing registry entry.
    const result = await firstValueFrom(api.getOverview(query)).catch(
      (e: unknown) => e
    )
    expect((result as { code?: string }).code).not.toBe('Unknown')
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(RESTAURANTS_REVENUE_API).constructor.name).toBe(
      'RestaurantsRevenueHttpService'
    )
  })
})
