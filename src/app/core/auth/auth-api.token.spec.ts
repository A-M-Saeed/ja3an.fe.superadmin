import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { USE_MOCKS } from '../mocks/use-mocks'
import { provideZeroLatencyMocks } from '../mocks/testing/mock-test-providers'
import { installMockStateReset } from '../mocks/testing/reset-mock-state'
import { AUTH_API } from './auth-api'
import { MOCK_ADMINS } from './mock/auth-mock.data'

describe('AUTH_API token', () => {
  installMockStateReset()

  it('is the mock (loaded through the registry) when the flag is on', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: USE_MOCKS, useValue: true }
      ]
    })
    const api = TestBed.inject(AUTH_API)
    expect(api.constructor.name).not.toBe('AuthHttpService')
    const value = await firstValueFrom(
      api.login({
        userName: MOCK_ADMINS[0].email,
        password: MOCK_ADMINS[0].password,
        rememberMe: false,
        recaptchaToken: ''
      })
    )
    expect(value.accessToken).toBeTruthy()
  })

  it('is the HTTP service when the flag is off', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: USE_MOCKS, useValue: false }]
    })
    expect(TestBed.inject(AUTH_API).constructor.name).toBe('AuthHttpService')
  })
})
