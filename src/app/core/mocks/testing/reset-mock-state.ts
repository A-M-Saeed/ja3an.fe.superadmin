import { resetMockClock } from '../mock-clock'
import { resetSuperAdminMockState } from '../mock-store'

// Jest globals; the app tsconfig has no jest types and compiles this file.
declare const beforeEach: (fn: () => void) => void
declare const afterEach: (fn: () => void) => void

function clearSaKeys(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith('sa_')) keys.push(k)
    }
    keys.forEach((k) => localStorage.removeItem(k))
  } catch {
    // storage unavailable
  }
}

function reset(): void {
  resetSuperAdminMockState()
  clearSaKeys()
  resetMockClock()
}

/** Call once at the top of a spec: resets mock state around every test. */
export function installMockStateReset(): void {
  beforeEach(reset)
  afterEach(reset)
}
