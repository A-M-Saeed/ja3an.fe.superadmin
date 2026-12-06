import type { Observable } from 'rxjs'
import type { Paged } from '../http/api-paging'

/** The portal's three notification categories (server `categoryCode`). */
export const NOTIFICATION_CATEGORY = {
  supportRequestNew: 'support_request_new',
  supportGrantExpiring: 'support_grant_expiring',
  supportRequestTakenOver: 'support_request_taken_over'
} as const
export type PortalNotificationCategory =
  (typeof NOTIFICATION_CATEGORY)[keyof typeof NOTIFICATION_CATEGORY]

export const PORTAL_NOTIFICATION_CATEGORIES: readonly PortalNotificationCategory[] =
  Object.values(NOTIFICATION_CATEGORY)

export type NotificationPriority = 'Critical' | 'ActionNeeded' | 'Digest'

/** One inbox row. Text is already localised by the server (or the mock). */
export interface NotificationItem {
  id: string
  title: string
  body: string
  categoryCode: string
  categoryName: string
  icon: string
  color: string
  priority: NotificationPriority
  imageUrl: string | null
  /** `superadmin:support-requests/{grantId}` for the portal categories. */
  actionLink: string | null
  isRead: boolean
  /** Instant with an offset, or `null` while unread. */
  readAt: string | null
  createdAt: string
}

export interface NotificationsQuery {
  pageNumber: number
  pageSize: number
  categoryCode?: string
  unreadOnly?: boolean
}

export interface MarkAllReadResult {
  updated: number
}

/** The five inbox endpoints, already unwrapped. Calls reject with `ApiError`. */
export interface NotificationsApi {
  getMy(query: NotificationsQuery): Observable<Paged<NotificationItem>>
  /** Newest first. */
  getMyLatest(): Observable<NotificationItem[]>
  getMyUnreadCount(): Observable<number>
  markAsRead(id: string): Observable<void>
  markAllAsRead(): Observable<MarkAllReadResult>
}

/** The bell shows the latest five. */
export const LATEST_NOTIFICATIONS_COUNT = 5
