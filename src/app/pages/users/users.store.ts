import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import {
  EMPTY,
  NEVER,
  Observable,
  Subscription,
  catchError,
  tap,
  throwError
} from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from '@core/http/api-paging'
import { RESTAURANT_OPTIONS_API } from '@core/restaurant-options/restaurant-options-api'
import { RestaurantOption } from '@core/restaurant-options/restaurant-options-api.types'
import {
  Period,
  RANGE_ERROR_CODES,
  defaultPeriod,
  isSamePeriod,
  resolvePeriod,
  validateCustomRange
} from '@shared/models/period'
import {
  connectResource,
  createResource,
  isReloading
} from '@shared/models/resource'
import { USERS_API } from './users-api'
import {
  PlanSummary,
  SignUpSeries,
  UserPlan,
  UserType,
  UsersPage,
  UsersQuery,
  UsersSummary
} from './users-api.types'

const RANGE_CODE = /^SuperAdmin\.Range\./
const INVALID_USER_TYPE = 'SuperAdmin.Users.InvalidUserType'
const NOT_FOUND = 'Restaurant.NotFound'

/** `maxlength` of the search box and the server limit of `q`. */
export const MAX_SEARCH_LENGTH = 100
export const SEARCH_DEBOUNCE_MS = 400

interface DateFilter {
  from: string | null
  to: string | null
}

const NO_DATES: DateFilter = { from: null, to: null }

/**
 * Page-scoped state of the users page (provided in the route).
 *
 * Four independent loads: the figures (`summary`), the sign-ups chart
 * (`signUps`), the paid/free card (`planSummary`: no period, started at
 * creation, never reloaded by a period change, own Retry) and the table
 * (`table`). A slow or failing one never delays or blocks another (SC-017).
 * The restaurant filter list (`options`) is a fifth, with its own Retry.
 * There is no sort state: the server fixed order applies.
 */
@Injectable()
export class UsersStore {
  private readonly api = inject(USERS_API)
  private readonly optionsApi = inject(RESTAURANT_OPTIONS_API)
  private readonly destroyRef = inject(DestroyRef)

  // ---- cards ----
  private readonly _period = signal<Period>(defaultPeriod())
  private readonly _serverErrorCode = signal<string | null>(null)
  private lastGoodPeriod: Period = this._period()
  private periodGeneration = 0
  private revertPending = false

