import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core'
import { Observable, Subscription, map, of, switchMap, tap } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiHolder, toApiError } from '@core/http/api-error'
import { ServerClock } from '@core/time/server-clock.service'
import { connectResource, createResource } from '@shared/models/resource'
import { GRANTS_API } from './support-requests-api'
import {
  CHANGES_PAGE_SIZE,
  ChangeEntry,
  ChangesPage,
  GRANT_ERROR,
  Grant
} from './support-requests-api.types'

/** One UI page of the changes list, newest first. */
export interface ChangesView {
  /** Rows of this UI page, newest first. */
  items: ChangeEntry[]
  /** UI page (1 = the newest rows). */
  pageNumber: number
  pageSize: number
  totalCount: number
  totalPages: number
}

/** What the caller (Part B actions) should do after an action error. */
export interface GrantErrorReaction {
  code: string
  /** False for a code this store has no reaction for (show the generic error). */
  handled: boolean
  /** `value.holder` of the failed body (takeover dialog, "held by" text). */
  holder: ApiHolder | null
  /** `Grant.AlreadyHolder`: the user already holds it, open edit mode. */
  openEdit: boolean
  /** `Grant.NotHolder`: end edit mode (FE-T247). */
  endEdit: boolean
  /** `Grant.NotFound`: the page is now in the "request not found" state. */
  notFound: boolean
}

const STALE_HOLDER_KEY = 'SUPPORT.stale.holder'
const STALE_VERSION_KEY = 'SUPPORT.stale.version'

/**
 * Codes that mean "someone else holds it / holder changed" (notice names the
 * holder change) versus every other state mismatch (generic stale notice).
 */
const HOLDER_CODES: readonly string[] = [
  GRANT_ERROR.alreadyStarted,
  GRANT_ERROR.holderChanged,
  GRANT_ERROR.notHolder
]
const REFETCH_CODES: readonly string[] = [
  GRANT_ERROR.staleVersion,
  GRANT_ERROR.alreadyStarted,
  GRANT_ERROR.holderChanged,
  GRANT_ERROR.alreadyDone,
  GRANT_ERROR.alreadyHolder,
  GRANT_ERROR.notInProgress,
  GRANT_ERROR.expired,
  GRANT_ERROR.notHolder
]

/**
 * Page-scoped state of one support request (`:grantId`): the grant and its
 * changes, two independent resources with their own error and Retry.
 *
 * Changes come newest first. The server orders ascending, so with `n` server
 * pages of `CHANGES_PAGE_SIZE` the UI page `p` is server page `n - p + 1`
 * (rows reversed inside the page). That takes TWO requests: page 1 only to
 * read `totalCount`, then the mapped page (one request when `n` is 1).
 */
@Injectable()
export class GrantDetailStore {
  private readonly api = inject(GRANTS_API)
  private readonly clock = inject(ServerClock)
  private readonly auth = inject(AuthService)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _grantId = signal<string | null>(null)
  private readonly _changesPage = signal(1)
  private readonly _notice = signal<string | null>(null)
  private readonly _fromNotification = signal(false)
  private readonly _highlightedChangeId = signal<string | null>(null)

  private grantSub: Subscription | null = null
  private changesSub: Subscription | null = null
  private destroyed = false

  readonly grant = createResource<Grant>()
  readonly changes = createResource<ChangesView>()

