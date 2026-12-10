import { HttpClient, HttpContext, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
import type { RevenueQuery } from '../revenue/revenue-api.types'
import {
  DataQualityApi,
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueDataQuality
} from './data-quality-api.types'

/**
 * `GET SuperAdmin/Revenue/DataQuality` and `/DataQuality/{code}/Items`
 * (the routes are unchanged by the move to its own page). Both calls keep
 * their error (no global toast): the page and the dialog show their own error
 * and Retry.
 */
@Injectable({ providedIn: 'root' })
export class DataQualityHttpService implements DataQualityApi {
  private readonly http = inject(HttpClient)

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
