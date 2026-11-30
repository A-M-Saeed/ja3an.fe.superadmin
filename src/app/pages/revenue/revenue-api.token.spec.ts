import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { todayInCairo } from '@core/time/cairo-time'
import { REVENUE_API } from './revenue-api'

describe('REVENUE_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    const api = TestBed.inject(REVENUE_API)
    const today = todayInCairo()
    const s = await firstValueFrom(api.getSummary({ from: today, to: today }))
    expect(s.currency).toBe('EGP')
    const r = await firstValueFrom(api.getSeries({ from: today, to: today }))
    expect(r.granularity).toBe('day')
    const d = await firstValueFrom(
      api.getDataQuality({ from: today, to: today })
    )
    expect(d.checks).toHaveLength(6)
    const items = await firstValueFrom(
      api.getDataQualityItems('restaurantMissing', {
        from: today,
        to: today,
        pageNumber: 1,
        pageSize: 10
      })
    )
    expect(items.totalCount).toBe(2)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(REVENUE_API).constructor.name).toBe(
      'RevenueHttpService'
    )
  })
})
