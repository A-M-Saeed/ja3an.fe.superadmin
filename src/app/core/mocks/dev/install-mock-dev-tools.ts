import type { Injector } from '@angular/core'
import { AuthService } from '../../auth/auth.service'
import { setMockAuthFailureHandler } from '../mock-failure-guard'
import {
  clearMockCallLog,
  mockCallCounts,
  mockCallEntries
} from './mock-request-log'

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

  setMockAuthFailureHandler((failure) => {
    const auth = injector.get(AuthService)
    if (failure === 'unauthenticated') void auth.expireSession()
    else void auth.signOutForbidden()
  })
}
