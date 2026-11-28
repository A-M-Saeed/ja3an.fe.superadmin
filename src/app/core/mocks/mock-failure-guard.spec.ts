import { ApiError, toApiError } from '../http/api-error'
import { mockCallCounts } from './dev/mock-request-log'
import {
  MockArea,
  MockFlag,
  isForceStale,
  mockGuard,
  setMockAuthFailureHandler
} from './mock-failure-guard'
import { resetSuperAdminMockState } from './mock-store'

const set = (flag: string, v = 'true') =>
  localStorage.setItem(`sa.mock.${flag}`, v)

function outcome(area: MockArea): ApiError | null {
  try {
    mockGuard(area, 'Test.call')
    return null
  } catch (e) {
    return toApiError(e)
  }
}

describe('mockGuard', () => {
  beforeEach(() => resetSuperAdminMockState())
  afterEach(() => setMockAuthFailureHandler(null))

  it('passes through when no flag is set', () => {
    for (const a of [
      'auth',
      'dashboard',
      'planSummary',
      'grants',
      'edit'
    ] as const) {
      expect(outcome(a)).toBeNull()
    }
  })

  it('unauthenticated throws a 401 empty body in every area but auth', () => {
    set('unauthenticated')
    for (const a of ['dashboard', 'planSummary', 'grants', 'edit'] as const) {
      expect(outcome(a)?.status).toBe(401)
    }
  })

  it('the auth area ignores unauthenticated and forbidden', () => {
    set('unauthenticated')
    set('forbidden')
    expect(outcome('auth')).toBeNull()
  })

  it('calls the auth failure handler before throwing, outside auth only', () => {
    const handler = jest.fn()
    setMockAuthFailureHandler(handler)
    set('unauthenticated')
    outcome('auth')
    expect(handler).not.toHaveBeenCalled()
    outcome('grants')
    expect(handler).toHaveBeenCalledWith('unauthenticated')
    localStorage.removeItem('sa.mock.unauthenticated')
    set('forbidden')
    outcome('dashboard')
    expect(handler).toHaveBeenLastCalledWith('forbidden')
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('forbidden throws the 403 permission-denial body', () => {
    set('forbidden')
    const e = outcome('dashboard')
    expect(e?.status).toBe(403)
    expect(e?.permission).toBe('PlatformAdministration')
  })

  it.each<[MockFlag, MockArea, MockArea[]]>([
    ['dashboardFail', 'dashboard', ['auth', 'planSummary', 'grants', 'edit']],
    ['grantsFail', 'grants', ['auth', 'dashboard', 'planSummary', 'edit']],
    ['editFail', 'edit', ['auth', 'dashboard', 'planSummary', 'grants']],
    ['planSummaryFail', 'planSummary', ['auth', 'dashboard', 'grants', 'edit']]
  ])('%s triggers only its own area', (flag, own, others) => {
    set(flag)
    expect(outcome(own)?.status).toBe(500)
    others.forEach((a) => expect(outcome(a)).toBeNull())
  })

  it('dashboardFail can be a network error', () => {
    set('dashboardFail', 'network')
    expect(outcome('dashboard')?.code).toBe('Network')
  })

  it('forceStale is only exposed through isForceStale and never thrown', () => {
    expect(isForceStale()).toBe(false)
    set('forceStale')
    expect(isForceStale()).toBe(true)
    for (const a of [
      'auth',
      'dashboard',
      'planSummary',
      'grants',
      'edit'
    ] as const) {
      expect(outcome(a)).toBeNull()
    }
  })

  it('treats false and 0 as off', () => {
    set('grantsFail', 'false')
    expect(outcome('grants')).toBeNull()
    set('grantsFail', '0')
    expect(outcome('grants')).toBeNull()
  })

  it('records every call by name, even when it throws', () => {
    mockGuard('dashboard', 'Revenue.getSummary')
    set('forbidden')
    expect(outcome('dashboard')).not.toBeNull()
    expect(mockCallCounts()).toEqual({
      'Revenue.getSummary': 1,
      'Test.call': 1
    })
  })

  it('resetSuperAdminMockState clears the flags', () => {
    set('unauthenticated')
    resetSuperAdminMockState()
    expect(outcome('grants')).toBeNull()
  })
})
