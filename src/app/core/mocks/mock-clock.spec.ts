import {
  mockNow,
  onMockClockShift,
  resetMockClock,
  shiftMockClock
} from './mock-clock'
import { resetSuperAdminMockState } from './mock-store'

describe('mock clock', () => {
  beforeEach(() => {
    resetSuperAdminMockState()
  })

  it('adds a persisted shift to Date.now()', () => {
    const before = Date.now()
    shiftMockClock(60_000)
    expect(localStorage.getItem('sa.mock.timeShiftMs')).toBe('60000')
    expect(mockNow() - before).toBeGreaterThanOrEqual(60_000)
    shiftMockClock(60_000)
    expect(localStorage.getItem('sa.mock.timeShiftMs')).toBe('120000')
  })

  it('notifies listeners with the new total and stops after unsubscribe', () => {
    const seen: number[] = []
    const off = onMockClockShift((ms) => seen.push(ms))
    shiftMockClock(1000)
    shiftMockClock(500)
    off()
    shiftMockClock(1)
    expect(seen).toEqual([1000, 1500])
  })

  it('reset returns to real time and notifies', () => {
    const seen: number[] = []
    const off = onMockClockShift((ms) => seen.push(ms))
    shiftMockClock(5000)
    resetMockClock()
    off()
    expect(seen).toEqual([5000, 0])
    expect(localStorage.getItem('sa.mock.timeShiftMs')).toBeNull()
  })
})
