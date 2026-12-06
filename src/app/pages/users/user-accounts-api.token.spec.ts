import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { USE_MOCKS } from '@core/mocks/use-mocks'
import { USER_ACCOUNTS_API } from './user-accounts-api'

describe('USER_ACCOUNTS_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true },
        {
          provide: MockAdminService,
          useValue: {
            currentAdminId: () => '11111111-1111-4111-8111-aaaaaaaaaaa1'
          }
        }
      ]
    })
    const api = TestBed.inject(USER_ACCOUNTS_API)
    expect(api.constructor.name).toBe('LazyUserAccountsApi')
    const e = await firstValueFrom(api.getOwner('not-a-guid')).catch(
      (x: unknown) => x
    )
    // Reached the mock: its own not-found, not the registry's "Unknown".
    expect((e as { code?: string }).code).toBe('SuperAdmin.Users.NotFound')
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(USER_ACCOUNTS_API).constructor.name).toBe(
      'UserAccountsHttpService'
    )
  })
})
