import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core'
import { Observable, Subscription } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { LanguageService } from '../transloco/language.service'
import { NOTIFICATIONS_API } from './notifications-api'
import { NotificationItem } from './notifications-api.types'

export type NotificationsLoadState = 'idle' | 'loading' | 'loaded' | 'error'

export const BADGE_CAP = 99

/**
 * The inbox of the signed-in platform user: the count behind the bell badge
 * and the latest rows of the dropdown. No polling: a refresh is triggered by
 * sign-in, a user change, a language change, or by `refresh()` (the realtime
 * ping and tab visibility call it).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly api = inject(NOTIFICATIONS_API)
  private readonly auth = inject(AuthService)
  private readonly language = inject(LanguageService)

  private readonly _unreadCount = signal(0)
  private readonly _latest = signal<NotificationItem[]>([])
  private readonly _latestState = signal<NotificationsLoadState>('idle')

  readonly unreadCount = this._unreadCount.asReadonly()
  readonly latest = this._latest.asReadonly()
  readonly latestState = this._latestState.asReadonly()

  /** Badge text: `null` at zero (hidden), `99+` above 99. */
  readonly badge = computed<string | null>(() => {
    const n = this._unreadCount()
    if (n <= 0) return null
    return n > BADGE_CAP ? `${BADGE_CAP}+` : String(n)
  })

  private busy = false
  private dirty = false
  private generation = 0
  // Finished children remove themselves, so this does not grow per refresh.
  private subs = new Subscription()
  private lastUserId: string | null | undefined = undefined
  private lastLang: string | null = null

  constructor() {
    // One coalesced reset and refresh when the signed-in user id changes
    // (re-login, the mock admin switch). A null id only resets.
    effect(() => {
      const id = this.auth.userId()
      untracked(() => {
        if (id === this.lastUserId) return
        this.lastUserId = id
        this.reset()
        if (id) this.refresh()
      })
    })

    // Titles and bodies are localised by the server, so a language change
    // refetches them (only once the inbox was loaded at least once).
    effect(() => {
      const lang = this.language.lang()
      untracked(() => {
        const changed = this.lastLang !== null && this.lastLang !== lang
        this.lastLang = lang
        if (changed && this._latestState() !== 'idle') this.refresh()
      })
    })
  }

  /**
   * Re-reads the count and the latest rows. Calls made while a refresh runs
   * are folded into ONE follow-up run. Also the Retry action of the dropdown.
   */
  refresh(): void {
    if (this.busy) {
      this.dirty = true
      return
    }
    this.busy = true
    this.dirty = false
    const gen = this.generation
    let pending = 2
    const done = (): void => {
      if (gen !== this.generation) return
      pending -= 1
      if (pending > 0) return
      this.busy = false
      if (this.dirty) {
        this.dirty = false
        this.refresh()
      }
    }

    if (this._latestState() !== 'loaded') this._latestState.set('loading')

    this.subs.add(
      this.api.getMyUnreadCount().subscribe({
        next: (count) => {
          if (gen === this.generation) this._unreadCount.set(count)
        },
        // A failed count keeps the last known value; the next refresh retries.
        error: () => done(),
        complete: () => done()
      })
    )
    this.subs.add(
      this.api.getMyLatest().subscribe({
        next: (items) => {
          if (gen !== this.generation) return
          this._latest.set(items)
          this._latestState.set('loaded')
        },
        error: () => {
          if (gen !== this.generation) return
          this._latest.set([])
          this._latestState.set('error')
          done()
        },
        complete: () => done()
      })
    )
  }

  /**
   * Marks one notification read. The badge and the row update immediately; if
   * the request fails the state is re-read from the server and `false` is
   * returned (the caller shows the error toast). Already-read rows make no
   * request.
   */
  async markRead(id: string): Promise<boolean> {
    const item = this._latest().find((n) => n.id === id)
    if (item?.isRead) return true
    if (item) {
      this._latest.update((list) =>
        list.map((n) =>
          n.id === id
            ? { ...n, isRead: true, readAt: new Date().toISOString() }
            : n
        )
      )
      this._unreadCount.update((n) => Math.max(0, n - 1))
    }
    return this.send(() => this.api.markAsRead(id))
  }

  /** Marks everything read; the badge drops to zero immediately. */
  async markAllRead(): Promise<boolean> {
    const readAt = new Date().toISOString()
    this._latest.update((list) =>
      list.map((n) => (n.isRead ? n : { ...n, isRead: true, readAt }))
    )
    this._unreadCount.set(0)
    return this.send(() => this.api.markAllAsRead())
  }

  /** Drops everything (logout, user change) and cancels requests in flight. */
  reset(): void {
    this.generation += 1
    this.subs.unsubscribe()
    this.subs = new Subscription()
    this.busy = false
    this.dirty = false
    this._unreadCount.set(0)
    this._latest.set([])
    this._latestState.set('idle')
  }

  private send(call: () => Observable<unknown>): Promise<boolean> {
    const gen = this.generation
    return new Promise<boolean>((resolve) => {
      call().subscribe({
        next: () => undefined,
        error: () => {
          if (gen === this.generation) this.refresh()
          resolve(false)
        },
        complete: () => {
          // The server count is the truth (a row outside the latest five may
          // have been the one read).
          if (gen === this.generation) this.refresh()
          resolve(true)
        }
      })
    })
  }
}
