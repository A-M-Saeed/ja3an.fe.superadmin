import { DOCUMENT } from '@angular/common'
import { Injectable, inject } from '@angular/core'
import { Observable, Subject, Subscription } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { MqttService, PLATFORM_TENANT_ID } from './mqtt.service'
import type { NotificationsRealtime } from './notifications-realtime'
import { NotificationsStore } from './notifications.store'

export function inboxTopic(userId: string): string {
  return `notificationInboxChanged/${PLATFORM_TENANT_ID}/${userId}`
}

/**
 * Keeps the bell current: any message on the user's inbox topic (the payload
 * is ignored) refreshes the notifications store and emits `ping$`. It also
 * refreshes on login (`start()`), when the tab becomes visible and on
 * reconnect (which emits `reconnect$`). The store coalesces the refreshes.
 */
@Injectable({ providedIn: 'root' })
export class NotificationInboxRealtimeService implements NotificationsRealtime {
  private readonly mqtt = inject(MqttService)
  private readonly auth = inject(AuthService)
  private readonly store = inject(NotificationsStore)
  private readonly doc = inject(DOCUMENT)

  private readonly _ping$ = new Subject<void>()
  private readonly _reconnect$ = new Subject<void>()
  readonly ping$: Observable<void> = this._ping$.asObservable()
  readonly reconnect$: Observable<void> = this._reconnect$.asObservable()

  private subs: Subscription | null = null
  private userId: string | null = null
  private readonly onVisibility = (): void => {
    if (this.doc.visibilityState !== 'visible') return
    this.reviveConnection()
    this.store.refresh()
  }

  /** Starts for the current user; restarts when the user id changed. */
  start(): void {
    const id = this.auth.userId()
    if (!id) return
    if (this.subs && this.userId === id) return
    this.stop()
    this.userId = id
    const topic = inboxTopic(id)

    const subs = new Subscription()
    subs.add(
      this.mqtt.messages$.subscribe((m) => {
        if (m.topic !== topic) return
        this.store.refresh()
        this._ping$.next()
      })
    )
    subs.add(
      this.mqtt.reconnected$.subscribe(() => {
        this.reviveConnection()
        this.store.refresh()
        this._reconnect$.next()
      })
    )
    this.doc.addEventListener('visibilitychange', this.onVisibility)
    subs.add(() =>
      this.doc.removeEventListener('visibilitychange', this.onVisibility)
    )
    this.subs = subs

    this.mqtt.subscribe(topic)
    this.mqtt.connect()
    this.store.refresh()
  }

  /** A dead connection (failed renewal, refused credentials) is reopened. */
  private reviveConnection(): void {
    const status = this.mqtt.status()
    if ((status === 'disconnected' || status === 'error') && this.userId) {
      this.mqtt.connect()
    }
  }

  /** Logout: closes the connection and drops every listener. */
  stop(): void {
    if (!this.subs) return
    this.subs.unsubscribe()
    this.subs = null
    this.userId = null
    this.mqtt.disconnect()
  }
}
