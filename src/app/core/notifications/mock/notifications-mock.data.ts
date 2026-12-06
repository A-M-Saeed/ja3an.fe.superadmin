import { MOCK_ADMINS } from '../../auth/mock/auth-mock.data'
import { mockNow } from '../../mocks/mock-clock'
import {
  NOTIFICATION_CATEGORY,
  NotificationPriority
} from '../notifications-api.types'

/** Mock-only. Reached through the mock registry, never by production code. */

/** Grant ids shared with the grants seed (FE-T226). */
export const MOCK_GRANT_IDS = {
  new2Hours: 'a0000000-0000-4000-8000-000000000001',
  new2Days: 'a0000000-0000-4000-8000-000000000002',
  urgent: 'a0000000-0000-4000-8000-000000000003',
  new3Days: 'a0000000-0000-4000-8000-000000000004',
  inProgressA: 'a0000000-0000-4000-8000-000000000005',
  inProgressB: 'a0000000-0000-4000-8000-000000000006',
  done: 'a0000000-0000-4000-8000-000000000007',
  expired: 'a0000000-0000-4000-8000-000000000008'
} as const

/**
 * Grants whose "1 day left" notification is already in every seeded inbox. The
 * grants seed presets `expiringNotified: true` for them, so the sweeper never
 * notifies them a second time.
 */
export const SEEDED_EXPIRING_NOTIFIED_GRANT_IDS: readonly string[] = [
  MOCK_GRANT_IDS.urgent
]

/** The mock admin whose inbox is large enough to show the "99+" badge cap. */
export const MOCK_ADMIN_WITH_LARGE_INBOX = MOCK_ADMINS[1]

/** Unread rows added to the large inbox (on top of the regular seed). */
export const LARGE_INBOX_EXTRA_UNREAD = 110

interface CategoryMeta {
  name: { ar: string; en: string }
  icon: string
  color: string
  priority: NotificationPriority
}

export const CATEGORY_META: Readonly<Record<string, CategoryMeta>> = {
  [NOTIFICATION_CATEGORY.supportRequestNew]: {
    name: { ar: 'طلب دعم جديد', en: 'New support request' },
    icon: 'support_agent',
    color: '#2563EB',
    priority: 'ActionNeeded'
  },
  [NOTIFICATION_CATEGORY.supportGrantExpiring]: {
    name: { ar: 'طلب دعم على وشك الانتهاء', en: 'Support request expiring' },
    icon: 'timer',
    color: '#DC2626',
    priority: 'Critical'
  },
  [NOTIFICATION_CATEGORY.supportRequestTakenOver]: {
    name: { ar: 'تم استلام طلب الدعم', en: 'Support request taken over' },
    icon: 'swap_horiz',
    color: '#D97706',
    priority: 'ActionNeeded'
  }
}

/** A row as the mock keeps it: both languages, picked per call on read. */
export interface StoredNotification {
  id: string
  categoryCode: string
  titleAr: string
  titleEn: string
  bodyAr: string
  bodyEn: string
  actionLink: string | null
  isRead: boolean
  readAt: string | null
  createdAt: string
}

/** What `addFor` and `addForAll` take. */
export interface MockNotificationDraft {
  categoryCode: string
  titleAr: string
  titleEn: string
  bodyAr: string
  bodyEn: string
  actionLink?: string | null
  /** Epoch ms; defaults to the mock clock's now. */
  createdAtMs?: number
}

const CAIRO_OFFSET_MS = 2 * 3_600_000

/** ISO instant with the `+02:00` offset. */
export function cairoInstant(ms: number): string {
  return new Date(ms + CAIRO_OFFSET_MS).toISOString().replace(/Z$/, '+02:00')
}

export function grantLink(grantId: string): string {
  return `superadmin:support-requests/${grantId}`
}

let counter = 0

/** A fresh unique row id (GUID shaped). */
export function newNotificationId(): string {
  counter += 1
  const tail = (Date.now().toString(16) + counter.toString(16))
    .padStart(12, '0')
    .slice(-12)
  return `b0000000-0000-4000-8000-${tail}`
}

