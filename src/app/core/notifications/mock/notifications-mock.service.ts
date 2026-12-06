import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { AuthService } from '../../auth/auth.service'
import { MOCK_ADMINS } from '../../auth/mock/auth-mock.data'
import { Paged } from '../../http/api-paging'
import { mockNow } from '../../mocks/mock-clock'
import { mockGuard } from '../../mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '../../mocks/mock-latency'
import { fail, unauthenticated } from '../../mocks/mock-responses'
import { mockStore } from '../../mocks/mock-store'
import { LanguageService } from '../../transloco/language.service'
import {
  LATEST_NOTIFICATIONS_COUNT,
  MarkAllReadResult,
  NotificationItem,
  NotificationsApi,
  NotificationsQuery
} from '../notifications-api.types'
import {
  CATEGORY_META,
  MockNotificationDraft,
  StoredNotification,
  cairoInstant,
  seedInboxFor,
  toStored
} from './notifications-mock.data'

const MAX_PAGE_SIZE = 100

/**
 * Mock inbox: one inbox per user id (`sa.mock.notifications.<userId>`), the id
 * read at call time from the session token through `AuthService.userId`. Text
 * is picked from `LanguageService.lang` the way the real server picks it per
 * `Accept-Language`. Calls go through `mockGuard('dashboard', ...)`, so the
 * `unauthenticated` and `forbidden` flags apply (and `dashboardFail`).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsMockService implements NotificationsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private readonly auth = inject(AuthService)
  private readonly language = inject(LanguageService)

  getMy(query: NotificationsQuery): Observable<Paged<NotificationItem>> {
    return respond(() => {
      mockGuard('dashboard', 'Notifications.getMy')
      const pageNumber = Math.max(1, Math.floor(query.pageNumber) || 1)
      const pageSize = Math.min(
        MAX_PAGE_SIZE,
        Math.max(1, Math.floor(query.pageSize) || 1)
      )
      let rows = this.sorted(this.load(this.requireUserId()))
      if (query.categoryCode) {
        rows = rows.filter((r) => r.categoryCode === query.categoryCode)
      }
      if (query.unreadOnly) rows = rows.filter((r) => !r.isRead)
      const start = (pageNumber - 1) * pageSize
      return {
        items: rows.slice(start, start + pageSize).map((r) => this.view(r)),
        pageNumber,
        pageSize,
        totalCount: rows.length
      }
    }, this.latency)
  }

  getMyLatest(): Observable<NotificationItem[]> {
    return respond(() => {
      mockGuard('dashboard', 'Notifications.getMyLatest')
      return this.sorted(this.load(this.requireUserId()))
        .slice(0, LATEST_NOTIFICATIONS_COUNT)
        .map((r) => this.view(r))
    }, this.latency)
  }

  getMyUnreadCount(): Observable<number> {
    return respond(() => {
      mockGuard('dashboard', 'Notifications.getMyUnreadCount')
      return this.load(this.requireUserId()).filter((r) => !r.isRead).length
    }, this.latency)
  }

  markAsRead(id: string): Observable<void> {
    return respond(() => {
      mockGuard('dashboard', 'Notifications.markAsRead')
      const userId = this.requireUserId()
      const rows = this.load(userId)
      const row = rows.find((r) => r.id === id)
      if (!row) throw fail('Notification.NotFound', 404)
      if (!row.isRead) {
        row.isRead = true
        row.readAt = cairoInstant(mockNow())
        this.save(userId, rows)
      }
    }, this.latency)
  }

  markAllAsRead(): Observable<MarkAllReadResult> {
    return respond(() => {
      mockGuard('dashboard', 'Notifications.markAllAsRead')
      const userId = this.requireUserId()
      const rows = this.load(userId)
      const readAt = cairoInstant(mockNow())
      let updated = 0
      for (const row of rows) {
        if (row.isRead) continue
        row.isRead = true
        row.readAt = readAt
        updated += 1
      }
      if (updated > 0) this.save(userId, rows)
      return { updated }
    }, this.latency)
  }

  /** Adds `draft` to the inbox of each user (used by the grants mock). */
  addFor(userIds: readonly string[], draft: MockNotificationDraft): void {
    for (const userId of new Set(userIds)) {
      const rows = this.load(userId)
      rows.push(toStored(draft))
      this.save(userId, rows)
    }
  }

  /** Adds `draft` to the inbox of every mock admin. */
  addForAll(draft: MockNotificationDraft): void {
    this.addFor(
      MOCK_ADMINS.map((a) => a.id),
      draft
    )
  }

  private requireUserId(): string {
    const id = this.auth.userId()
    if (!id) throw unauthenticated()
    return id
  }

  /** The stored inbox, seeded on first access. */
  private load(userId: string): StoredNotification[] {
    const store = mockStore<StoredNotification[]>(`notifications.${userId}`)
    const existing = store.get()
    if (Array.isArray(existing)) return existing
    const seeded = seedInboxFor(userId)
    store.set(seeded)
    return seeded
  }

  private save(userId: string, rows: StoredNotification[]): void {
    mockStore<StoredNotification[]>(`notifications.${userId}`).set(rows)
  }

  private sorted(rows: StoredNotification[]): StoredNotification[] {
    return [...rows].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    )
  }

  private view(row: StoredNotification): NotificationItem {
    const en = this.language.lang() === 'en'
    const meta = CATEGORY_META[row.categoryCode]
    return {
      id: row.id,
      title: en ? row.titleEn : row.titleAr,
      body: en ? row.bodyEn : row.bodyAr,
      categoryCode: row.categoryCode,
      categoryName: meta
        ? en
          ? meta.name.en
          : meta.name.ar
        : row.categoryCode,
      icon: meta?.icon ?? 'notifications',
      color: meta?.color ?? '#6B7280',
      priority: meta?.priority ?? 'Digest',
      imageUrl: null,
      actionLink: row.actionLink,
      isRead: row.isRead,
      readAt: row.readAt,
      createdAt: row.createdAt
    }
  }
}
