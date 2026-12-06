import type { Injector } from '@angular/core'
import { ServerClock } from '../../time/server-clock.service'
import { mockNow, resetMockClock, shiftMockClock } from '../mock-clock'

/** Mock-only. Reached through the mock registry, never by production code. */

export interface SaMockClockHelper {
  /** Moves the mock clock forward, e.g. `'2m'`, `'1d'`, `'90s'`, `'3h'`. */
  advance(duration: string): void
  /** Returns the mock clock to real time. */
  reset(): void
}

const UNIT_MS: Record<string, number> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000
}

/** `'2m'` to 120000. Throws on anything that is not `<number><s|m|h|d>`. */
export function parseDuration(text: string): number {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*([smhd])\s*$/i.exec(text)
  if (!m) throw new Error(`saMockClock: bad duration "${text}" (use 2m, 1d)`)
  return Number(m[1]) * UNIT_MS[m[2].toLowerCase()]
}

/**
 * Builds the `window.saMockClock` helper. Every move shifts the mock clock
 * (the sweeper listens to that) and re-aligns the portal's server clock to
 * the new mock time so the tables and counters follow.
 */
export function createMockClockHelper(injector: Injector): SaMockClockHelper {
  const sync = (): void => injector.get(ServerClock).sync(mockNow())
  return {
    advance(duration: string): void {
      shiftMockClock(parseDuration(duration))
      sync()
    },
    reset(): void {
      resetMockClock()
      sync()
    }
  }
}
