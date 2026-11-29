import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import {
  NEVER,
  Observable,
  Subscription,
  catchError,
  tap,
  throwError
} from 'rxjs'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import { toApiError } from '@core/http/api-error'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import {
  BranchOption,
  RestaurantOption
} from '@core/restaurant-options/restaurant-options-api.types'
import {
  filterRestaurants,
  searchRestaurants
} from '@core/restaurant-options/restaurant-search'
import { isValidCurrency, normalizeCurrency } from '@shared/models/currency'
import {
  Period,
  RANGE_ERROR_CODES,
  defaultPeriod,
  isSamePeriod,
  resolvePeriod,
  validateCustomRange
} from '@shared/models/period'
import { connectResource, createResource } from '@shared/models/resource'
import { RESTAURANTS_SALES_API } from './restaurants-sales-api'
import { SalesRequest, SalesResult } from './restaurants-sales-api.types'

const RANGE_CODE = /^SuperAdmin\.Range\./
const BRANCH_CODES = new Set([
  'SuperAdmin.Dashboard.BranchNotInRestaurant',
  'SuperAdmin.Dashboard.BranchesRequireSingleRestaurant'
])
const NOT_FOUND_CODE = 'Restaurant.NotFound'
const MISMATCH_CODE = 'SuperAdmin.Dashboard.CurrencyMismatch'

export const DEFAULT_CURRENCY = 'EGP'

/**
 * Page-scoped state of the restaurants sales page (provided in the route).
 * Selection: one currency (default EGP, never mixed), restaurant ids and
 * branch ids. The restaurant list (`Options`) and the sales result are two
 * independent resources: the list fails and retries on its own, the charts
 * and the totals come from ONE call and fail and retry together. Search is
 * client side over the loaded list: no request per keystroke.
 */
@Injectable()
export class RestaurantsSalesStore {
  private readonly optionsApi = inject(RESTAURANT_OPTIONS_API)
  private readonly salesApi = inject(RESTAURANTS_SALES_API)
  private readonly destroyRef = inject(DestroyRef)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  private readonly _currency = signal(DEFAULT_CURRENCY)
  private readonly _restaurantIds = signal<string[]>([])
  private readonly _branchIds = signal<string[]>([])
  private readonly _searchText = signal('')
  private readonly _period = signal<Period>(defaultPeriod())
  private readonly _serverErrorCode = signal<string | null>(null)

  /** The last period a load succeeded for (fallback on a server range error). */
  private lastGood: Period = this._period()
  /** Bumped by every change of the request; late errors of older ones drop. */
  private generation = 0
  private revertPending = false
  private reacting = false
  private destroyed = false
  private salesSub: Subscription | null = null
  private optionsSub: Subscription | null = null
  private branchesSub: Subscription | null = null
  private recoverSub: Subscription | null = null

  readonly currency = this._currency.asReadonly()
  readonly restaurantIds = this._restaurantIds.asReadonly()
  readonly branchIds = this._branchIds.asReadonly()
  readonly searchText = this._searchText.asReadonly()
  readonly period = this._period.asReadonly()
  /** A `SuperAdmin.Range.*` code (client or server) for the period filter. */
  readonly serverErrorCode = this._serverErrorCode.asReadonly()

  /** The restaurant list (own state); loaded once per page visit. */
  readonly options = createResource<RestaurantOption[]>()
  readonly branches = createResource<BranchOption[]>()
  /** One call feeding both charts and both totals. */
  readonly sales = createResource<SalesResult>()

  private readonly allOptions = computed(() => this.options().data ?? [])

  /** Distinct normalised currencies of the options (the selected one too). */
  readonly currencies = computed(() => {
    const codes = new Set<string>([this._currency()])
    for (const o of this.allOptions()) {
      if (isValidCurrency(o.currency)) codes.add(normalizeCurrency(o.currency))
    }
    return [...codes].sort()
  })

  /** Every restaurant of the selected currency, active and inactive. */
  readonly offeredRestaurants = computed(() => {
    const currency = this._currency()
    return filterRestaurants(
      this.allOptions().filter(
        (o) => normalizeCurrency(o.currency) === currency
      ),
      '',
      this.lang()
    )
  })

