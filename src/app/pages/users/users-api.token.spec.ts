import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { USERS_API } from './users-api'
import { USERS_MOCK_ACTIVE } from './users-mock-active'

describe('USERS_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    expect(TestBed.inject(USERS_MOCK_ACTIVE)).toBe(true)
    const api = TestBed.inject(USERS_API)
    expect(api.constructor.name).toBe('LazyUsersApi')
    // The wrapper reaches the mock through the registry: whatever the mock
    // answers, it is not the "Unknown" ApiError of a missing registry entry.
    const page = await firstValueFrom(
      api.search({ pageNumber: 1, pageSize: 10 })
    ).catch((e: unknown) => e)
    expect((page as { code?: string }).code).not.toBe('Unknown')
    expect((page as { totalCount?: number }).totalCount).toBeGreaterThan(0)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(USERS_API).constructor.name).toBe('UsersHttpService')
  })
})
