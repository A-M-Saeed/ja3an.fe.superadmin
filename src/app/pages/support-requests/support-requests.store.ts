import { DOCUMENT } from '@angular/common'
import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core'
import { Observable, Subscription, finalize, tap } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from '@core/http/api-paging'
import { NOTIFICATIONS_REALTIME } from '@core/notifications/notifications-realtime'
import { ServerClock } from '@core/time/server-clock.service'
import {
  connectResource,
  createResource,
  isReloading
} from '@shared/models/resource'
import { TABLE_ONE_WINDOW_MS, URGENT_WINDOW_MS } from './grant-rules'
import { GrantsChangedService } from './grants-changed.service'
import { GRANTS_API } from './support-requests-api'
import {
  GrantListItem,
  GrantTab,
  GrantTabCounts,
  GrantsAllPage,
  GrantsNew
} from './support-requests-api.types'

/** A tab as the user sees it (colour name) and as the API spells it. */
export interface GrantTabView {
  /** Value sent as `tab`. */
  tab: GrantTab
  /** i18n key suffix under `SUPPORT.tabs`. */
  labelKey: 'all' | 'red' | 'expired' | 'gray' | 'yellow' | 'green'
}

/** All, Red, Expired, Gray (New), Yellow (InProgress), Green (Done). */
export const GRANT_TAB_VIEWS: readonly GrantTabView[] = [
  { tab: 'all', labelKey: 'all' },
  { tab: 'red', labelKey: 'red' },
  { tab: 'expired', labelKey: 'expired' },
  { tab: 'new', labelKey: 'gray' },
  { tab: 'inProgress', labelKey: 'yellow' },
  { tab: 'done', labelKey: 'green' }
]

/** Margin added to a boundary so the server has certainly crossed it. */
export const BOUNDARY_MARGIN_MS = 1000
/** Ignore a focus/visibility trigger this soon after another one. */
export const VIEW_TRIGGER_WINDOW_MS = 750
/** First wait before retrying after a failed load; doubles up to the cap. */
export const RETRY_BASE_MS = 5000
export const RETRY_MAX_MS = 60_000
/** `setTimeout` cannot wait longer than a signed 32-bit number of ms. */
const MAX_TIMER_MS = 2_147_483_647

const EMPTY_COUNTS: GrantTabCounts = {
  all: 0,
  red: 0,
  expired: 0,
  new: 0,
  inProgress: 0,
  done: 0
}

/**
 * Page-scoped state of the support requests lists (provided in the route).
 *
 * Membership, order and tab counts are SERVER-authoritative: this store never
 * moves or reclassifies a row. `grant-rules` only gives colour, label and time
 * remaining between fetches. Every response feeds `ServerClock`.
 *
 * One coalesced `refresh()` reloads both tables and the counts. Calls that
 * arrive while it runs set a dirty flag and cause exactly ONE follow-up.
 * Triggers: a row crossing a boundary (one timer aimed at the next one among
 * the loaded rows), the inbox ping, tab visibility or window focus regained,
 * realtime reconnect, the user's own actions and a change of the session user.
 */
@Injectable()
export class SupportRequestsStore {
  private readonly api = inject(GRANTS_API)
  private readonly clock = inject(ServerClock)
  private readonly realtime = inject(NOTIFICATIONS_REALTIME)
  private readonly auth = inject(AuthService)
  private readonly changed = inject(GrantsChangedService)
  private readonly doc = inject(DOCUMENT)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _tab = signal<GrantTab>('all')
  private readonly _pageNumber = signal(1)
  private readonly _pageSize = signal<number>(DEFAULT_PAGE_SIZE)
  private readonly _highlightGrantId = signal<string | null>(null)

  private busy = false
  private dirty = false
  private pending = 0
  /** The running refresh was started by a focus/visibility trigger. */
  private busyByView = false
  private lastViewTriggerAt = Number.NEGATIVE_INFINITY
  private failures = 0
  /** The current round of loads already counted one failure. */
  private failureCounted = false
  private newFailed = false
  private allFailed = false
  private destroyed = false
  private entered = false
  private boundaryTimer: ReturnType<typeof setTimeout> | null = null
  private newSub: Subscription | null = null
  private allSub: Subscription | null = null

  /** Table 1: open requests created less than 3 days ago. */
  readonly newTable = createResource<GrantsNew>()
  /** Table 2: the rest, filtered by `tab`, paged. */
  readonly allTable = createResource<GrantsAllPage>()

  readonly tabs = GRANT_TAB_VIEWS
  readonly pageSizes = PAGE_SIZES
  /** The API value of the active tab. */
  readonly tab = this._tab.asReadonly()
  readonly pageNumber = this._pageNumber.asReadonly()
  readonly pageSize = this._pageSize.asReadonly()
  /** Id of the request a notification pointed at (null for none). */
  readonly highlightGrantId = this._highlightGrantId.asReadonly()

