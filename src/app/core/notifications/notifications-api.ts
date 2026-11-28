import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '../http/api-error'
import { Paged } from '../http/api-paging'
import { loadMockNotificationsApi } from '../mocks/mock-registry'
import {
  MarkAllReadResult,
  NotificationItem,
  NotificationsApi,
  NotificationsQuery
} from './notifications-api.types'
import { NotificationsHttpService } from './notifications-http.service'
import { NOTIFICATIONS_MOCK_ACTIVE } from './notifications-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyNotificationsApi implements NotificationsApi {
  private readonly api$: Observable<NotificationsApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockNotificationsApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  getMy(query: NotificationsQuery): Observable<Paged<NotificationItem>> {
    return this.api$.pipe(switchMap((api) => api.getMy(query)))
  }

  getMyLatest(): Observable<NotificationItem[]> {
    return this.api$.pipe(switchMap((api) => api.getMyLatest()))
  }

  getMyUnreadCount(): Observable<number> {
    return this.api$.pipe(switchMap((api) => api.getMyUnreadCount()))
  }

  markAsRead(id: string): Observable<void> {
    return this.api$.pipe(switchMap((api) => api.markAsRead(id)))
  }

  markAllAsRead(): Observable<MarkAllReadResult> {
    return this.api$.pipe(switchMap((api) => api.markAllAsRead()))
  }
}

export const NOTIFICATIONS_API = new InjectionToken<NotificationsApi>(
  'NOTIFICATIONS_API',
  {
    providedIn: 'root',
    factory: () =>
      inject(NOTIFICATIONS_MOCK_ACTIVE)
        ? new LazyNotificationsApi(inject(Injector))
        : inject(NotificationsHttpService)
  }
)
