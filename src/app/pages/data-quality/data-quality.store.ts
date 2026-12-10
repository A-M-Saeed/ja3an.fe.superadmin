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
import { DATA_QUALITY_API } from './data-quality-api'
import { RevenueDataQuality } from './data-quality-api.types'

const RANGE_CODE = /^SuperAdmin\.Range\./

/**
 * Page-scoped state of the data quality page (provided in the route). One
 * request, its own error and Retry. The three period checks need a from/to
 * range, so the page keeps its own period (Last 30 days by default). A new
 * load cancels the one in flight.
 */
@Injectable()
export class DataQualityStore {
  private readonly api = inject(DATA_QUALITY_API)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _period = signal<Period>(defaultPeriod())
  private readonly _serverErrorCode = signal<string | null>(null)
  /** The last period a load succeeded for: the fallback after a range error. */
  private lastGood: Period = this._period()
  /** Bumped by every `setPeriod`; a late error of an older one is ignored. */
  private generation = 0
  private revertPending = false
  private destroyed = false
  private sub: Subscription | null = null

  readonly period = this._period.asReadonly()
  /** A `SuperAdmin.Range.*` code (client or server) for the period filter. */
  readonly serverErrorCode = this._serverErrorCode.asReadonly()
  readonly dataQuality = createResource<RevenueDataQuality>()

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.sub?.unsubscribe()
    })
    this.load()
  }

  /**
   * Applies a period and reloads. An invalid custom range, or one the server
   * rejects, never replaces the applied period.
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
    this.load()
  }

  /** Reloads the data quality checks. */
  retry(): void {
    this.load()
  }

  /** Re-reads Cairo "today" for a preset period, at the start of a load. */
  private current(): Period {
    const resolved = resolvePeriod(this._period())
    if (!isSamePeriod(resolved, this._period())) this._period.set(resolved)
    return resolved
  }

  private load(): void {
    const period = this.current()
    this.sub = connectResource(
      this.dataQuality,
      this.guard(this.api.getDataQuality({ ...period.range }), period)
    )
  }

  /**
   * A success marks `period` as the last good one. A `SuperAdmin.Range.*` error
   * of the latest `setPeriod` restores the last good period (its data is still
   * held) and reloads it; any other error goes to the page.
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
          this.load()
        })
        return EMPTY
      })
    )
  }
}
