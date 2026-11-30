import {
  DestroyRef,
  Injectable,
  WritableSignal,
  computed,
  inject,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import { Observable, Subscription } from 'rxjs'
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
import { RESTAURANTS_REVENUE_API } from './restaurants-revenue-api'
import {
  DashboardQuery,
  HeatmapResult,
  OperationsResult,
  OverviewResult,
  RestaurantsRankingResult,
  TopItemsResult
} from './restaurants-revenue-api.types'
import { percentDelta, pointsDelta } from './restaurants-revenue.definitions'
import {
  mapHeatmap,
  mapOperations,
  mapOverview,
  mapRanking,
  mapTopItems
} from './restaurants-revenue.mappers'
import { KpiTile, ViewMode } from './restaurants-revenue.models'
import { previousRange, rangeLength } from './restaurants-revenue.period'

const RANGE_CODE = /^SuperAdmin\.Range\./
const BRANCH_CODES = new Set([
  'SuperAdmin.Dashboard.BranchNotInRestaurant',
  'SuperAdmin.Dashboard.BranchesRequireSingleRestaurant'
])
const NOT_FOUND_CODE = 'Restaurant.NotFound'
const MISMATCH_CODE = 'SuperAdmin.Dashboard.CurrencyMismatch'

export const DEFAULT_CURRENCY = 'EGP'

/** Background refresh interval while the page is visible. */
export const REFRESH_INTERVAL_MS = 3 * 60_000

export type LoadReason = 'initial' | 'filter' | 'refresh' | 'retry'

export type CardKey =
  'overview' | 'operations' | 'heatmap' | 'topItems' | 'ranking'

/**
 * State of one card's request. `motion` changes only when the card's marks
 * should animate (first load, a filter change, a retry), never on a
 * background refresh: components key their animated elements on it.
 */
export interface DashResource<T> {
  status: 'idle' | 'loading' | 'ready' | 'error'
  data: T | null
  errorCode: string | null
  motion: number
}

const idle = <T>(motion = 0): DashResource<T> => ({
  status: 'idle',
  data: null,
  errorCode: null,
  motion
})

/**
 * Page-scoped state of the restaurants revenue dashboard (provided in the
 * route). Selection: one currency (default EGP, never mixed), restaurant ids
 * and branch ids. The restaurant list (`options`) and the five cards are
 * independent resources: each card loads, fails and retries on its own, and
 * keeps its old numbers (dimmed) while a new filter loads. Search is client
 * side over the loaded list: no request per keystroke.
 */
@Injectable()
export class RestaurantsRevenueStore {
  private readonly optionsApi = inject(RESTAURANT_OPTIONS_API)
  private readonly api = inject(RESTAURANTS_REVENUE_API)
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
  private motionCounter = 0
  private revertPending = false
  private reacting = false
  private destroyed = false
  private refreshTimer: ReturnType<typeof setInterval> | null = null
  private readonly cardSubs = new Map<CardKey, Subscription>()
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

  readonly range = computed(() => this._period().range)
  readonly previousRange = computed(() => previousRange(this.range()))
  readonly rangeDays = computed(() => rangeLength(this.range()))

  /** The restaurant list (own state); loaded once per page visit. */
  readonly options = createResource<RestaurantOption[]>()
  readonly branches = createResource<BranchOption[]>()

  readonly overviewRes = signal<DashResource<OverviewResult>>(idle())
  readonly operationsRes = signal<DashResource<OperationsResult>>(idle())
  readonly heatmapRes = signal<DashResource<HeatmapResult>>(idle())
  readonly topItemsRes = signal<DashResource<TopItemsResult>>(idle())
  readonly rankingRes = signal<DashResource<RestaurantsRankingResult>>(idle())

  readonly lastUpdated = signal<Date | null>(null)
  readonly refreshing = signal(false)

  /** A restaurant without a Currency setting counts as EGP. */
  private readonly allOptions = computed(() =>
    (this.options().data ?? []).map((o) =>
      (o.currency ?? '').trim() ? o : { ...o, currency: DEFAULT_CURRENCY }
    )
  )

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
        (o) => (normalizeCurrency(o.currency) || DEFAULT_CURRENCY) === currency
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

  /** Exactly one restaurant is selected: its figures sit beside the average. */
  readonly singleSelected = computed(() => this._restaurantIds().length === 1)
  /** The top items card is shown only for one restaurant. */
  readonly showTopItems = this.singleSelected

  readonly query = computed<DashboardQuery>(() => this.request(this._period()))

  // View models

  readonly overview = computed(() => {
    const data = this.overviewRes().data
    return data ? mapOverview(data, this.query()) : null
  })
  readonly handling = computed(() => {
    const data = this.operationsRes().data
    return data ? mapOperations(data) : null
  })
  readonly heatmap = computed(() => {
    const data = this.heatmapRes().data
    return data ? mapHeatmap(data) : null
  })
  readonly topItems = computed(() => {
    const data = this.topItemsRes().data
    return data ? mapTopItems(data) : null
  })
  readonly ranking = computed(() => {
    const data = this.rankingRes().data
    return data ? mapRanking(data) : null
  })

  /**
   * The ranking compares restaurants: hidden for one selected restaurant, and
   * once loaded when fewer than two restaurants have a row.
   */
  readonly showRanking = computed(() => {
    if (this.singleSelected()) return false
    const rows = this.ranking()
    return rows === null || rows.length >= 2
  })

  /** No orders in the selection, in either period. */
  readonly isEmpty = computed(() => {
    const ov = this.overview()
    return !!ov && ov.orders.current === 0 && ov.orders.previous === 0
  })

  /** The page skeleton shows until the first overview answer (or failure). */
  readonly initialLoading = computed(() => {
    const res = this.overviewRes()
    return (
      res.status === 'idle' || (res.status === 'loading' && res.data === null)
    )
  })

  /** No restaurant: the average per restaurant. One: it. 2+: their sum. */
  readonly viewMode = computed<ViewMode>(() => {
    const count = this._restaurantIds().length
    return count === 0 ? 'average' : count === 1 ? 'single' : 'multi'
  })

  /**
   * Revenue, Orders, Average order and Conversion. The primary value follows
   * the selection: the average per restaurant when none is picked, else the
   * selection's own (combined) figures with the average beside them. Delta,
   * sparkline and previous period always follow the primary value. Conversion
   * has no data at platform level (no menu views): its tile degrades.
   */
  readonly kpis = computed<KpiTile[] | null>(() => {
    const ov = this.overview()
    if (!ov) return null
    const mode = this.viewMode()
    const avg = ov.average
    const s = ov.series
    const noOrders = ov.orders.current === 0
    const hasAverage = avg.restaurantCount > 0
    const ratio = (revenue: number[], orders: number[]) =>
      revenue.map((r, i) => (orders[i] ? r / orders[i] : 0))
    const own = mode !== 'average'
    const tile = (
      key: 'revenue' | 'orders' | 'averageOrder',
      format: 'money' | 'count',
      figure: {
        current: number
        previous: number
        changePercent: number | null
      },
      spark: number[],
      average: number,
      averageDecimal: boolean
    ): KpiTile => ({
      key,
      format,
      current: noOrders ? null : figure.current,
      previous: figure.previous,
      delta: percentDelta(figure.current, figure.previous, {
        serverPercent: figure.changePercent
      }),
      spark,
      average: own && hasAverage ? average : null,
      averageDecimal
    })
    return [
      tile(
        'revenue',
        'money',
        own ? ov.revenue : avg.figures.revenue,
        own ? s.revenue : s.averageRevenue,
        avg.revenue,
        false
      ),
      tile(
        'orders',
        'count',
        own
          ? {
              current: ov.orders.current,
              previous: ov.orders.previous,
              changePercent: ov.ordersChangePercent
            }
          : avg.figures.orders,
        own ? s.orders : s.averageOrders,
        avg.orders,
        true
      ),
      tile(
        'averageOrder',
        'money',
        own ? ov.averageOrder : avg.figures.averageOrder,
        own
          ? ratio(s.revenue, s.orders)
          : ratio(s.averageRevenue, s.averageOrders),
        avg.averageOrder,
        false
      ),
      {
        key: 'conversion',
        format: 'percent',
        current: null,
        previous: null,
        delta: pointsDelta(null, null),
        spark: [],
        average: null,
        averageDecimal: false
      }
    ]
  })

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.stopAutoRefresh()
      this.cardSubs.forEach((sub) => sub.unsubscribe())
      this.optionsSub?.unsubscribe()
      this.branchesSub?.unsubscribe()
      this.recoverSub?.unsubscribe()
    })
    this.loadOptions()
    this.loadAll('initial')
  }

  // Selection actions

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
    this.loadAll('filter')
  }

  /** Changing the currency drops other-currency restaurants and branches. */
  setCurrency(value: string): void {
    if (!isValidCurrency(value)) return
    const currency = normalizeCurrency(value)
    if (currency === this._currency()) return
    this._currency.set(currency)
    this._searchText.set('')
    this._restaurantIds.set(this.keepOfCurrency(this._restaurantIds()))
    this._branchIds.set([])
    // Never keep another currency's figures on screen.
    this.cardSubs.forEach((sub) => sub.unsubscribe())
    this.cardSubs.clear()
    this.overviewRes.set(idle(this.overviewRes().motion))
    this.operationsRes.set(idle(this.operationsRes().motion))
    this.heatmapRes.set(idle(this.heatmapRes().motion))
    this.topItemsRes.set(idle(this.topItemsRes().motion))
    this.rankingRes.set(idle(this.rankingRes().motion))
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
    this.loadAll('filter')
  }

  // Refresh and retry

  /** The refresh button and the background timer: re-reads Cairo today. */
  refresh(): void {
    this.refreshing.set(true)
    this.loadAll('refresh')
  }

  startAutoRefresh(): void {
    this.stopAutoRefresh()
    this.refreshTimer = setInterval(() => {
      if (globalThis.document?.visibilityState !== 'hidden') this.refresh()
    }, REFRESH_INTERVAL_MS)
    // Timers are throttled in a hidden tab: catch up when it comes back.
    globalThis.document?.addEventListener(
      'visibilitychange',
      this.onVisibilityChange
    )
  }

  stopAutoRefresh(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer)
    this.refreshTimer = null
    globalThis.document?.removeEventListener(
      'visibilitychange',
      this.onVisibilityChange
    )
  }

  private readonly onVisibilityChange = (): void => {
    if (this.destroyed || globalThis.document?.visibilityState !== 'visible') {
      return
    }
    const at = this.lastUpdated()
    const stale = !at || Date.now() - at.getTime() >= REFRESH_INTERVAL_MS
    if (stale && !this.refreshing()) this.refresh()
  }

  /** Also re-runs every failed card when the list itself failed. */
  retryOptions(): void {
    this.loadOptions()
  }

  retryBranches(): void {
    this.loadBranches()
  }

  retry(card: CardKey): void {
    const period = this.current()
    this.motionCounter += 1
    this.fetchCard(card, this.request(period), period, 'retry')
  }

  // Loading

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
    this.loadAll('filter')
  }

  /** Keeps ids whose Options currency matches; unknown ids are kept. */
  private keepOfCurrency(ids: readonly string[]): string[] {
    const currency = this._currency()
    const byId = new Map(this.allOptions().map((o) => [o.id, o]))
    return ids.filter((id) => {
      const o = byId.get(id)
      return (
        !o || (normalizeCurrency(o.currency) || DEFAULT_CURRENCY) === currency
      )
    })
  }

  /** Re-reads Cairo "today" for a preset period, at the start of a load. */
  private current(): Period {
    const resolved = resolvePeriod(this._period())
    if (!isSamePeriod(resolved, this._period())) this._period.set(resolved)
    return resolved
  }

  private request(period: Period): DashboardQuery {
    return {
      from: period.range.from,
      to: period.range.to,
      currency: this._currency(),
      restaurantIds: [...this._restaurantIds()],
      branchIds: [...this._branchIds()]
    }
  }

  /** Fires every card's request in parallel; each settles on its own. */
  private loadAll(reason: LoadReason): void {
    const period = this.current()
    const query = this.request(period)
    if (reason !== 'refresh') this.motionCounter += 1
    this.fetchCard('overview', query, period, reason)
    this.fetchCard('operations', query, period, reason)
    this.fetchCard('heatmap', query, period, reason)
    this.fetchCard('ranking', query, period, reason)
    if (query.restaurantIds.length === 1) {
      this.fetchCard('topItems', query, period, reason)
    } else {
      this.cardSubs.get('topItems')?.unsubscribe()
      this.topItemsRes.set(idle(this.motionCounter))
    }
  }

  private fetchCard(
    card: CardKey,
    query: DashboardQuery,
    period: Period,
    reason: LoadReason
  ): void {
    switch (card) {
      case 'overview':
        return this.fetch(
          card,
          this.api.getOverview(query),
          this.overviewRes,
          period,
          reason
        )
      case 'operations':
        return this.fetch(
          card,
          this.api.getOperations(query),
          this.operationsRes,
          period,
          reason
        )
      case 'heatmap':
        return this.fetch(
          card,
          this.api.getHeatmap(query),
          this.heatmapRes,
          period,
          reason
        )
      case 'ranking':
        return this.fetch(
          card,
          this.api.getRestaurantsRanking(query),
          this.rankingRes,
          period,
          reason
        )
      case 'topItems':
        if (query.restaurantIds.length !== 1) return
        return this.fetch(
          card,
          this.api.getTopItems(query),
          this.topItemsRes,
          period,
          reason
        )
    }
  }

  private fetch<T>(
    card: CardKey,
    source$: Observable<T>,
    target: WritableSignal<DashResource<T>>,
    period: Period,
    reason: LoadReason
  ): void {
    this.cardSubs.get(card)?.unsubscribe()
    const generation = this.generation
    const before = target()
    const animate = reason !== 'refresh'
    const motion = animate ? this.motionCounter : before.motion
    // A background refresh leaves a loaded card exactly as it is (no dimming,
    // no skeleton); a new filter keeps the old numbers on screen, dimmed,
    // until the new ones arrive.
    if (!(reason === 'refresh' && before.status === 'ready')) {
      target.set({
        status: 'loading',
        data: before.data,
        errorCode: null,
        motion: before.motion
      })
    }
    const sub = source$.subscribe({
      next: (data) => {
        if (generation === this.generation) this.lastGood = period
        target.set({ status: 'ready', data, errorCode: null, motion })
        if (card === 'overview') {
          this.lastUpdated.set(new Date())
          this.refreshing.set(false)
        }
      },
      error: (err: unknown) => {
        // Whatever the path (handled, stale or shown), the spinner stops.
        if (card === 'overview') this.refreshing.set(false)
        if (this.recover(err, generation)) return
        if (reason === 'refresh' && before.status === 'ready') {
          // A failed background refresh keeps the numbers already shown.
          target.set(before)
        } else {
          target.set({
            status: 'error',
            data: null,
            errorCode: toApiError(err).code,
            motion
          })
        }
      }
    })
    this.cardSubs.set(card, sub)
  }

  private later(fn: () => void): void {
    queueMicrotask(() => {
      if (!this.destroyed) fn()
    })
  }

  /**
   * Range errors restore the last good period; the branch, not-found and
   * currency errors repair the selection and reload once. Returns true when
   * the error was handled (or is stale) and the card must not show it.
   */
  private recover(err: unknown, generation: number): boolean {
    const code = toApiError(err).code
    const stale = this.destroyed || generation !== this.generation
    if (RANGE_CODE.test(code)) return this.onRangeError(code, stale)
    if (BRANCH_CODES.has(code)) return this.onBranchError(stale)
    if (code === NOT_FOUND_CODE) return this.onNotFound(err, stale)
    if (code === MISMATCH_CODE) return this.onMismatch(stale)
    return false
  }

  private onRangeError(code: string, stale: boolean): boolean {
    if (stale || this.revertPending) return true
    const fallback = this.lastGood
    if (isSamePeriod(fallback, this._period())) return false
    this.revertPending = true
    this._serverErrorCode.set(code)
    queueMicrotask(() => {
      this.revertPending = false
      if (this.destroyed) return
      this.generation++
      this._period.set(fallback)
      this.loadAll('filter')
    })
    return true
  }

  private onBranchError(stale: boolean): boolean {
    if (stale) return true
    if (this._branchIds().length === 0) return false
    this._branchIds.set([])
    this.generation++
    this.later(() => this.loadAll('filter'))
    return true
  }

  /** The error does not name the id: re-read the list and drop what is gone. */
  private onNotFound(err: unknown, stale: boolean): boolean {
    if (stale || this.reacting) return true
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
            this.failAll(err)
            return
          }
          this.selectRestaurants(kept)
        },
        error: (e: unknown) => {
          this.reacting = false
          this.failAll(e)
        }
      })
    })
    return true
  }

  /** Drops the restaurants whose Options currency differs, then reloads. */
  private onMismatch(stale: boolean): boolean {
    if (stale) return true
    const ids = this._restaurantIds()
    const kept = this.keepOfCurrency(ids)
    if (kept.length === ids.length) return false
    this.generation++
    this.later(() => this.selectRestaurants(kept))
    return true
  }

  private failAll(err: unknown): void {
    const errorCode = toApiError(err).code
    const fail = <T>(target: WritableSignal<DashResource<T>>): void =>
      target.update((r) => ({ ...r, status: 'error', data: null, errorCode }))
    fail(this.overviewRes)
    fail(this.operationsRes)
    fail(this.heatmapRes)
    fail(this.rankingRes)
    if (this.singleSelected()) fail(this.topItemsRes)
    this.refreshing.set(false)
  }
}