  /** Search suggestions: client side, selected currency, at most 10. */
  readonly suggestions = computed(() =>
    searchRestaurants(this.allOptions(), this._searchText(), {
      currency: this._currency(),
      lang: this.lang()
    })
  )
  readonly noSuggestions = computed(
    () => this._searchText() !== '' && this.suggestions().length === 0
  )

  /** The single selected restaurant when the branch filter applies. */
  readonly branchRestaurantId = computed<string | null>(() => {
    const ids = this._restaurantIds()
    if (ids.length !== 1) return null
    const option = this.allOptions().find((o) => o.id === ids[0])
    return option && option.branchCount > 0 ? option.id : null
  })
  readonly branchFilterApplies = computed(
    () => this.branchRestaurantId() !== null
  )

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.salesSub?.unsubscribe()
      this.optionsSub?.unsubscribe()
      this.branchesSub?.unsubscribe()
      this.recoverSub?.unsubscribe()
    })
    this.loadOptions()
    this.loadSales()
  }

  /** Typed text of the search box (trimmed; blank means no suggestions). */
  setSearchText(text: string): void {
    this._searchText.set((text ?? '').trim())
  }

  /** The one selected-ids model the search box and the filter share. */
  selectRestaurants(ids: readonly string[]): void {
    const next = [...new Set(ids)]
    const previous = this.branchRestaurantId()
    this._restaurantIds.set(next)
    this.afterSelectionChange(previous)
  }

  setBranchIds(ids: readonly string[]): void {
    if (!this.branchFilterApplies()) return
    this._branchIds.set([...new Set(ids)])
    this.generation++
    this.loadSales()
  }

  /** Changing the currency drops other-currency restaurants and branches. */
  setCurrency(value: string): void {
    const currency = normalizeCurrency(value)
    if (!currency || currency === this._currency()) return
    this._currency.set(currency)
    this._searchText.set('')
    this._restaurantIds.set(this.keepOfCurrency(this._restaurantIds()))
    this._branchIds.set([])
    // Never keep another currency's figures on screen.
    this.sales.set({ status: 'idle', data: null, errorCode: null })
    this.afterSelectionChange(null)
  }

  /** Applies a period; an invalid or rejected range keeps the previous one. */
  setPeriod(next: Period): void {
    if (next.preset === 'custom') {
      const err = validateCustomRange(next.range.from, next.range.to)
      if (err) {
        this._serverErrorCode.set(RANGE_ERROR_CODES[err])
        return
      }
    }
    this._serverErrorCode.set(null)
    this.generation++
    this._period.set(next)
    this.loadSales()
  }

  /** Also re-runs the sales call when that one is in error too. */
  retryOptions(): void {
    this.loadOptions()
    if (this.sales().status === 'error') this.loadSales()
  }

  retrySales(): void {
    this.loadSales()
  }

  retryBranches(): void {
    this.loadBranches()
  }

  private loadOptions(): void {
    this.optionsSub = connectResource(
      this.options,
      this.optionsApi.getOptions()
    )
  }

  private loadBranches(): void {
    const id = this.branchRestaurantId()
    if (id === null) {
      this.branchesSub?.unsubscribe()
      this.branchesSub = null
      this.branches.set({ status: 'idle', data: null, errorCode: null })
      return
    }
    this.branchesSub = connectResource(
      this.branches,
      this.optionsApi.getBranches(id)
    )
  }

  /** Branch picks live only with exactly one restaurant that has branches. */
  private afterSelectionChange(previousSingle: string | null): void {
    const single = this.branchRestaurantId()
    if (single === null || single !== previousSingle) this._branchIds.set([])
    this.generation++
    this.loadBranches()
    this.loadSales()
  }

  /** Keeps ids whose Options currency matches; unknown ids are kept. */
  private keepOfCurrency(ids: readonly string[]): string[] {
    const currency = this._currency()
    const byId = new Map(this.allOptions().map((o) => [o.id, o]))
    return ids.filter((id) => {
      const o = byId.get(id)
      return !o || normalizeCurrency(o.currency) === currency
    })
  }

  /** Re-reads Cairo "today" for a preset period, at the start of a load. */
  private current(): Period {
    const resolved = resolvePeriod(this._period())
    if (!isSamePeriod(resolved, this._period())) this._period.set(resolved)
    return resolved
  }

  private request(period: Period): SalesRequest {
    return {
      from: period.range.from,
      to: period.range.to,
      currency: this._currency(),
      restaurantIds: [...this._restaurantIds()],
      branchIds: [...this._branchIds()]
    }
  }

  private loadSales(): void {
    const period = this.current()
    this.salesSub = connectResource(
      this.sales,
      this.guard(this.salesApi.getSales(this.request(period)), period)
    )
  }

  private later(fn: () => void): void {
    queueMicrotask(() => {
      if (!this.destroyed) fn()
    })
  }

  /**
   * A success marks the period as the last good one. Range errors restore it;
   * the branch, not-found and currency errors repair the selection and reload
   * once; any other error goes to the charts and totals.
   */
  private guard(
    source$: Observable<SalesResult>,
    period: Period
  ): Observable<SalesResult> {
    const generation = this.generation
    return source$.pipe(
      tap(() => {
        if (generation === this.generation) this.lastGood = period
      }),
      catchError((err: unknown) => {
        const code = toApiError(err).code
        const stale = this.destroyed || generation !== this.generation
        if (RANGE_CODE.test(code)) return this.onRangeError(err, code, stale)
        if (BRANCH_CODES.has(code)) return this.onBranchError(err, stale)
        if (code === NOT_FOUND_CODE) return this.onNotFound(err, stale)
        if (code === MISMATCH_CODE) return this.onMismatch(err, stale)
        return throwError(() => err)
      })
    )
  }

  private onRangeError(
    err: unknown,
    code: string,
    stale: boolean
  ): Observable<never> {
    if (stale || this.revertPending) return NEVER
    const fallback = this.lastGood
    if (isSamePeriod(fallback, this._period())) return throwError(() => err)
    this.revertPending = true
    this._serverErrorCode.set(code)
    queueMicrotask(() => {
      this.revertPending = false
      if (this.destroyed) return
      this.generation++
      this._period.set(fallback)
      this.loadSales()
    })
    return NEVER
  }

  private onBranchError(err: unknown, stale: boolean): Observable<never> {
    if (stale) return NEVER
    if (this._branchIds().length === 0) return throwError(() => err)
    this._branchIds.set([])
    this.generation++
    this.later(() => this.loadSales())
    return NEVER
  }

  /** The error does not name the id: re-read the list and drop what is gone. */
  private onNotFound(err: unknown, stale: boolean): Observable<never> {
    if (stale || this.reacting) return NEVER
    this.reacting = true
    this.generation++
    this.later(() => {
      this.recoverSub?.unsubscribe()
      this.recoverSub = this.optionsApi.getOptions().subscribe({
        next: (list) => {
          this.reacting = false
          this.options.set({ status: 'ready', data: list, errorCode: null })
          const known = new Set(list.map((o) => o.id))
          const ids = this._restaurantIds()
          const kept = ids.filter((id) => known.has(id))
          if (kept.length === ids.length) {
            this.fail(err)
            return
          }
          this.selectRestaurants(kept)
        },
        error: (e: unknown) => {
          this.reacting = false
          this.fail(e)
        }
      })
    })
    return NEVER
  }

  /** Drops the restaurants whose Options currency differs, then reloads. */
  private onMismatch(err: unknown, stale: boolean): Observable<never> {
    if (stale) return NEVER
    const ids = this._restaurantIds()
    const kept = this.keepOfCurrency(ids)
    if (kept.length === ids.length) return throwError(() => err)
    this.generation++
    this.later(() => this.selectRestaurants(kept))
    return NEVER
  }

  private fail(err: unknown): void {
    this.sales.update((r) => ({
      ...r,
      status: 'error',
      errorCode: toApiError(err).code
    }))
  }
}
