import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { GRANTS_API, createGrantsApi } from './support-requests-api'
import { GRANTS_MOCK_ACTIVE } from './support-requests-mock-active'

describe('GRANTS_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    expect(TestBed.inject(GRANTS_MOCK_ACTIVE)).toBe(true)
    const api = TestBed.inject(GRANTS_API)
    expect(api.constructor.name).toBe('LazyGrantsApi')
    const res = await firstValueFrom(api.getNew()).catch((e: unknown) => e)
    expect((res as { code?: string }).code).not.toBe('Unknown')
    expect(Array.isArray((res as { items?: unknown[] }).items)).toBe(true)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(GRANTS_API).constructor.name).toBe(
      'GrantsHttpService'
    )
  })

  it('createGrantsApi works as a route provider factory', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_MOCKS, useValue: false },
        { provide: GRANTS_API, useFactory: createGrantsApi }
      ]
    })
    expect(TestBed.inject(GRANTS_API).constructor.name).toBe(
      'GrantsHttpService'
    )
  })
})
