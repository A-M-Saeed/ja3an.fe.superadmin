import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import {
  EMPTY,
  Observable,
  Subscription,
  catchError,
  tap,
  throwError
} from 'rxjs'
import { toApiError } from '@core/http/api-error'
import {
  Period,
  RANGE_ERROR_CODES,
  defaultPeriod,
  isSamePeriod,
  resolvePeriod,
  validateCustomRange
} from '@shared/models/period'
import { connectResource, createResource } from '@shared/models/resource'
import { RESTAURANTS_API } from './restaurants-api'
import { Financials } from './restaurant-financials.types'
import { RESTAURANT_NOT_FOUND } from './restaurant-details.store'

const RANGE_CODE = /^SuperAdmin\.Range\./

/**
 * Shifts and expenses of one restaurant: independent of the details store
 * (own period, error and Retry). Bind it with `load(id)`.
 */
@Injectable()
export class RestaurantFinancialsStore {
  private readonly api = inject(RESTAURANTS_API)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _restaurantId = signal<string | null>(null)
  private readonly _period = signal<Period>(defaultPeriod())
  private readonly _serverErrorCode = signal<string | null>(null)
  private lastGood: Period = this._period()
  private generation = 0
  private revertPending = false
  private destroyed = false
  private sub: Subscription | null = null

  readonly restaurantId = this._restaurantId.asReadonly()
  readonly period = this._period.asReadonly()
  /** A `SuperAdmin.Range.*` code (client or server) for the period filter. */
  readonly serverErrorCode = this._serverErrorCode.asReadonly()
  readonly financials = createResource<Financials>()

  readonly notFound = computed(
    () =>
      this.financials().status === 'error' &&
      this.financials().errorCode === RESTAURANT_NOT_FOUND
  )
  readonly failed = computed(
    () => this.financials().status === 'error' && !this.notFound()
  )
  readonly data = computed(() => this.financials().data)
  readonly shifts = computed(() => this.data()?.shifts ?? [])
  readonly expenses = computed(() => this.data()?.expenses ?? [])
  readonly currency = computed(() => this.data()?.currency ?? null)
  readonly isTruncated = computed(() => this.data()?.isTruncated ?? false)
  /** Straight from the response (whole range); never summed from the rows. */
  readonly totals = computed(() => this.data()?.totals ?? null)
  readonly shiftCount = computed(() => this.totals()?.shiftCount ?? 0)
  readonly totalSales = computed(() => this.totals()?.totalSales ?? 0)
  readonly expensesTotal = computed(() => this.totals()?.expensesTotal ?? 0)

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.sub?.unsubscribe()
    })
  }

  /** Binds the store to a restaurant and loads it; same id is a no-op. */
  load(id: string): void {
    if (id === this._restaurantId()) return
    this._restaurantId.set(id)
    this.sub?.unsubscribe()
    this.generation++
    this._serverErrorCode.set(null)
    this.financials.set({ status: 'idle', data: null, errorCode: null })
    this.fetch()
  }

  /** Applies a period and reloads only this section. */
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
    this.fetch()
  }

  retry(): void {
    this.fetch()
  }

  private current(): Period {
    const resolved = resolvePeriod(this._period())
    if (!isSamePeriod(resolved, this._period())) this._period.set(resolved)
    return resolved
  }

  private fetch(): void {
    const id = this._restaurantId()
    if (!id) return
    const period = this.current()
    const { from, to } = period.range
    this.sub = connectResource(
      this.financials,
      this.guard(this.api.getFinancials(id, from, to), period)
    )
  }

  /**
   * A success marks `period` as the last good one. A `SuperAdmin.Range.*`
   * error of the latest period restores it and reloads; others go to the card.
   */
  private guard(
    source$: Observable<Financials>,
    period: Period
  ): Observable<Financials> {
    const generation = this.generation
    return source$.pipe(
      tap(() => {
        if (generation === this.generation) this.lastGood = period
      }),
      catchError((err: unknown) => {
        const code = toApiError(err).code
        if (!RANGE_CODE.test(code)) {
          // Drop the previous period's data: only the error + Retry shows.
          this.financials.update((r) => ({ ...r, data: null }))
          return throwError(() => err)
        }
        if (this.destroyed || generation !== this.generation) return EMPTY
        if (this.revertPending) return EMPTY
        const fallback = this.lastGood
        if (isSamePeriod(fallback, this._period())) {
          return throwError(() => err)
        }
        this.revertPending = true
        this._serverErrorCode.set(code)
        queueMicrotask(() => {
          this.revertPending = false
          if (this.destroyed) return
          this._period.set(fallback)
          this.fetch()
        })
        return EMPTY
      })
    )
  }
}
