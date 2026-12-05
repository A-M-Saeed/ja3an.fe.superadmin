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
import { RestaurantDetails } from './restaurant-details.types'
import { Financials } from './restaurant-financials.types'
import {
  RestaurantsApi,
  RestaurantsPage,
  RestaurantsQuery
} from './restaurants-api.types'

/**
 * `GET SuperAdmin/Restaurants/{List,{id}/Details,{id}/Financials}`. Every call
 * keeps its error (no global toast): the list and each detail section show
 * their own error and Retry. `List` and `Details` depend on Kill Bill figures
 * that can take over 15 s and a failure is a 500 for the whole request: long
 * timeout and never retried automatically (the page's Retry replaces it).
 */
@Injectable({ providedIn: 'root' })
export class RestaurantsHttpService implements RestaurantsApi {
  private readonly http = inject(HttpClient)

  getList(query: RestaurantsQuery): Observable<RestaurantsPage> {
    let params = new HttpParams()
    const q = query.q?.trim()
    if (q) params = params.set('q', q)
    params = params
      .set('pageNumber', String(query.pageNumber))
      .set('pageSize', String(query.pageSize))
    if (query.sortBy) {
      params = params
        .set('sortBy', query.sortBy)
        .set('sortDir', query.sortDir ?? 'asc')
    }
    return this.get<RestaurantsPage>(
      'SuperAdmin/Restaurants/List',
      params,
      true
    )
  }

  getDetails(id: string): Observable<RestaurantDetails> {
    return this.get<RestaurantDetails>(
      `SuperAdmin/Restaurants/${encodeURIComponent(id)}/Details`,
      new HttpParams(),
      true
    )
  }

  getFinancials(id: string, from: string, to: string): Observable<Financials> {
    return this.get<Financials>(
      `SuperAdmin/Restaurants/${encodeURIComponent(id)}/Financials`,
      new HttpParams().set('from', from).set('to', to)
    )
  }

  private get<T>(
    path: string,
    params: HttpParams,
    slow = false
  ): Observable<T> {
    const base = new HttpContext().set(KEEP_HTTP_ERROR, true)
    const context = slow
      ? base.set(LONG_TIMEOUT, true).set(SKIP_RETRY, true)
      : base
    return this.http.get<Result<T>>(apiUrl(path), { params, context }).pipe(
      map(unwrap),
      catchError((e: unknown) => throwError(() => toApiError(e)))
    )
  }
}
