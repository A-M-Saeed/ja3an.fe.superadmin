import { HttpClient, HttpContext, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import {
  KEEP_HTTP_ERROR,
  SKIP_LOADER,
  SKIP_RETRY
} from '@core/http/http-context'
import { normalizeCurrency } from '@shared/models/currency'
import {
  DashboardQuery,
  HeatmapResult,
  OperationsResult,
  OverviewResult,
  RestaurantsRankingResult,
  RestaurantsRevenueApi,
  TopItemsResult
} from './restaurants-revenue-api.types'

/** `from`, `to`, `currency` and the repeated `restaurantIds` / `branchIds`. */
export function toDashboardParams(query: DashboardQuery): HttpParams {
  let params = new HttpParams()
    .set('from', query.from)
    .set('to', query.to)
    .set('currency', normalizeCurrency(query.currency))
  for (const id of query.restaurantIds) {
    params = params.append('restaurantIds', id)
  }
  for (const id of query.branchIds) params = params.append('branchIds', id)
  return params
}

/**
 * `GET SuperAdmin/Dashboard/*` (proposed). Every card has its own call: none
 * moves the global progress bar (`SKIP_LOADER`), none shows a global toast
 * (`KEEP_HTTP_ERROR`, the card shows its own error) and none is retried
 * automatically (`SKIP_RETRY`, the card's Retry replaces it). Failures reach
 * the caller as an `ApiError` decoded from the `Result` body.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantsRevenueHttpService implements RestaurantsRevenueApi {
  private readonly http = inject(HttpClient)

  getOverview(query: DashboardQuery): Observable<OverviewResult> {
    return this.get<OverviewResult>('Overview', query)
  }

  getOperations(query: DashboardQuery): Observable<OperationsResult> {
    return this.get<OperationsResult>('Operations', query)
  }

  getHeatmap(query: DashboardQuery): Observable<HeatmapResult> {
    return this.get<HeatmapResult>('Heatmap', query)
  }

  getTopItems(query: DashboardQuery): Observable<TopItemsResult> {
    return this.get<TopItemsResult>('TopItems', query)
  }

  getRestaurantsRanking(
    query: DashboardQuery
  ): Observable<RestaurantsRankingResult> {
    return this.get<RestaurantsRankingResult>('RestaurantsRanking', query)
  }

  private get<T>(action: string, query: DashboardQuery): Observable<T> {
    return this.http
      .get<Result<T>>(apiUrl(`SuperAdmin/Dashboard/${action}`), {
        params: toDashboardParams(query),
        context: new HttpContext()
          .set(KEEP_HTTP_ERROR, true)
          .set(SKIP_LOADER, true)
          .set(SKIP_RETRY, true)
      })
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }
}
