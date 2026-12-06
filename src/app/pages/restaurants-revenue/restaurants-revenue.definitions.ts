import type { DeltaValue } from '@shared/components/charts/delta-badge/delta-badge.component'

/**
 * Client-side definitions of the dashboard. Totals and averages are computed
 * by the server; the client only compares, shares and buckets them.
 */

export type Delta = DeltaValue

/** Target the "Good" badge of the median time to accept is measured against. */
export const ACCEPT_TARGET_SECONDS = 5 * 60

/** Accepted share at or above which the handling card shows "Good". */
export const GOOD_ACCEPTED_PERCENT = 90

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

const NONE: Delta = {
  direction: 'none',
  value: null,
  unit: 'percent',
  tone: 'neutral'
}

/**
 * Change of a value against the previous period, as a percentage of the
 * previous value. The direction always follows the sign of
 * `current - previous`. A previous value of 0 has no baseline: the result is
 * `new` (or `none` when both are 0), never an invented percentage.
 * `serverPercent` is used for the size only; the sign is recomputed.
 */
export function percentDelta(
  current: number,
  previous: number,
  options: { higherIsBetter?: boolean; serverPercent?: number | null } = {}
): Delta {
  const higherIsBetter = options.higherIsBetter ?? true
  if (!isFiniteNumber(current) || !isFiniteNumber(previous)) return NONE
  if (previous === 0) {
    return current > 0 ? { ...NONE, direction: 'new' } : NONE
  }
  const diff = current - previous
  const size = isFiniteNumber(options.serverPercent)
    ? Math.abs(options.serverPercent)
    : Math.abs((diff / Math.abs(previous)) * 100)
  return withDirection(diff, round1(size), 'percent', higherIsBetter)
}

/**
 * Change of a rate in percentage points. Null rates mean the rate is unknown
 * in that period.
 */
export function pointsDelta(
  currentRate: number | null,
  previousRate: number | null,
  higherIsBetter = true
): Delta {
  const none: Delta = { ...NONE, unit: 'points' }
  if (currentRate === null || !isFiniteNumber(currentRate)) return none
  if (previousRate === null || !isFiniteNumber(previousRate)) {
    return { ...none, direction: 'new' }
  }
  const diff = currentRate - previousRate
  return withDirection(diff, round1(Math.abs(diff)), 'points', higherIsBetter)
}

function withDirection(
  diff: number,
  size: number,
  unit: Delta['unit'],
  higherIsBetter: boolean
): Delta {
  if (size === 0 || diff === 0) {
    return { direction: 'flat', value: 0, unit, tone: 'neutral' }
  }
  const up = diff > 0
  return {
    direction: up ? 'up' : 'down',
    value: size,
    unit,
    tone: up === higherIsBetter ? 'good' : 'bad'
  }
}

/** `part` as a percentage of `total`; 0 when the total is 0. */
export function shareOf(part: number, total: number): number {
  if (!isFiniteNumber(part) || !isFiniteNumber(total) || total <= 0) return 0
  return (part / total) * 100
}

/**
 * Integer percentages that add up to exactly 100 (largest remainder), so the
 * legend of a share bar never reads 99% or 101%.
 */
export function roundShares(values: number[]): number[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0)
  if (total <= 0) return values.map(() => 0)
  const raw = values.map((v) => (Math.max(0, v) / total) * 100)
  const floored = raw.map(Math.floor)
  let left = 100 - floored.reduce((sum, v) => sum + v, 0)
  const order = raw
    .map((v, i) => ({ i, rest: v - Math.floor(v) }))
    .sort((a, b) => b.rest - a.rest)
  for (const { i } of order) {
    if (left <= 0) break
    floored[i] += 1
    left -= 1
  }
  return floored
}

/**
 * Step of the six-step heatmap ramp for a count. Every cell gets at least the
 * lightest step; the busiest hour always gets the darkest.
 */
export function heatLevel(count: number, max: number): number {
  if (
    !isFiniteNumber(count) ||
    !isFiniteNumber(max) ||
    max <= 0 ||
    count <= 0
  ) {
    return 1
  }
  if (count >= max) return 6
  const ratio = count / max
  if (ratio < 0.13) return 1
  if (ratio < 0.25) return 2
  if (ratio < 0.45) return 3
  if (ratio < 0.62) return 4
  if (ratio < 0.9) return 5
  return 6
}

export interface DurationParts {
  hours: number
  minutes: number
  seconds: number
}

/**
 * A duration split for display: seconds are kept under 10 minutes, dropped
 * above it ("2m 40s", "18m", "1h 05m").
 */
export function durationParts(totalSeconds: number): DurationParts {
  const safe = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return safe >= 600
    ? { hours, minutes, seconds: 0 }
    : { hours, minutes, seconds }
}
