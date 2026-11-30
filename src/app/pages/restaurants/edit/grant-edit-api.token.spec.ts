import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { GRANT_EDIT_API, createGrantEditApi } from './grant-edit-api'
import { GRANT_EDIT_MOCK_ACTIVE } from './grant-edit-mock-active'

describe('GRANT_EDIT_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    expect(TestBed.inject(GRANT_EDIT_MOCK_ACTIVE)).toBe(true)
    const api = TestBed.inject(GRANT_EDIT_API)
    expect(api.constructor.name).toBe('LazyGrantEditApi')
    // The mock answered (not the registry's `Unknown` placeholder).
    const err = await firstValueFrom(
      api.deactivateDevice('00000000-0000-4000-8000-0000000000ff', 'x')
    ).catch((e: unknown) => e as { code?: string })
    expect((err as { code?: string }).code).toBe('Grant.NotFound')
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(GRANT_EDIT_API).constructor.name).toBe(
      'GrantEditHttpService'
    )
  })

  it('createGrantEditApi works as a route provider factory', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_MOCKS, useValue: false },
        { provide: GRANT_EDIT_API, useFactory: createGrantEditApi }
      ]
    })
    expect(TestBed.inject(GRANT_EDIT_API).constructor.name).toBe(
      'GrantEditHttpService'
    )
  })
})
