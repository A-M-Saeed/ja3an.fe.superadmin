import { Injectable, inject } from '@angular/core'
import { Observable, Subject } from 'rxjs'
import { mockStore } from '../../mocks/mock-store'
import { NOTIFICATION_CATEGORY } from '../notifications-api.types'
import type { NotificationsRealtime } from '../notifications-realtime'
import {
  createNewGrant,
  pickRestaurantWithoutOpenGrant
} from '../../../pages/support-requests/mock/grants-mock.data'
import { grantLink } from './notifications-mock.data'
import { NotificationsMockService } from './notifications-mock.service'

/** Mock-only. Reached through the mock registry, never by production code. */

/** The demo "new support request" arrives this long after load. */
export const DEMO_NOTIFY_DELAY_MS = 30_000

// Once per page load: a user switch restarts `start()` but never re-arms.
let demoScheduled = false

/** Spec helper: forgets that the demo was scheduled. */
export function resetDemoNotificationForTests(): void {
  demoScheduled = false
}

/**
 * The restaurant name for the demo text in each language: the language's own
 * name, else the other language's, else a generic label (never `null`).
 */
export function demoRestaurantNames(r: {
  nameAr: string | null
  nameEn: string | null
}): { ar: string; en: string } {
  const ar = r.nameAr?.trim() || r.nameEn?.trim() || 'مطعم'
  const en = r.nameEn?.trim() || r.nameAr?.trim() || 'A restaurant'
  return { ar, en }
}

/**
 * Mock realtime source. Mock actions call `ping()` after adding to the inbox;
 * a local demo timer adds a "new support request" notification to EVERY mock
 * admin inbox about 30 s after the first `start()` and pings (FR-041). The
 * creation time goes to `sa.mock.demoNotifiedAt` (epoch ms) so the SC-004
 * arrival time can be measured without a backend.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsMockRealtime implements NotificationsRealtime {
  private readonly inbox = inject(NotificationsMockService)

  private readonly _ping$ = new Subject<void>()
  private readonly _reconnect$ = new Subject<void>()
  readonly ping$: Observable<void> = this._ping$.asObservable()
  readonly reconnect$: Observable<void> = this._reconnect$.asObservable()

  start(): void {
    if (demoScheduled) return
    demoScheduled = true
    setTimeout(() => this.fireDemo(), DEMO_NOTIFY_DELAY_MS)
  }

  /** The demo timer is page-wide: a user switch or logout does not cancel it. */
  stop(): void {
    // Intentionally empty.
  }

  /** Mock actions that add to an inbox call this. */
  ping(): void {
    this._ping$.next()
  }

  /** Simulates a dropped and re-established connection. */
  simulateReconnect(): void {
    this._reconnect$.next()
  }

  private fireDemo(): void {
    // FR-039: only a restaurant with no open grant gets the demo request.
    const restaurant = pickRestaurantWithoutOpenGrant()
    if (!restaurant) return
    const grant = createNewGrant(
      restaurant.id,
      'Demo request: please update our restaurant data.'
    )
    const names = demoRestaurantNames(restaurant)
    // FR-041: every admin's inbox gets the row BEFORE the ping.
    this.inbox.addForAll({
      categoryCode: NOTIFICATION_CATEGORY.supportRequestNew,
      titleAr: 'طلب دعم جديد',
      titleEn: 'New support request',
      bodyAr: `${names.ar} يطلب مساعدتك في تعديل بيانات المطعم.`,
      bodyEn: `${names.en} asked for your help editing the restaurant data.`,
      actionLink: grantLink(grant.id)
    })
    mockStore<number>('demoNotifiedAt').set(Date.now())
    this.ping()
  }
}
