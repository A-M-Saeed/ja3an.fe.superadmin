import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import { Observable, Subscription, catchError, throwError } from 'rxjs'
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from '@core/http/api-paging'
import { STORAGE_KEYS } from '@core/storage/storage-keys'
import {
  connectResource,
  createResource,
  isReloading
} from '@shared/models/resource'
import { RESTAURANTS_API } from './restaurants-api'
import { RestaurantsPage, RestaurantsQuery } from './restaurants-api.types'

/** `maxlength` of the search box and the server limit of `q`. */
export const MAX_SEARCH_LENGTH = 100
export const SEARCH_DEBOUNCE_MS = 400

export type RestaurantsViewMode = 'cards' | 'rows'
const VIEW_MODES: readonly RestaurantsViewMode[] = ['cards', 'rows']
export const DEFAULT_VIEW_MODE: RestaurantsViewMode = 'cards'

function readView(): RestaurantsViewMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.view)
    return VIEW_MODES.find((m) => m === stored) ?? DEFAULT_VIEW_MODE
  } catch {
    return DEFAULT_VIEW_MODE
  }
}

function writeView(mode: RestaurantsViewMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.view, mode)
  } catch {
    // storage blocked or full: the choice just is not remembered
  }
}

/**
 * Page-scoped state of the restaurants list (provided in the route). The
 * view mode (cards or rows) is remembered in `sa_view`; both views share the
 * same query and page size (default 20).
 */
@Injectable()
export class RestaurantsListStore {
  private readonly api = inject(RESTAURANTS_API)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _view = signal<RestaurantsViewMode>(readView())
  private readonly _searchText = signal('')
  private readonly _q = signal('')
  private readonly _pageNumber = signal(1)
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE)
  private generation = 0
  /** One logo-error reload per list load: a dead URL never loops. */
  private logoReloadUsed = false
  private debounceTimer: ReturnType<typeof setTimeout> | null = null
  private destroyed = false
  private sub: Subscription | null = null

  readonly viewMode = this._view.asReadonly()
  /** Raw text of the search box (at most 100 characters, not yet applied). */
  readonly searchText = this._searchText.asReadonly()
  readonly pageNumber = this._pageNumber.asReadonly()
  readonly pageSize = this._pageSize.asReadonly()
  readonly pageSizes = PAGE_SIZES
  readonly list = createResource<RestaurantsPage>()

  /** The applied query as sent to the API. */
  readonly query = computed<RestaurantsQuery>(() => {
    const query: RestaurantsQuery = {
      pageNumber: this._pageNumber(),
      pageSize: this._pageSize()
    }
    if (this._q()) query.q = this._q()
    return query
  })
  readonly hasFilters = computed(
    () => this._searchText().trim() !== '' || this._q() !== ''
  )
  readonly items = computed(() => this.list().data?.items ?? [])
  readonly totalCount = computed(() => this.list().data?.totalCount ?? 0)
  /** A reload runs over rows already shown: render them dimmed. */
  readonly reloading = computed(() => isReloading(this.list()))

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.clearDebounce()
      this.sub?.unsubscribe()
    })
    this.load(true)
  }

  setViewMode(mode: RestaurantsViewMode): void {
    if (!VIEW_MODES.includes(mode) || mode === this._view()) return
    this._view.set(mode)
    writeView(mode)
  }

  /** Applied after 400 ms of quiet, trimmed; unchanged text does nothing. */
  setSearchText(text: string): void {
    const raw = (text ?? '').slice(0, MAX_SEARCH_LENGTH)
    this._searchText.set(raw)
    this.clearDebounce()
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      if (this.destroyed) return
      const next = raw.trim()
      if (next === this._q()) return
      this._q.set(next)
      this._pageNumber.set(1)
      this.load(true)
    }, SEARCH_DEBOUNCE_MS)
  }

  clearSearch(): void {
    this.clearDebounce()
    this._searchText.set('')
    if (this._q() === '') return
    this._q.set('')
    this._pageNumber.set(1)
    this.load(true)
  }

  setPage(pageNumber: number): void {
    const next = Math.max(1, Math.floor(pageNumber) || 1)
    if (next === this._pageNumber()) return
    this._pageNumber.set(next)
    this.load(true)
  }

  /** Only 10, 20 or 50; a change goes back to page 1. */
  setPageSize(size: number): void {
    if (!PAGE_SIZES.includes(size as 10) || size === this._pageSize()) return
    this._pageSize.set(size)
    this._pageNumber.set(1)
    this.load(true)
  }

  retry(): void {
    this.load(true)
  }

  /**
   * A logo image failed to load (a presigned URL may have expired): reload the
   * list once so fresh URLs arrive. Ignored while loading, for an id not on
   * screen, and after the one reload of this list load. The URL is not touched.
   */
  onLogoError(id: string): void {
    if (this.logoReloadUsed || this.list().status === 'loading') return
    if (!this.items().some((r) => r.id === id)) return
    this.load(false)
    this.logoReloadUsed = true
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer)
    this.debounceTimer = null
  }

  private load(userInitiated: boolean): void {
    if (userInitiated) this.logoReloadUsed = false
    const generation = ++this.generation
    this.sub = connectResource(
      this.list,
      this.guard(this.api.getList(this.query()), generation)
    )
  }

  /** Rows on screen belong to an older query after a failure: drop them. */
  private guard(
    source$: Observable<RestaurantsPage>,
    generation: number
  ): Observable<RestaurantsPage> {
    return source$.pipe(
      catchError((err: unknown) => {
        if (!this.destroyed && generation === this.generation) {
          this.list.update((r) => ({ ...r, data: null }))
        }
        return throwError(() => err)
      })
    )
  }
}
