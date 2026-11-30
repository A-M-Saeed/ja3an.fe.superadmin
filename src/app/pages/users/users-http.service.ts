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
import {
  PlanSummary,
  SignUpSeries,
  UsersApi,
  UsersPage,
  UsersQuery,
  UsersSummary
} from './users-api.types'

/**
 * `GET SuperAdmin/Users/{Summary,PlanSummary,SignUps,Search}`. Every call keeps
 * its error (no global toast): each card and the table show their own error
 * and Retry. `PlanSummary` and a plan-filtered `Search` are slow (Kill Bill):
 * long timeout and never retried automatically.
 */
@Injectable({ providedIn: 'root' })
export class UsersHttpService implements UsersApi {
  private readonly http = inject(HttpClient)

  getSummary(from: string, to: string): Observable<UsersSummary> {
    return this.get<UsersSummary>(
      'SuperAdmin/Users/Summary',
      new HttpParams().set('from', from).set('to', to),
      this.context(false)
    )
  }

  getPlanSummary(): Observable<PlanSummary> {
    return this.get<PlanSummary>(
      'SuperAdmin/Users/PlanSummary',
      new HttpParams(),
      this.context(true)
    )
  }

  getSignUps(from: string, to: string): Observable<SignUpSeries> {
    return this.get<SignUpSeries>(
      'SuperAdmin/Users/SignUps',
      new HttpParams().set('from', from).set('to', to),
      this.context(false)
    )
  }

  search(query: UsersQuery): Observable<UsersPage> {
    return this.get<UsersPage>(
      'SuperAdmin/Users/Search',
      this.searchParams(query),
      this.context(!!query.plan)
    )
  }

  /** `sortBy` and `sortDir` are never sent: the server's default order applies. */
  private searchParams(query: UsersQuery): HttpParams {
    let params = new HttpParams()
    const q = query.q?.trim()
    if (q) params = params.set('q', q)
    if (query.userType) params = params.set('userType', query.userType)
    for (const role of query.roles ?? []) params = params.append('roles', role)
    if (query.restaurantId) {
      params = params.set('restaurantId', query.restaurantId)
    }
    if (query.ownerId) params = params.set('ownerId', query.ownerId)
    if (query.plan) params = params.set('plan', query.plan)
    if (query.signedUpFrom) {
      params = params.set('signedUpFrom', query.signedUpFrom)
    }
    if (query.signedUpTo) params = params.set('signedUpTo', query.signedUpTo)
    if (query.isBlocked !== undefined && query.isBlocked !== null) {
      params = params.set('isBlocked', String(query.isBlocked))
    }
    return params
      .set('pageNumber', String(query.pageNumber))
      .set('pageSize', String(query.pageSize))
  }

  private context(slow: boolean): HttpContext {
    const context = new HttpContext().set(KEEP_HTTP_ERROR, true)
    return slow
      ? context.set(LONG_TIMEOUT, true).set(SKIP_RETRY, true)
      : context
  }

  private get<T>(
    path: string,
    params: HttpParams,
    context: HttpContext
  ): Observable<T> {
    return this.http.get<Result<T>>(apiUrl(path), { params, context }).pipe(
      map(unwrap),
      catchError((e: unknown) => throwError(() => toApiError(e)))
    )
  }
}
