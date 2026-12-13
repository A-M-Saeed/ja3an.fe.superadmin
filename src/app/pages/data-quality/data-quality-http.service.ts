import { HttpClient, HttpContext, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import {
  KEEP_HTTP_ERROR,
  LONG_TIMEOUT,
  SKIP_RETRY
} from '@core/http/http-context'
import type { RevenueQuery } from '../revenue/revenue-api.types'
import {
  DataQualityApi,
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueDataQuality
} from './data-quality-api.types'
import {
  DATA_QUALITY_ROUTE,
  dataQualityItemsRoute
} from './data-quality-routes'

/**
 * `GET SuperAdmin/Revenue/DataQuality` and `/DataQuality/{code}/Items` (the
 * route strings live in `data-quality-routes.ts`). Both calls keep their error
 * (no global toast): the page and the rows panel show their own error and Retry.
 */
@Injectable({ providedIn: 'root' })
export class DataQualityHttpService implements DataQualityApi {
  private readonly http = inject(HttpClient)

  /** PROPOSED endpoint #31: data quality checks (own card, own error). */
  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality> {
    return this.http
      .get<Result<RevenueDataQuality>>(apiUrl(DATA_QUALITY_ROUTE), {
        params: this.params(query),
        context: this.context()
      })
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  /**
   * PROPOSED endpoint #40: the rows behind one check, paged. Its own error
   * (the panel shows it and Retry); never a global toast.
   */
  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage> {
    return this.http
      .get<Result<DataQualityItemsPage>>(apiUrl(dataQualityItemsRoute(code)), {
        params: this.params(query)
          .set('pageNumber', String(query.pageNumber))
          .set('pageSize', String(query.pageSize)),
        context: this.context()
      })
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  /**
   * Both calls recompute every check per call: 60 s timeout, never retried
   * automatically (the user's Refresh / Retry replaces it), own error.
   */
  private context(): HttpContext {
    return new HttpContext()
      .set(KEEP_HTTP_ERROR, true)
      .set(LONG_TIMEOUT, true)
      .set(SKIP_RETRY, true)
  }

  private params(query: RevenueQuery): HttpParams {
    return new HttpParams().set('from', query.from).set('to', query.to)
  }
}
