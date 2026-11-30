import { HttpClient, HttpContext, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
import {
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueApi,
  RevenueDataQuality,
  RevenueQuery,
  RevenueSeries,
  RevenueSummary
} from './revenue-api.types'

/**
 * `GET SuperAdmin/Revenue/Summary` and `/Series`. Only `from` and `to` are
 * sent; the series granularity is chosen by the server. Both calls keep their
 * error (no global toast): the card shows its own error and Retry.
 */
@Injectable({ providedIn: 'root' })
export class RevenueHttpService implements RevenueApi {
  private readonly http = inject(HttpClient)

  getSummary(query: RevenueQuery): Observable<RevenueSummary> {
    return this.http
      .get<Result<RevenueSummary>>(apiUrl('SuperAdmin/Revenue/Summary'), {
        params: this.params(query),
        context: new HttpContext().set(KEEP_HTTP_ERROR, true)
      })
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  getSeries(query: RevenueQuery): Observable<RevenueSeries> {
    return this.http
      .get<Result<RevenueSeries>>(apiUrl('SuperAdmin/Revenue/Series'), {
        params: this.params(query),
        context: new HttpContext().set(KEEP_HTTP_ERROR, true)
      })
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  /** PROPOSED endpoint #31: data quality checks (own card, own error). */
  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality> {
    return this.http
      .get<Result<RevenueDataQuality>>(
        apiUrl('SuperAdmin/Revenue/DataQuality'),
        {
          params: this.params(query),
          context: new HttpContext().set(KEEP_HTTP_ERROR, true)
        }
      )
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  /**
   * PROPOSED endpoint #40: the payments behind one check, paged. Its own error
   * (the dialog shows it and Retry); never a global toast.
   */
  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage> {
    return this.http
      .get<Result<DataQualityItemsPage>>(
        apiUrl(
          `SuperAdmin/Revenue/DataQuality/${encodeURIComponent(code)}/Items`
        ),
        {
          params: this.params(query)
            .set('pageNumber', String(query.pageNumber))
            .set('pageSize', String(query.pageSize)),
          context: new HttpContext().set(KEEP_HTTP_ERROR, true)
        }
      )
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  private params(query: RevenueQuery): HttpParams {
    return new HttpParams().set('from', query.from).set('to', query.to)
  }
}
