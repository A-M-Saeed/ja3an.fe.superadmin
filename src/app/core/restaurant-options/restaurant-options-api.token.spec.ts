import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { RESTAURANT_OPTIONS_API } from './restaurant-options-api'

describe('RESTAURANT_OPTIONS_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    const api = TestBed.inject(RESTAURANT_OPTIONS_API)
    const list = await firstValueFrom(api.getOptions())
    expect(list).toHaveLength(40)
    const withBranches = list.find((o) => o.branchCount > 0)!
    const branches = await firstValueFrom(api.getBranches(withBranches.id))
    expect(branches).toHaveLength(withBranches.branchCount)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(RESTAURANT_OPTIONS_API).constructor.name).toBe(
      'RestaurantOptionsHttpService'
    )
  })
})
