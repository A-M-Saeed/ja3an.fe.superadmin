import { DestroyRef, Injectable, inject, signal } from '@angular/core'

/** How often the `now` signal ticks. */
export const SERVER_CLOCK_TICK_MS = 15_000

/**
 * The portal's view of server time. Grant rules (urgency, table placement,
 * expiry, time remaining) must never use the viewer's clock, so this keeps
 * `offset = serverNow - Date.now()` from every response carrying `serverNow`
 * and exposes `now` (server epoch ms), a signal that ticks every 15 s.
 */
@Injectable({ providedIn: 'root' })
export class ServerClock {
  private readonly _offset = signal(0)
  private readonly _now = signal(Date.now())

  /** `serverNow - Date.now()` at the last sync, in ms (0 before any). */
  readonly offset = this._offset.asReadonly()
  /** Server time in epoch ms, refreshed every 15 s and on every sync. */
  readonly now = this._now.asReadonly()

  constructor() {
    const id = setInterval(() => this.tick(), SERVER_CLOCK_TICK_MS)
    inject(DestroyRef).onDestroy(() => clearInterval(id))
  }

  /** Server time right now (not reactive): `Date.now() + offset`. */
  nowMs(): number {
    return Date.now() + this._offset()
  }

  /**
   * Re-aligns the offset to a `serverNow` instant (ISO string, epoch ms or
   * `Date`). Anything that is not a valid instant is ignored.
   */
  sync(serverNow: string | number | Date | null | undefined): void {
    if (serverNow === null || serverNow === undefined) return
    const ms =
      typeof serverNow === 'number'
        ? serverNow
        : serverNow instanceof Date
          ? serverNow.getTime()
          : Date.parse(serverNow)
    if (!Number.isFinite(ms)) return
    this._offset.set(ms - Date.now())
    this.tick()
  }

  private tick(): void {
    this._now.set(this.nowMs())
  }
}
