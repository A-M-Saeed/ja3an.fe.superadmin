import { Injectable, inject } from '@angular/core'
import { mockNow, onMockClockShift } from '@core/mocks/mock-clock'
import { findSeedRestaurant } from '@core/mocks/seed/restaurants-seed'
import { NotificationsMockRealtime } from '@core/notifications/mock/notifications-mock-realtime'
import { grantLink } from '@core/notifications/mock/notifications-mock.data'
import { NotificationsMockService } from '@core/notifications/mock/notifications-mock.service'
import { NOTIFICATION_CATEGORY } from '@core/notifications/notifications-api.types'
import { isUrgent } from '../grant-rules'
import { StoredGrant, loadGrants, saveGrants } from './grants-mock.data'

/** Mock-only. Reached through the mock registry, never by production code. */

/** How often the sweeper looks, on top of every mock clock shift. */
export const SWEEP_INTERVAL_MS = 60_000

/**
 * Mock expiry sweeper (the backend job's stand-in). It finds open grants that
 * dropped under 24 h left and creates the `support_grant_expiring`
 * notification in EVERY mock admin inbox, EXACTLY ONCE per grant: the
 * persisted `expiringNotified` flag is set before the notification is added
 * (the equivalent of the backend `expiring_notified_at` compare-and-set) and
 * is preset `true` for the seeded urgent grant. Then it pings the realtime
 * source. Runs on a timer and after every `shiftMockClock`.
 */
@Injectable({ providedIn: 'root' })
export class GrantsMockSweeper {
  private readonly inbox = inject(NotificationsMockService)
  private readonly realtime = inject(NotificationsMockRealtime)
  private started = false

  /** Starts the timer and the clock-shift hook once. */
  start(): void {
    if (this.started) return
    this.started = true
    this.sweep()
    setInterval(() => this.sweep(), SWEEP_INTERVAL_MS)
    onMockClockShift(() => this.sweep())
  }

  /** One pass; returns how many grants were notified. */
  sweep(now: number = mockNow()): number {
    const grants = loadGrants()
    const due = grants.filter(
      (g) =>
        !g.expiringNotified &&
        isUrgent(
          {
            id: g.id,
            createdAt: g.createdAtMs,
            expiresAt: g.expiresAtMs,
            status: g.status
          },
          now
        )
    )
    if (due.length === 0) return 0
    const dueIds = new Set(due.map((g) => g.id))
    saveGrants(
      grants.map((g) =>
        dueIds.has(g.id) ? { ...g, expiringNotified: true } : g
      )
    )
    for (const g of due) this.notify(g, now)
    this.realtime.ping()
    return due.length
  }

  private notify(g: StoredGrant, now: number): void {
    const r = findSeedRestaurant(g.restaurantId)
    this.inbox.addForAll({
      categoryCode: NOTIFICATION_CATEGORY.supportGrantExpiring,
      titleAr: 'يتبقى يوم واحد على انتهاء الطلب',
      titleEn: 'One day left on a support request',
      bodyAr: `ينتهي طلب الدعم رقم ${g.number}${r?.nameAr ? ` (${r.nameAr})` : ''} خلال 24 ساعة. افتح الطلب لمتابعته.`,
      bodyEn: `Support request ${g.number}${r?.nameEn ? ` (${r.nameEn})` : ''} expires within 24 hours. Open it to follow up.`,
      actionLink: grantLink(g.id),
      createdAtMs: now
    })
  }
}
