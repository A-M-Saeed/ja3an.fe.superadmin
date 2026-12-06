import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { LOOKUPS_API } from './lookups-api'

describe('LOOKUPS_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    const l = await firstValueFrom(TestBed.inject(LOOKUPS_API).getLookups())
    expect(l.cuisines).toHaveLength(21)
    expect(l.priceRanges).toHaveLength(4)
    expect(l.businessTypes).toHaveLength(4)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(LOOKUPS_API).constructor.name).toBe(
      'LookupsHttpService'
    )
  })
})
