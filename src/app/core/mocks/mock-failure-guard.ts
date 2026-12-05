import { recordMockCall } from './dev/mock-request-log'
import { mockStore } from './mock-store'
import {
  forbidden,
  networkError,
  serverError,
  unauthenticated
} from './mock-responses'

/**
 * Shared mock failure guard. Flags are local-storage keys `sa.mock.<flag>`
 * (names documented in the quickstart). A flag is on when its stored value is
 * present and not `false`, `0` or empty.
 */
export type MockArea = 'auth' | 'dashboard' | 'planSummary' | 'grants' | 'edit'

export const MOCK_FLAGS = [
  'unauthenticated',
  'forbidden',
  'dashboardFail',
  'grantsFail',
  'editFail',
  'planSummaryFail',
  'forceStale',
  /** ResetPassword answers 503: the reset email could not be sent. */
  'resetEmailFail'
] as const
export type MockFlag = (typeof MOCK_FLAGS)[number]

export function isMockFlagOn(flag: MockFlag): boolean {
  const v: unknown = mockStore<unknown>(flag).get()
  return !(v === null || v === false || v === 0 || v === '' || v === 'false')
}

/** Consulted by the grants mock AFTER every more specific check. */
export function isForceStale(): boolean {
  return isMockFlagOn('forceStale')
}

/** Area whose own failure flag (500) applies. */
const AREA_FLAG: Partial<Record<MockArea, MockFlag>> = {
  dashboard: 'dashboardFail',
  planSummary: 'planSummaryFail',
  grants: 'grantsFail',
  edit: 'editFail'
}

export type MockAuthFailure = 'unauthenticated' | 'forbidden'

let authFailureHandler: ((failure: MockAuthFailure) => void) | null = null

/**
 * Mock-only bridge. Mocks bypass `HttpClient`, so the error interceptor never
 * sees a mock 401 or 403. The mock dev tools register a handler here that ends
 * the session the way the interceptor would. Pass `null` to unregister.
 */
export function setMockAuthFailureHandler(
  handler: ((failure: MockAuthFailure) => void) | null
): void {
  authFailureHandler = handler
}

/**
 * Records `call` in the request log, then throws the shape of the first
 * active flag that applies to `area`. `unauthenticated` and `forbidden` apply
 * to every area except `auth` (mock sign-in, refresh and sign-out must keep
 * working so the user can sign back in). Before throwing either one the
 * registered auth failure handler runs. Nothing is thrown when no flag
 * applies.
 */
export function mockGuard(area: MockArea, call: string): void {
  recordMockCall(call)
  if (area !== 'auth') {
    if (isMockFlagOn('unauthenticated')) {
      authFailureHandler?.('unauthenticated')
      throw unauthenticated()
    }
    if (isMockFlagOn('forbidden')) {
      authFailureHandler?.('forbidden')
      throw forbidden()
    }
  }
  const own = AREA_FLAG[area]
  if (own && isMockFlagOn(own)) {
    // A dashboard failure may also appear as a lost connection.
    throw area === 'dashboard' && mockStore<unknown>(own).get() === 'network'
      ? networkError()
      : serverError()
  }
}
