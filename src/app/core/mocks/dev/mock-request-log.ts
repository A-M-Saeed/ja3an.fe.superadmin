import { mockStore } from '../mock-store'

/**
 * Mock request log: persisted counters per call name. A stand-in for the
 * network panel (mock mode makes no HTTP calls). Reached only from
 * `core/mocks/**`, the domain `mock/` folders and the registry.
 */
const log = mockStore<Record<string, number>>('requestLog')

export interface MockLogEntry {
  call: string
  count: number
}

export function recordMockCall(call: string): void {
  log.update((cur) => ({ ...(cur ?? {}), [call]: (cur?.[call] ?? 0) + 1 }))
}

export function mockCallCounts(): Record<string, number> {
  return { ...(log.get() ?? {}) }
}

export function mockCallEntries(): MockLogEntry[] {
  return Object.entries(mockCallCounts())
    .map(([call, count]) => ({ call, count }))
    .sort((a, b) => a.call.localeCompare(b.call))
}

export function clearMockCallLog(): void {
  log.remove()
}
