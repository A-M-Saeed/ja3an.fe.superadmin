import { mockStore } from './mock-store'

/**
 * The mock clock: `Date.now()` plus a persisted shift. Every seeded age,
 * expiry, the sweeper and the `serverNow` of mock responses derive from it.
 */
const shift = mockStore<number>('timeShiftMs')

type Listener = (shiftMs: number) => void
const listeners = new Set<Listener>()

export function mockShiftMs(): number {
  const v = shift.get()
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

export function mockNow(): number {
  return Date.now() + mockShiftMs()
}

function setShift(ms: number): void {
  if (ms === 0) shift.remove()
  else shift.set(ms)
  listeners.forEach((l) => l(ms))
}

/** Moves the mock clock by `ms` (added to the persisted shift). */
export function shiftMockClock(ms: number): void {
  setShift(mockShiftMs() + ms)
}

/** Returns the mock clock to real time and notifies listeners. */
export function resetMockClock(): void {
  setShift(0)
}

/** Subscribes to shifts; returns the unsubscribe function. */
export function onMockClockShift(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