  readonly grantId = this._grantId.asReadonly()
  /** UI page of the changes list (1 = newest). */
  readonly changesPage = this._changesPage.asReadonly()
  /** Translation key of the last stale/holder notice (null for none). */
  readonly notice = this._notice.asReadonly()
  /** True when the page was opened from a notification. */
  readonly fromNotification = this._fromNotification.asReadonly()
  /**
   * The change row to scroll into view and highlight: the one set with
   * `highlightChange`, else the newest change on page 1 when opened from a
   * notification, else null. Needs the changes to be loaded.
   */
  readonly highlightChangeId = computed<string | null>(() => {
    const explicit = this._highlightedChangeId()
    if (explicit) return explicit
    if (!this._fromNotification()) return null
    const view = this.changes().data
    return view && view.pageNumber === 1 ? (view.items[0]?.id ?? null) : null
  })
  /** `Grant.NotFound` on either call: render "request not found". */
  readonly notFound = computed(
    () =>
      this.grant().errorCode === GRANT_ERROR.notFound ||
      this.changes().errorCode === GRANT_ERROR.notFound
  )

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.grantSub?.unsubscribe()
      this.changesSub?.unsubscribe()
    })

    // A different session user (the mock admin switch): refetch once.
    let firstUser = true
    effect(() => {
      this.auth.userId()
      if (firstUser) {
        firstUser = false
        return
      }
      untracked(() => {
        if (this._grantId()) this.refresh()
      })
    })
  }

  /** Opens a grant: both resources load in parallel, changes on page 1. */
  load(
    grantId: string,
    options: { fromNotification?: boolean; highlightChangeId?: string } = {}
  ): void {
    this._grantId.set(grantId)
    this._changesPage.set(1)
    this._notice.set(null)
    this._fromNotification.set(options.fromNotification === true)
    this._highlightedChangeId.set(options.highlightChangeId ?? null)
    this.grant.set({ status: 'idle', data: null, errorCode: null })
    this.changes.set({ status: 'idle', data: null, errorCode: null })
    this.loadGrant()
    this.loadChanges()
  }

  /** Reloads the grant and the current changes page. */
  refresh(): void {
    if (!this._grantId()) return
    this.loadGrant()
    this.loadChanges()
  }

  retryGrant(): void {
    if (this._grantId()) this.loadGrant()
  }

  retryChanges(): void {
    if (this._grantId()) this.loadChanges()
  }

  setChangesPage(page: number): void {
    const next = Math.max(1, Math.floor(page) || 1)
    if (next === this._changesPage() || !this._grantId()) return
    this._changesPage.set(next)
    this.loadChanges()
  }

  highlightChange(id: string | null): void {
    this._highlightedChangeId.set(id)
  }

  clearNotice(): void {
    this._notice.set(null)
  }

  /**
   * Puts the grant returned by Start, TakeOver or Complete on screen without
   * a second request, and reloads the changes (the action wrote one).
   */
  applyGrant(grant: Grant): void {
    this.clock.sync(grant.serverNow)
    this.grantSub?.unsubscribe()
    this.grant.set({ status: 'ready', data: grant, errorCode: null })
    if (this._grantId()) this.loadChanges()
  }

  /**
   * The reaction to a failed Start, TakeOver or Complete: a SILENT refetch of
   * the grant (and changes) plus a `notice` key, never a global toast.
   * `Grant.NotFound` gives the "request not found" state instead. Returns what
   * the caller still has to do (open or end edit mode, show the holder).
   */
  handleActionError(err: unknown): GrantErrorReaction {
    const error = toApiError(err)
    const code = error.code
    const reaction: GrantErrorReaction = {
      code,
      handled: false,
      holder: error.holder ?? null,
      openEdit: code === GRANT_ERROR.alreadyHolder,
      endEdit: code === GRANT_ERROR.notHolder,
      notFound: code === GRANT_ERROR.notFound
    }
    if (reaction.notFound) {
      this.grantSub?.unsubscribe()
      this.grant.update((r) => ({ ...r, status: 'error', errorCode: code }))
      reaction.handled = true
      return reaction
    }
    if (!REFETCH_CODES.includes(code)) return reaction
    reaction.handled = true
    this._notice.set(
      code === GRANT_ERROR.alreadyHolder
        ? null
        : HOLDER_CODES.includes(code)
          ? STALE_HOLDER_KEY
          : STALE_VERSION_KEY
    )
    this.refresh()
    return reaction
  }

  // ---- internals ----

  private loadGrant(): void {
    const id = this._grantId()
    if (!id) return
    this.grantSub = connectResource(
      this.grant,
      this.api.getGrant(id).pipe(tap((g) => this.clock.sync(g.serverNow)))
    )
  }

  private loadChanges(): void {
    const id = this._grantId()
    if (!id) return
    this.changesSub = connectResource(
      this.changes,
      this.changesView(id, this._changesPage())
    )
  }

  private changesView(id: string, uiPage: number): Observable<ChangesView> {
    const size = CHANGES_PAGE_SIZE
    const view = (res: ChangesPage, page: number, pages: number) => ({
      items: [...res.items].reverse(),
      pageNumber: page,
      pageSize: size,
      totalCount: res.totalCount,
      totalPages: pages
    })
    return this.api.getChanges(id, 1, size).pipe(
      tap((res) => this.clock.sync(res.serverNow)),
      switchMap((first) => {
        const pages = Math.max(1, Math.ceil(first.totalCount / size))
        const page = Math.min(uiPage, pages)
        const serverPage = pages - page + 1
        if (page !== uiPage && !this.destroyed) this._changesPage.set(page)
        if (serverPage === 1) return of(view(first, page, pages))
        return this.api.getChanges(id, serverPage, size).pipe(
          tap((res) => this.clock.sync(res.serverNow)),
          map((res) => view(res, page, pages))
        )
      })
    )
  }
}
