import type { Injector } from '@angular/core'
import { AuthService } from '../../auth/auth.service'
import { FixedCaptchaToken } from '../../auth/recaptcha/fixed-captcha-token'
import { setMockAuthFailureHandler } from '../mock-failure-guard'
import {
  clearMockCallLog,
  mockCallCounts,
  mockCallEntries
} from './mock-request-log'

/** Captcha token reported in mock mode, where no Google script is loaded. */
const OFFLINE_CAPTCHA_TOKEN = 'offline-recaptcha-token'

export interface SaMockLogHelper {
  counts(): Record<string, number>
  entries(): { call: string; count: number }[]
  clear(): void
}

/**
 * Installs the mock-only dev tools: the console helper `window.saMockLog`
 * (later also `window.saMockClock`, FE-T314) and the bridge that lets a mock
 * 401 or 403 reach session handling (mocks bypass `HttpClient`, so the error
 * interceptor never sees them). Only reachable through
 * `core/mocks/mock-registry.ts`.
 */
export function installMockDevTools(injector: Injector): void {
  const helper: SaMockLogHelper = {
    counts: mockCallCounts,
    entries: mockCallEntries,
    clear: clearMockCallLog
  }
  ;(window as unknown as Record<string, unknown>)['saMockLog'] = helper

  // The login page then needs no reCAPTCHA challenge to enable its button.
  injector.get(FixedCaptchaToken).token.set(OFFLINE_CAPTCHA_TOKEN)

  setMockAuthFailureHandler((failure) => {
    const auth = injector.get(AuthService)
    if (failure === 'unauthenticated') void auth.expireSession()
    else void auth.signOutForbidden()
  })
}
