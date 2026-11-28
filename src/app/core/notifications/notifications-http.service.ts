import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '../http/api-error'
import { Paged } from '../http/api-paging'
import { Result, unwrap } from '../http/api-result'
import { apiUrl } from '../http/api-url'
import { LanguageService } from '../transloco/language.service'
import {
  LATEST_NOTIFICATIONS_COUNT,
  MarkAllReadResult,
  NotificationItem,
  NotificationsApi,
  NotificationsQuery
} from './notifications-api.types'

function newestFirst(items: NotificationItem[]): NotificationItem[] {
  return [...items].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  )
}

/**
 * The existing `api/Notifications/*` inbox. It keys on the bearer's user id,
 * so there is no `X-Branch-Id` header. The server picks the text language from
 * `Accept-Language`, which every call sends.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsHttpService implements NotificationsApi {
  private readonly http = inject(HttpClient)
  private readonly language = inject(LanguageService)

  getMy(query: NotificationsQuery): Observable<Paged<NotificationItem>> {
    let params = new HttpParams()
      .set('pageNumber', Math.max(1, query.pageNumber))
      .set('pageSize', Math.max(1, query.pageSize))
    if (query.categoryCode) {
      params = params.set('categoryCode', query.categoryCode)
    }
    if (query.unreadOnly) params = params.set('unreadOnly', true)
    return this.http
      .get<Result<Paged<NotificationItem>>>(apiUrl('Notifications/GetMy'), {
        headers: this.headers(),
        params
      })
      .pipe(
        map(unwrap),
        map((page) => ({
          items: page?.items ?? [],
          pageNumber: page?.pageNumber ?? query.pageNumber,
          pageSize: page?.pageSize ?? query.pageSize,
          totalCount: page?.totalCount ?? 0
        })),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  getMyLatest(): Observable<NotificationItem[]> {
    return this.http
      .get<Result<NotificationItem[] | Paged<NotificationItem>>>(
        apiUrl('Notifications/GetMyLatest'),
        { headers: this.headers() }
      )
      .pipe(
        map(unwrap),
        map((value) => {
          const items = Array.isArray(value) ? value : (value?.items ?? [])
          return newestFirst(items).slice(0, LATEST_NOTIFICATIONS_COUNT)
        }),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  getMyUnreadCount(): Observable<number> {
    return this.http
      .get<Result<{ unreadCount: number }>>(
        apiUrl('Notifications/GetMyUnreadCount'),
        { headers: this.headers() }
      )
      .pipe(
        map(unwrap),
        map((value) => value?.unreadCount ?? 0),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  markAsRead(id: string): Observable<void> {
    return this.http
      .post<Result<unknown>>(
        apiUrl(`Notifications/MarkAsRead/${encodeURIComponent(id)}`),
        null,
        { headers: this.headers() }
      )
      .pipe(
        map((res) => {
          unwrap(res)
        }),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  markAllAsRead(): Observable<MarkAllReadResult> {
    return this.http
      .post<Result<MarkAllReadResult>>(
        apiUrl('Notifications/MarkAllAsRead'),
        null,
        { headers: this.headers() }
      )
      .pipe(
        map(unwrap),
        map((value) => ({ updated: value?.updated ?? 0 })),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  private headers(): HttpHeaders {
    return new HttpHeaders({ 'Accept-Language': this.language.lang() })
  }
}
