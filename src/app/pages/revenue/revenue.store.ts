import { DestroyRef, Injectable, inject, signal } from '@angular/core'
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
import { REVENUE_API } from './revenue-api'
import {
  RevenueDataQuality,
  RevenueSeries,
  RevenueSummary
} from './revenue-api.types'

const RANGE_CODE = /^SuperAdmin\.Range\./

/**
 * Page-scoped state of the revenue page (provided in the route). The summary
 * and the series are two independent requests (plus the data quality card): a summary failure fails only
 * the figures; a series failure fails BOTH charts, which share one call and
 * one Retry. A new load cancels the one in flight.
 */
@Injectable()
export class RevenueStore {
  private readonly api = inject(REVENUE_API)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _period = signal<Period>(defaultPeriod())
  private readonly _serverErrorCode = signal<string | null>(null)
  /**
   * The last period a load succeeded for: what the page falls back to when the
   * server rejects a new range. Only a successful load moves it, so A -> B -> C
   * in quick succession still falls back to A, never to the unvalidated B.
   */
  private lastGood: Period = this._period()
  /** Bumped by every `setPeriod`; a late error of an older one is ignored. */
  private generation = 0
  private revertPending = false
  private destroyed = false
  private summarySub: Subscription | null = null
  private seriesSub: Subscription | null = null
  private dataQualitySub: Subscription | null = null

  readonly period = this._period.asReadonly()
  /** A `SuperAdmin.Range.*` code (client or server) for the period filter. */
  readonly serverErrorCode = this._serverErrorCode.asReadonly()
  readonly summary = createResource<RevenueSummary>()
  readonly series = createResource<RevenueSeries>()
  /**
   * Own request, own error and Retry: its failure never touches the figures,
   * the failed-attempts breakdown or the charts.
   */
  readonly dataQuality = createResource<RevenueDataQuality>()

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.summarySub?.unsubscribe()
      this.seriesSub?.unsubscribe()
      this.dataQualitySub?.unsubscribe()
    })
    this.loadAll()
  }

  /**
   * Applies a period and reloads both requests. An invalid custom range, or
   * one the server rejects, never replaces the applied period.
   */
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
    this.loadAll()
  }

  /** Reloads the summary only (the figures). */
  retrySummary(): void {
    this.loadSummary(this.current())
  }

  /** Reloads the series only: one call that feeds both charts. */
  retrySeries(): void {
    this.loadSeries(this.current())
  }

  /** Reloads the data quality card only. */
  retryDataQuality(): void {
    this.loadDataQuality(this.current())
  }

  /** Re-reads Cairo "today" for a preset period, at the start of a load. */
  private current(): Period {
    const resolved = resolvePeriod(this._period())
    if (!isSamePeriod(resolved, this._period())) this._period.set(resolved)
    return resolved
  }

  private loadAll(): void {
    const period = this.current()
    this.loadSummary(period)
    this.loadSeries(period)
    this.loadDataQuality(period)
  }

  /**
   * Not guarded: a `SuperAdmin.Range.*` failure is handled by the summary and
   * series, whose revert reloads this card too.
   */
  private loadDataQuality(period: Period): void {
    this.dataQualitySub = connectResource(
      this.dataQuality,
      this.api.getDataQuality({ ...period.range })
    )
  }

  private loadSummary(period: Period): void {
    this.summarySub = connectResource(
      this.summary,
      this.guard(this.api.getSummary({ ...period.range }), period)
    )
  }

  private loadSeries(period: Period): void {
    this.seriesSub = connectResource(
      this.series,
      this.guard(this.api.getSeries({ ...period.range }), period)
    )
  }

  /**
   * A success marks `period` as the last good one. A `SuperAdmin.Range.*` error
   * of the latest `setPeriod` restores the last good period (its data is still
   * held) and reloads it; any other error goes to the card.
   */
  private guard<T>(source$: Observable<T>, period: Period): Observable<T> {
    const generation = this.generation
    return source$.pipe(
      tap(() => {
        if (generation === this.generation) this.lastGood = period
      }),
      catchError((err: unknown) => {
        const code = toApiError(err).code
        if (!RANGE_CODE.test(code)) return throwError(() => err)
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
          this.loadAll()
        })
        return EMPTY
      })
    )
  }
}