export function toStored(draft: MockNotificationDraft): StoredNotification {
  return {
    id: newNotificationId(),
    categoryCode: draft.categoryCode,
    titleAr: draft.titleAr,
    titleEn: draft.titleEn,
    bodyAr: draft.bodyAr,
    bodyEn: draft.bodyEn,
    actionLink: draft.actionLink ?? null,
    isRead: false,
    readAt: null,
    createdAt: cairoInstant(draft.createdAtMs ?? mockNow())
  }
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

function newRequest(
  grantId: string,
  restaurantAr: string,
  restaurantEn: string,
  ageMs: number
): MockNotificationDraft {
  return {
    categoryCode: NOTIFICATION_CATEGORY.supportRequestNew,
    titleAr: 'طلب دعم جديد',
    titleEn: 'New support request',
    bodyAr: `${restaurantAr} يطلب مساعدتك في تعديل بيانات المطعم.`,
    bodyEn: `${restaurantEn} asked for your help editing the restaurant data.`,
    actionLink: grantLink(grantId),
    createdAtMs: mockNow() - ageMs
  }
}

/** The regular seed every mock admin gets (4 rows, 1 read). */
function regularSeed(): StoredNotification[] {
  const rows = [
    toStored(
      newRequest(MOCK_GRANT_IDS.new2Hours, 'مطعم الريان', 'Al Rayyan', 2 * HOUR)
    ),
    toStored({
      categoryCode: NOTIFICATION_CATEGORY.supportGrantExpiring,
      titleAr: 'يتبقى يوم واحد على انتهاء الطلب',
      titleEn: 'One day left on a support request',
      bodyAr: 'ينتهي طلب الدعم خلال 24 ساعة. افتح الطلب لمتابعته.',
      bodyEn:
        'A support request expires within 24 hours. Open it to follow up.',
      actionLink: grantLink(MOCK_GRANT_IDS.urgent),
      createdAtMs: mockNow() - 20 * MINUTE
    }),
    toStored(
      newRequest(
        MOCK_GRANT_IDS.new3Days,
        'مطعم النخيل',
        'Al Nakheel',
        3.5 * 24 * HOUR
      )
    ),
    toStored({
      categoryCode: NOTIFICATION_CATEGORY.supportRequestTakenOver,
      titleAr: 'تم استلام طلبك من مسؤول آخر',
      titleEn: 'Another admin took over your request',
      bodyAr: 'استلم مسؤول آخر طلب الدعم الذي كنت تعمل عليه.',
      bodyEn: 'Another admin took over the support request you were handling.',
      actionLink: grantLink(MOCK_GRANT_IDS.inProgressB),
      createdAtMs: mockNow() - 26 * HOUR
    })
  ]
  const last = rows[rows.length - 1]
  last.isRead = true
  last.readAt = cairoInstant(mockNow() - 25 * HOUR)
  return rows
}

/**
 * Builds `count` extra unread "new request" rows (newest first when sorted by
 * `createdAt`), used to test the "99+" cap.
 */
export function bulkUnreadSeed(count: number): StoredNotification[] {
  const rows: StoredNotification[] = []
  for (let i = 0; i < count; i++) {
    rows.push(
      toStored(
        newRequest(
          MOCK_GRANT_IDS.new2Days,
          `مطعم رقم ${i + 1}`,
          `Restaurant ${i + 1}`,
          (3 + i) * HOUR
        )
      )
    )
  }
  return rows
}

/**
 * The seeded inbox of one user. Every mock admin gets the regular rows; the
 * admin named by `MOCK_ADMIN_WITH_LARGE_INBOX` (mock admin B) also gets more
 * than 100 unread rows. Other accounts start empty.
 */
export function seedInboxFor(userId: string): StoredNotification[] {
  if (!MOCK_ADMINS.some((a) => a.id === userId)) return []
  const rows = regularSeed()
  if (userId === MOCK_ADMIN_WITH_LARGE_INBOX.id) {
    rows.push(...bulkUnreadSeed(LARGE_INBOX_EXTRA_UNREAD))
  }
  return rows
}
