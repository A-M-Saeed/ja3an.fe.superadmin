/**
 * Motion of the dashboard charts (spec 014 motion notes, Figma 70:3211). CSS
 * handles fades and bar growth; this file drives what CSS cannot: counting
 * numbers and the canvas line draw.
 */
export const VIZ_MOTION = {
  cardStaggerMs: 40,
  cardMs: 300,
  countMs: 600,
  countDelayMs: 100,
  lineMs: 800,
  lineDelayMs: 150,
  areaMs: 300,
  previousLineMs: 400,
  barMs: 500,
  barDelayMs: 150,
  barStaggerMs: 30,
  heatCellMs: 200,
  heatStepMs: 15,
  tooltipInMs: 120,
  tooltipOutMs: 80
} as const

/** True when the user asked the system for less motion (or in tests without matchMedia). */
export function prefersReducedMotion(): boolean {
  try {
    return (
      typeof globalThis.matchMedia === 'function' &&
      globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
  } catch {
    return false
  }
}

/** CSS ease-out, cubic-bezier(0, 0, 0.58, 1), close enough for numbers. */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3)
}

export function easeInOut(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

/**
 * Calls `frame(elapsedMs)` on every animation frame until `totalMs` has
 * passed, then once more with `totalMs`. Returns a cancel function. Without
 * requestAnimationFrame (tests, SSR) it jumps straight to the end.
 */
export function runFrames(
  totalMs: number,
  frame: (elapsedMs: number) => void
): () => void {
  const raf = globalThis.requestAnimationFrame
  if (typeof raf !== 'function' || totalMs <= 0) {
    frame(totalMs)
    return () => undefined
  }
  let handle = 0
  let start: number | null = null
  let cancelled = false
  const step = (now: number) => {
    if (cancelled) return
    if (start === null) start = now
    const elapsed = now - start
    frame(Math.min(elapsed, totalMs))
    if (elapsed < totalMs) handle = raf(step)
  }
  handle = raf(step)
  return () => {
    cancelled = true
    globalThis.cancelAnimationFrame?.(handle)
  }
}
