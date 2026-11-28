import type { Injector } from '@angular/core'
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
 * (later also `window.saMockClock`, FE-T314). Only reachable through
 * `core/mocks/mock-registry.ts`.
 */
export function installMockDevTools(injector: Injector): void {
  void injector
  const helper: SaMockLogHelper = {
    counts: mockCallCounts,
    entries: mockCallEntries,
    clear: clearMockCallLog
  }
  ;(window as unknown as Record<string, unknown>)['saMockLog'] = helper
}