  // ---- table ----
  private readonly _searchText = signal('')
  private readonly _q = signal('')
  private readonly _userType = signal<UserType | null>(null)
  private readonly _roles = signal<string[]>([])
  private readonly _restaurantId = signal<string | null>(null)
  private readonly _plan = signal<UserPlan | null>(null)
  private readonly _dates = signal<DateFilter>(NO_DATES)
  private readonly _isBlocked = signal<boolean | null>(null)
  private readonly _pageNumber = signal(1)
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE)
  private readonly _dateErrorCode = signal<string | null>(null)
  private lastGoodDates: DateFilter = NO_DATES
  private tableGeneration = 0
  private debounceTimer: ReturnType<typeof setTimeout> | null = null

  private destroyed = false
  private summarySub: Subscription | null = null
  private signUpsSub: Subscription | null = null
  private planSub: Subscription | null = null
  private tableSub: Subscription | null = null
  private optionsSub: Subscription | null = null

  /** Applied period (default Last 30 days). */
  readonly period = this._period.asReadonly()
  /** A `SuperAdmin.Range.*` code (client or server) for the period filter. */
  readonly serverErrorCode = this._serverErrorCode.asReadonly()
  readonly summary = createResource<UsersSummary>()
  readonly signUps = createResource<SignUpSeries>()
  /** Paid/free card: no period, own loading, error and Retry. */
  readonly planSummary = createResource<PlanSummary>()
  /** Every restaurant (active and inactive) for the restaurant filter. */
  readonly options = createResource<RestaurantOption[]>()
  readonly table = createResource<UsersPage>()

  /** Raw text of the search box (at most 100 characters, not yet applied). */
  readonly searchText = this._searchText.asReadonly()
  readonly userType = this._userType.asReadonly()
  readonly roles = this._roles.asReadonly()
  readonly restaurantId = this._restaurantId.asReadonly()
  readonly plan = this._plan.asReadonly()
  readonly signedUpFrom = computed(() => this._dates().from)
  readonly signedUpTo = computed(() => this._dates().to)
  readonly isBlocked = this._isBlocked.asReadonly()
  readonly pageNumber = this._pageNumber.asReadonly()
  readonly pageSize = this._pageSize.asReadonly()
  /**
   * `SuperAdmin.Range.*` code when the server rejected the sign-up dates
   * (inline message; the previous applied dates are kept).
   */
  readonly dateErrorCode = this._dateErrorCode.asReadonly()

  /** The applied query as sent to the API. Never holds a sort field. */
  readonly query = computed<UsersQuery>(() => {
    const dates = this._dates()
    const query: UsersQuery = {
      pageNumber: this._pageNumber(),
      pageSize: this._pageSize()
    }
    if (this._q()) query.q = this._q()
    const userType = this._userType()
    if (userType) query.userType = userType
    if (this._roles().length > 0) query.roles = [...this._roles()]
    const restaurantId = this._restaurantId()
    if (restaurantId) query.restaurantId = restaurantId
    const plan = this._plan()
    if (plan) query.plan = plan
    if (dates.from && dates.to) {
      query.signedUpFrom = dates.from
      query.signedUpTo = dates.to
    }
    const blocked = this._isBlocked()
    if (blocked !== null) query.isBlocked = blocked
    return query
  })
  /** True when any filter (not paging) is applied or typed. */
  readonly hasFilters = computed(() => {
    const q = this.query()
    return (
      this._searchText().trim() !== '' ||
      q.q !== undefined ||
      q.userType !== undefined ||
      q.roles !== undefined ||
      q.restaurantId !== undefined ||
      q.plan !== undefined ||
      q.signedUpFrom !== undefined ||
      q.isBlocked !== undefined
    )
  })
  readonly rows = computed(() => this.table().data?.items ?? [])
  readonly totalCount = computed(() => this.table().data?.totalCount ?? 0)
  /** A reload runs over rows already shown: render them dimmed (never after a failure). */
  readonly tableReloading = computed(() => isReloading(this.table()))

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.clearDebounce()
      this.summarySub?.unsubscribe()
      this.signUpsSub?.unsubscribe()
      this.planSub?.unsubscribe()
      this.tableSub?.unsubscribe()
      this.optionsSub?.unsubscribe()
    })
    // The paid/free card starts in parallel and is never tied to the others.
    this.loadPlanSummary()
    this.loadOptions()
    this.loadCards()
    this.loadTable()
  }

  // ---- period and cards ----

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
    this.periodGeneration++
    this._period.set(next)
    this.loadCards()
  }

  retrySummary(): void {
    this.loadSummary(this.current())
  }

  retrySignUps(): void {
    this.loadSignUps(this.current())
  }

  /** Reloads only the paid/free card. */
  retryPlanSummary(): void {
    this.loadPlanSummary()
  }

  retryOptions(): void {
    this.loadOptions()
  }

  // ---- table ----

  /**
   * Typed text. Applied after 400 ms of quiet, trimmed; unchanged text does
   * nothing, a changed one resets to page 1 and reloads.
   */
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
      this.changed()
    }, SEARCH_DEBOUNCE_MS)
  }

  setUserType(value: UserType | null): void {
    this._userType.set(value || null)
    this.changed()
  }

  setRoles(roles: readonly string[]): void {
    this._roles.set([...new Set(roles)])
    this.changed()
  }

  setRestaurantId(id: string | null): void {
    this._restaurantId.set(id || null)
    this.changed()
  }

  setPlan(plan: UserPlan | null): void {
    this._plan.set(plan || null)
    this.changed()
  }

  setIsBlocked(value: boolean | null): void {
    this._isBlocked.set(value)
    this.changed()
  }

  /**
   * The range applies only when both ends are chosen (or both cleared); a
   * half-picked range changes nothing yet.
   */
  setSignedUpRange(from: string | null, to: string | null): void {
    if ((from === null) !== (to === null)) return
    this._dateErrorCode.set(null)
    this._dates.set({ from, to })
    this.changed()
  }

  setPage(pageNumber: number): void {
    const next = Math.max(1, Math.floor(pageNumber) || 1)
    if (next === this._pageNumber()) return
    this._pageNumber.set(next)
    this.loadTable()
  }

  /** Only 10, 20 or 50; a change goes back to page 1. */
  setPageSize(size: number): void {
    if (!PAGE_SIZES.includes(size as 10) || size === this._pageSize()) return
    this._pageSize.set(size)
    this._pageNumber.set(1)
    this.loadTable()
  }

  /** Resets every filter and the search box, back to page 1. */
  clearAll(): void {
    this.clearDebounce()
    this._searchText.set('')
    this._q.set('')
    this._userType.set(null)
    this._roles.set([])
    this._restaurantId.set(null)
    this._plan.set(null)
    this._dates.set(NO_DATES)
    this._dateErrorCode.set(null)
    this._isBlocked.set(null)
    this.changed()
  }

  retryTable(): void {
    this.loadTable()
  }

  // ---- internals ----

  private clearDebounce(): void {
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer)
    this.debounceTimer = null
  }

  /** A filter changed: back to page 1 and reload (cancels the one in flight). */
  private changed(): void {
    this._pageNumber.set(1)
    this.loadTable()
  }

  private current(): Period {
    const resolved = resolvePeriod(this._period())
    if (!isSamePeriod(resolved, this._period())) this._period.set(resolved)
    return resolved
  }

  private loadCards(): void {
    const period = this.current()
    this.loadSummary(period)
    this.loadSignUps(period)
  }

  private loadSummary(period: Period): void {
    const { from, to } = period.range
    this.summarySub = connectResource(
      this.summary,
      this.guardPeriod(this.api.getSummary(from, to), period)
    )
  }

  private loadSignUps(period: Period): void {
    const { from, to } = period.range
    this.signUpsSub = connectResource(
      this.signUps,
      this.guardPeriod(this.api.getSignUps(from, to), period)
    )
  }

  private loadPlanSummary(): void {
    this.planSub = connectResource(this.planSummary, this.api.getPlanSummary())
  }

  private loadOptions(): void {
    this.optionsSub = connectResource(
      this.options,
      this.optionsApi.getOptions()
    )
  }

  /**
   * A success marks `period` as the last good one. A `SuperAdmin.Range.*`
   * error of the latest `setPeriod` restores it and reloads; other errors go
   * to the card.
   */
  private guardPeriod<T>(
    source$: Observable<T>,
    period: Period
  ): Observable<T> {
    const generation = this.periodGeneration
    return source$.pipe(
      tap(() => {
        if (generation === this.periodGeneration) this.lastGoodPeriod = period
      }),
      catchError((err: unknown) => {
        const code = toApiError(err).code
        if (!RANGE_CODE.test(code)) return throwError(() => err)
        if (this.destroyed || generation !== this.periodGeneration) {
          return EMPTY
        }
        if (this.revertPending) return EMPTY
        const fallback = this.lastGoodPeriod
        if (isSamePeriod(fallback, this._period())) {
          return throwError(() => err)
        }
        this.revertPending = true
        this._serverErrorCode.set(code)
        queueMicrotask(() => {
          this.revertPending = false
          if (this.destroyed) return
          this._period.set(fallback)
          this.loadCards()
        })
        return EMPTY
      })
    )
  }

  private loadTable(): void {
    this.tableGeneration++
    const query = this.query()
    this.tableSub = connectResource(
      this.table,
      this.guardTable(this.api.search(query), query, this.tableGeneration)
    )
  }

  /** Reloads after the repair is applied (never synchronously). */
  private reloadLater(): void {
    this.tableGeneration++
    queueMicrotask(() => {
      if (!this.destroyed) this.loadTable()
    })
  }

  /**
   * A success marks the applied dates as the last good ones. Repairable
   * errors fix the filter and reload (the failed call is swallowed); any other
   * error goes to the table. A late error of an older call is dropped.
   */
  private guardTable(
    source$: Observable<UsersPage>,
    query: UsersQuery,
    generation: number
  ): Observable<UsersPage> {
    return source$.pipe(
      tap(() => {
        if (generation === this.tableGeneration) {
          this.lastGoodDates = {
            from: query.signedUpFrom ?? null,
            to: query.signedUpTo ?? null
          }
        }
      }),
      catchError((err: unknown) => {
        const stale = this.destroyed || generation !== this.tableGeneration
        const code = toApiError(err).code
        if (stale) return NEVER
        if (code === INVALID_USER_TYPE && this._userType() !== null) {
          this._userType.set(null)
          this.reloadLater()
          return NEVER
        }
        if (code === NOT_FOUND && this._restaurantId() !== null) {
          this._restaurantId.set(null)
          this.reloadLater()
          this.loadOptions()
          return NEVER
        }
        if (RANGE_CODE.test(code)) {
          const dates = this._dates()
          const fallback = this.lastGoodDates
          if (dates.from !== fallback.from || dates.to !== fallback.to) {
            this._dates.set(fallback)
            this._dateErrorCode.set(code)
            this.reloadLater()
            return NEVER
          }
        }
        // The rows on screen belong to an older query: drop them so the
        // table shows the error with Retry, not rows that do not match.
        this.table.update((r) => ({ ...r, data: null }))
        return throwError(() => err)
      })
    )
  }
}
