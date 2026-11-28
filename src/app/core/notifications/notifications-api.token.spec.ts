import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { MOCK_ADMINS } from '../auth/mock/auth-mock.data'
import { USE_MOCKS } from '../mocks/use-mocks'
import { provideZeroLatencyMocks } from '../mocks/testing/mock-test-providers'
import { installMockStateReset } from '../mocks/testing/reset-mock-state'
import { LanguageService } from '../transloco/language.service'
import { NOTIFICATIONS_API } from './notifications-api'

describe('NOTIFICATIONS_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true },
        {
          provide: AuthService,
          useValue: { userId: signal(MOCK_ADMINS[0].id) }
        },
        { provide: LanguageService, useValue: { lang: signal('en') } }
      ]
    })
    const api = TestBed.inject(NOTIFICATIONS_API)
    expect(await firstValueFrom(api.getMyUnreadCount())).toBeGreaterThan(0)
    expect((await firstValueFrom(api.getMyLatest())).length).toBeGreaterThan(0)
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(NOTIFICATIONS_API).constructor.name).toBe(
      'NotificationsHttpService'
    )
  })
})
