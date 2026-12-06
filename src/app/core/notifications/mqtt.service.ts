import { Injectable, inject, signal } from '@angular/core'
import { environment } from '@environment/environment'
import type { MqttClient } from 'mqtt'
import { Observable, Subject } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { TokenService } from '../auth/token.service'

/** The platform-scope tenant: the empty GUID (MQTT username, client id, topics). */
export const PLATFORM_TENANT_ID = '00000000-0000-0000-0000-000000000000'

/** A message as received: the payload stays raw (the inbox ignores it). */
export interface MqttMessage {
  topic: string
  payload: string
}

export type MqttStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error'

/** Renew a token that expires within this many seconds. */
const TOKEN_EXPIRY_SKEW_SECONDS = 30

/**
 * MQTT over WebSocket straight to the broker. The broker authenticates by
 * asking the backend, which validates the access token sent as the password:
 * username `${tenant}.${sub}`, client id `${tenant}.sa-<8 random chars>`
 * (research R4). The token is renewed before connecting when it expires
 * within 30 s and handed over afresh on every reconnect.
 */
@Injectable({ providedIn: 'root' })
export class MqttService {
  private readonly auth = inject(AuthService)
  private readonly tokens = inject(TokenService)

  private client: MqttClient | null = null
  private readonly _messages$ = new Subject<MqttMessage>()
  private readonly _reconnected$ = new Subject<void>()
  private readonly topics = new Set<string>()
  // Bumped on every teardown, so a renewal that finishes after a disconnect
  // does not connect again.
  private attempt = 0
  private refreshAttempted = false
  // True while a renewal or the lazy `mqtt` import is pending.
  private connecting = false

  readonly status = signal<MqttStatus>('idle')
  readonly connected = signal(false)

  /** Every message on a subscribed topic. */
  readonly messages$: Observable<MqttMessage> = this._messages$.asObservable()
  /** Emits when the connection is re-established after a drop. */
  readonly reconnected$: Observable<void> = this._reconnected$.asObservable()

  /** Opens the connection (no-op when already open or connecting). */
  connect(): void {
    if (this.client || this.connecting) return
    const token = this.tokens.getAccessToken()
    if (!token) {
      this.status.set('disconnected')
      return
    }
    if (tokenExpiresSoon(token)) {
      this.renewThenConnect()
      return
    }
    this.open(token)
  }

  /**
   * Subscribes to `topic` (remembered, so it also applies once the
   * connection comes up and after every reconnect).
   */
  subscribe(topic: string): void {
    this.topics.add(topic)
    this.client?.subscribe(topic, { qos: 0 })
  }

  unsubscribe(topic: string): void {
    this.topics.delete(topic)
    this.client?.unsubscribe(topic)
  }

  /** Closes the connection and forgets the subscriptions. */
  disconnect(): void {
    this.teardown()
    this.topics.clear()
    this.connected.set(false)
    this.status.set('idle')
  }

  private renewThenConnect(): void {
    this.teardown()
    const attempt = this.attempt
    this.connecting = true
    this.status.set('connecting')
    this.auth.refresh().subscribe((refreshed) => {
      if (attempt !== this.attempt) return
      this.connecting = false
      const token = this.tokens.getAccessToken()
      if (!refreshed || !token) {
        this.status.set('disconnected')
        return
      }
      this.open(token)
    })
  }

  private open(token: string): void {
    const url = environment.wsUrl
    const sub = this.tokens.subOf(token)
    if (!url || !sub) {
      this.status.set('error')
      return
    }
    this.teardown()
    this.status.set('connecting')
    this.connecting = true
    const attempt = this.attempt
    // The mqtt library is heavy: load it on demand, out of the initial bundle.
    void import('mqtt').then((mod) => {
      if (attempt !== this.attempt) return
      this.connecting = false
      this.attach((mod.default ?? mod).connect, url, sub, token)
    })
  }

  private attach(
    connect: typeof import('mqtt').connect,
    url: string,
    sub: string,
    token: string
  ): void {
    const client = connect(url, {
      username: `${PLATFORM_TENANT_ID}.${sub}`,
      password: token,
      // Unique per tab: a shared id makes the broker drop the older session.
      clientId: `${PLATFORM_TENANT_ID}.sa-${randomSuffix()}`,
      protocolVersion: 5,
      clean: true,
      connectTimeout: 10_000,
      reconnectPeriod: 5_000,
      keepalive: 30
    })
    this.client = client
    let connectedOnce = false

    client.on('connect', () => {
      this.refreshAttempted = false
      this.connected.set(true)
      this.status.set('connected')
      // A clean session keeps no subscriptions across reconnects.
      this.topics.forEach((t) => client.subscribe(t, { qos: 0 }))
      if (connectedOnce) this._reconnected$.next()
      connectedOnce = true
    })

    client.on('reconnect', () => {
      // The broker checks the token only at CONNECT: hand each reconnect the
      // latest stored token, or renew first when it has expired too.
      const latest = this.tokens.getAccessToken()
      if (!latest) {
        this.teardown()
        this.connected.set(false)
        this.status.set('disconnected')
        return
      }
      if (tokenExpiresSoon(latest)) {
        client.end(true)
        this.renewThenConnect()
        return
      }
      client.options.password = latest
      this.connected.set(false)
      this.status.set('reconnecting')
    })

    client.on('error', (err: Error & { code?: unknown }) => {
      this.status.set('error')
      // A numeric code is a CONNACK reason: the credentials were refused.
      // One token renewal, then give up so bad credentials do not loop.
      if (typeof err.code === 'number') {
        if (!this.refreshAttempted) {
          this.refreshAttempted = true
          client.end(true)
          this.renewThenConnect()
        } else {
          // Refused again with the renewed token: stop the reconnect loop.
          // A later `connect()` (tab visible again) may try once more.
          this.refreshAttempted = false
          this.teardown()
          this.connected.set(false)
          this.status.set('error')
        }
      }
    })

    client.on('close', () => {
      this.connected.set(false)
      if (this.client === client && this.status() === 'connected') {
        this.status.set('disconnected')
      }
    })

    client.on('message', (topic, raw) => {
      this._messages$.next({ topic, payload: raw.toString() })
    })
  }

  private teardown(): void {
    this.attempt += 1
    this.connecting = false
    const client = this.client
    if (!client) return
    this.client = null
    client.end(true)
  }
}

function randomSuffix(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 8)
}

function expiryMs(token: string): number | null {
  try {
    const part = token.split('.')[1]
    let b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    b64 += '='.repeat((4 - (b64.length % 4)) % 4)
    const exp: unknown = JSON.parse(atob(b64))?.exp
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

/** No readable `exp`: let the broker decide. */
function tokenExpiresSoon(token: string): boolean {
  const exp = expiryMs(token)
  return exp !== null && exp - TOKEN_EXPIRY_SKEW_SECONDS * 1000 <= Date.now()
}
