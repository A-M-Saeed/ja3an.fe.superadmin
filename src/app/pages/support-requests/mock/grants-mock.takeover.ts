import type { NotificationsMockRealtime } from '@core/notifications/mock/notifications-mock-realtime'
import type { NotificationsMockService } from '@core/notifications/mock/notifications-mock.service'
import { grantLink } from '@core/notifications/mock/notifications-mock.data'
import { NOTIFICATION_CATEGORY } from '@core/notifications/notifications-api.types'
import type { GrantHolder } from '../support-requests-api.types'
import { StoredGrant, appendChange, saveGrant } from './grants-mock.data'

/** Mock-only. Reached through the mock registry, never by production code. */

/**
 * The one takeover write shared by the real `takeOver` and the dev action:
 * the new holder replaces the previous one, `version` goes up by one, validity
 * is untouched, a `TakeOver` change entry is appended and the
 * `support_request_taken_over` notification goes to the PREVIOUS holder's
 * inbox only (never the new holder, never every admin), then the realtime
 * source pings so that admin's bell updates. Returns the stored grant.
 */
export function applyTakeOver(
  grant: StoredGrant,
  newHolder: GrantHolder,
  now: number,
  inbox: NotificationsMockService,
  realtime: NotificationsMockRealtime
): StoredGrant {
  const previous = grant.holder
  const next: StoredGrant = {
    ...grant,
    holder: { ...newHolder },
    version: grant.version + 1,
    holderChangedOnce: false
  }
  saveGrant(next)
  appendChange(grant.id, {
    kind: 'TakeOver',
    area: null,
    subArea: null,
    action: null,
    targetNameAr: null,
    targetNameEn: null,
    actor: { ...newHolder },
    atMs: now,
    takeOver: previous
      ? {
          fromId: previous.id,
          fromName: previous.name,
          toId: newHolder.id,
          toName: newHolder.name
        }
      : null
  })
  if (previous) {
    inbox.addFor([previous.id], {
      categoryCode: NOTIFICATION_CATEGORY.supportRequestTakenOver,
      titleAr: 'تم استلام طلبك من مسؤول آخر',
      titleEn: 'Another admin took over your request',
      bodyAr: `استلم ${newHolder.name} طلب الدعم رقم ${grant.number} الذي كنت تعمل عليه.`,
      bodyEn: `${newHolder.name} took over support request ${grant.number} that you were handling.`,
      actionLink: grantLink(grant.id),
      createdAtMs: now
    })
    realtime.ping()
  }
  return next
}