  readonly newRows = computed<GrantListItem[]>(
    () => this.newTable().data?.items ?? []
  )
  readonly allRows = computed<GrantListItem[]>(
    () => this.allTable().data?.items ?? []
  )
  readonly totalCount = computed(() => this.allTable().data?.totalCount ?? 0)
  /** Server counts of Table 2 (zeros before the first answer). */
  readonly tabCounts = computed<GrantTabCounts>(
    () => this.allTable().data?.tabCounts ?? EMPTY_COUNTS
  )
  /** False until the server answered once: show no count, not a fake 0. */
  readonly tabCountsKnown = computed(() => this.allTable().data !== null)
  /** A reload runs over rows already shown: render them dimmed. */
  readonly newReloading = computed(() => isReloading(this.newTable()))
  readonly allReloading = computed(() => isReloading(this.allTable()))

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.clearBoundaryTimer()
      this.newSub?.unsubscribe()
      this.allSub?.unsubscribe()
    })

    const pings = this.realtime.ping$.subscribe(() => this.refresh())
    const reconnects = this.realtime.reconnect$.subscribe(() => this.refresh())
    this.destroyRef.onDestroy(() => {
      pings.unsubscribe()
      reconnects.unsubscribe()
    })

    // The route provider keeps this store alive while the user is on another
    // page: a grant changed there (the edit page's Done) must still reload it.
    const changes = this.changed.changed$.subscribe(() => this.refresh())
    this.destroyRef.onDestroy(() => changes.unsubscribe())

    const view = this.doc.defaultView
    const onVisible = () => {
      if (this.doc.visibilityState !== 'hidden') this.refreshOnView()
    }
    const onFocus = () => this.refreshOnView()
    this.doc.addEventListener('visibilitychange', onVisible)
    view?.addEventListener('focus', onFocus)
    this.destroyRef.onDestroy(() => {
      this.doc.removeEventListener('visibilitychange', onVisible)
      view?.removeEventListener('focus', onFocus)
    })

    // A different session user (the mock admin switch): reload once.
    let firstUser = true
    effect(() => {
      this.auth.userId()
      if (firstUser) {
        firstUser = false
        return
      }
      untracked(() => this.refresh())
    })

    this.refresh()
  }

  // ---- refresh ----

  /**
   * Reloads both tables and the counts. While one runs, further calls only
   * mark the store dirty and ONE follow-up runs after it.
   */
  refresh(): void {
    this.run(false)
  }

  /**
   * The list page was opened again while this store stayed alive: reload so no
   * row shows an old state. A load that is already running is fresh enough
   * (the first visit is served by the load the store starts itself).
   */
  refreshOnEnter(): void {
    if (!this.entered) {
      this.entered = true
      return
    }
    if (!this.busy) this.run(false)
  }

  /**
   * Window focus and tab visibility usually fire together: one of them within
   * `VIEW_TRIGGER_WINDOW_MS` of the other, or while a refresh that one of them
   * started still runs, adds nothing.
   */
  private refreshOnView(): void {
    const now = Date.now()
    if (now - this.lastViewTriggerAt < VIEW_TRIGGER_WINDOW_MS) return
    this.lastViewTriggerAt = now
    if (this.busy && this.busyByView) return
    this.run(true)
  }

  private run(byView: boolean): void {
    if (this.destroyed) return
    if (this.busy) {
      this.dirty = true
      return
    }
    this.busy = true
    this.busyByView = byView
    this.failureCounted = false
    this.dirty = false
    this.pending = 2
    this.loadNew(true)
    this.loadAll(true)
  }

  /** Call after the user's own Start, TakeOver or Complete succeeded. */
  refreshAfterOwnAction(): void {
    this.refresh()
  }

  /** Alias of `refreshAfterOwnAction()`. */
  onOwnAction(): void {
    this.refresh()
  }

  // ---- tables ----

  setTab(tab: GrantTab): void {
    if (tab === this._tab()) return
    this._tab.set(tab)
    this._pageNumber.set(1)
    this.loadAll(false)
  }

  setPage(pageNumber: number): void {
    const next = Math.max(1, Math.floor(pageNumber) || 1)
    if (next === this._pageNumber()) return
    this._pageNumber.set(next)
    this.loadAll(false)
  }

  /** Only 10, 20 or 50; a change goes back to page 1. */
  setPageSize(size: number): void {
    if (!(PAGE_SIZES as readonly number[]).includes(size)) return
    if (size === this._pageSize()) return
    this._pageSize.set(size)
    this._pageNumber.set(1)
    this.loadAll(false)
  }

  retryNew(): void {
    this.loadNew(false)
  }

  retryAll(): void {
    this.loadAll(false)
  }

  setHighlightGrantId(id: string | null): void {
    this._highlightGrantId.set(id)
  }

  // ---- internals ----

  private loadNew(tracked: boolean): void {
    if (!tracked) this.failureCounted = false
    const source$ = this.api.getNew().pipe(
      tap({
        next: (res) => {
          this.clock.sync(res.serverNow)
          this.newFailed = false
          this.afterSuccess()
          this.scheduleBoundary(res.items, this.allRows())
        },
        error: () => {
          this.newFailed = true
          this.scheduleRetry()
        }
      })
    )
    this.newSub = connectResource(this.newTable, this.track(source$, tracked))
  }

  private loadAll(tracked: boolean): void {
    if (!tracked) this.failureCounted = false
    const page = this._pageNumber()
    const source$ = this.api
      .getAll({
        tab: this._tab(),
        pageNumber: page,
        pageSize: this._pageSize()
      })
      .pipe(
        tap({
          next: (res) => {
            this.clock.sync(res.serverNow)
            this.allFailed = false
            this.afterSuccess()
            // The list shrank under the page the user was on: go to the last.
            if (page > 1 && res.items.length === 0 && res.totalCount > 0) {
              const last = Math.ceil(res.totalCount / this._pageSize())
              queueMicrotask(() => {
                if (this.destroyed || this._pageNumber() !== page) return
                this._pageNumber.set(Math.max(1, last))
                this.loadAll(false)
              })
            }
            this.scheduleBoundary(this.newRows(), res.items)
          },
          error: () => {
            this.allFailed = true
            this.scheduleRetry()
          }
        })
      )
    this.allSub = connectResource(this.allTable, this.track(source$, tracked))
  }

  /** Counts a refresh load; the refresh ends when both have ended. */
  private track<T>(source$: Observable<T>, tracked: boolean): Observable<T> {
    if (!tracked) return source$
    return source$.pipe(
      finalize(() => {
        this.pending = Math.max(0, this.pending - 1)
        if (this.pending > 0) return
        this.busy = false
        this.busyByView = false
        if (this.dirty && !this.destroyed) {
          this.dirty = false
          queueMicrotask(() => this.refresh())
        }
      })
    )
  }

  private clearBoundaryTimer(): void {
    if (this.boundaryTimer !== null) clearTimeout(this.boundaryTimer)
    this.boundaryTimer = null
  }

  /**
   * ONE timer aimed at the next boundary (1 day left, 3 days old, 7 days old)
   * among the given rows; when it fires it runs one `refresh()`. Nothing
   * ahead means no timer.
   */
  private scheduleBoundary(
    first: readonly GrantListItem[],
    second: readonly GrantListItem[]
  ): void {
    // A table that failed keeps its retry timer: the other's success must not
    // replace it with a later boundary.
    if (this.newFailed || this.allFailed) return
    this.clearBoundaryTimer()
    if (this.destroyed) return
    const now = this.clock.nowMs()
    let next = Infinity
    for (const row of [...first, ...second]) {
      if (row.status === 'Done') continue
      const created = Date.parse(row.createdAt)
      const expires = Date.parse(row.expiresAt)
      for (const at of [
        expires - URGENT_WINDOW_MS,
        created + TABLE_ONE_WINDOW_MS,
        expires
      ]) {
        if (Number.isFinite(at) && at > now && at < next) next = at
      }
    }
    if (next === Infinity) return
    const delay = Math.min(MAX_TIMER_MS, next - now + BOUNDARY_MARGIN_MS)
    this.boundaryTimer = setTimeout(() => {
      this.boundaryTimer = null
      this.refresh()
    }, delay)
  }

  /** A success of both tables ends the failure streak. */
  private afterSuccess(): void {
    if (!this.newFailed && !this.allFailed) this.failures = 0
  }

  /**
   * A failed load leaves no timer armed (it is armed on success only): a
   * retry refresh is armed instead, after 5 s and doubling to 60 s on repeated
   * failures, so it never loops tightly. Its success re-arms the boundary
   * timer from the rows it loads.
   */
  private scheduleRetry(): void {
    if (this.destroyed) return
    if (!this.failureCounted) {
      this.failureCounted = true
      this.failures++
    }
    const backoff = Math.min(
      RETRY_MAX_MS,
      RETRY_BASE_MS * 2 ** (this.failures - 1)
    )
    this.clearBoundaryTimer()
    this.boundaryTimer = setTimeout(() => {
      this.boundaryTimer = null
      this.refresh()
    }, backoff)
  }
}
