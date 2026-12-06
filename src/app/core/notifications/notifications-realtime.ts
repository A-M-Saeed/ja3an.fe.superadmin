import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, Subject } from 'rxjs'
import { loadMockNotificationsRealtime } from '../mocks/mock-registry'
import { NotificationInboxRealtimeService } from './notification-inbox-realtime.service'
import { NOTIFICATIONS_MOCK_ACTIVE } from './notifications-mock-active'

/**
 * The realtime source the stores read. `ping$` fires on every inbox change
 * (the P6 stores reload their tables on it); `reconnect$` fires when the
 * connection is re-established. `start()` runs while a session exists and
 * `stop()` on logout; both are idempotent.
 */
export interface NotificationsRealtime {
  readonly ping$: Observable<void>
  readonly reconnect$: Observable<void>
  start(): void
  stop(): void
}

/**
 * Production-safe stand-in for the mock source: it loads it through the mock
 * registry on the first `start()` (a no-op registry in dev and prod builds).
 */
class LazyNotificationsRealtime implements NotificationsRealtime {
  private readonly _ping$ = new Subject<void>()
  private readonly _reconnect$ = new Subject<void>()
  readonly ping$ = this._ping$.asObservable()
  readonly reconnect$ = this._reconnect$.asObservable()

  private source: NotificationsRealtime | null = null
  private wanted = false
  private loading = false

  constructor(private readonly injector: Injector) {}

  start(): void {
    this.wanted = true
    if (this.source) {
      this.source.start()
      return
    }
    if (this.loading) return
    this.loading = true
    void loadMockNotificationsRealtime(this.injector).then((source) => {
      this.loading = false
      if (!source) return
      this.source = source
      source.ping$.subscribe(() => this._ping$.next())
      source.reconnect$.subscribe(() => this._reconnect$.next())
      if (this.wanted) source.start()
    })
  }

  stop(): void {
    this.wanted = false
    this.source?.stop()
  }
}

export const NOTIFICATIONS_REALTIME = new InjectionToken<NotificationsRealtime>(
  'NOTIFICATIONS_REALTIME',
  {
    providedIn: 'root',
    factory: () =>
      inject(NOTIFICATIONS_MOCK_ACTIVE)
        ? new LazyNotificationsRealtime(inject(Injector))
        : inject(NotificationInboxRealtimeService)
  }
)
