import { HttpClient, HttpContext, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR, SKIP_RETRY } from '@core/http/http-context'
import {
  CHANGES_PAGE_SIZE,
  ChangesPage,
  Grant,
  GrantsAllPage,
  GrantsAllQuery,
  GrantsApi,
  GrantsNew
} from './support-requests-api.types'

/**
 * `SuperAdmin/Grants/*`. Reads keep their error (each table shows its own
 * error and Retry, no global toast). The POST calls are never retried
 * automatically and carry no `Idempotency-Key` (plan PD-10): the `version` in
 * the body is the compare-and-set. `ApiError.holder` is kept by `toApiError`
 * for `Grant.AlreadyStarted`, `HolderChanged` and `NotHolder`.
 */
@Injectable({ providedIn: 'root' })
export class GrantsHttpService implements GrantsApi {
  private readonly http = inject(HttpClient)

  getNew(): Observable<GrantsNew> {
    return this.get<GrantsNew>('SuperAdmin/Grants/New', new HttpParams())
  }

  getAll(query: GrantsAllQuery): Observable<GrantsAllPage> {
    const params = new HttpParams()
      .set('tab', query.tab ?? 'all')
      .set('pageNumber', String(query.pageNumber ?? 1))
      .set('pageSize', String(query.pageSize ?? 20))
    return this.get<GrantsAllPage>('SuperAdmin/Grants/All', params)
  }

  getGrant(id: string): Observable<Grant> {
    return this.get<Grant>(this.path(id), new HttpParams())
  }

  start(id: string, version: number): Observable<Grant> {
    return this.post(this.path(id, 'Start'), { version })
  }

  takeOver(
    id: string,
    version: number,
    expectedHolderId: string
  ): Observable<Grant> {
    return this.post(this.path(id, 'TakeOver'), { version, expectedHolderId })
  }

  complete(id: string, version: number): Observable<Grant> {
    return this.post(this.path(id, 'Complete'), { version })
  }

  getChanges(
    id: string,
    pageNumber = 1,
    pageSize = CHANGES_PAGE_SIZE
  ): Observable<ChangesPage> {
    const params = new HttpParams()
      .set('pageNumber', String(pageNumber))
      .set('pageSize', String(pageSize))
    return this.get<ChangesPage>(this.path(id, 'Changes'), params)
  }

  private path(id: string, action?: string): string {
    const base = `SuperAdmin/Grants/${encodeURIComponent(id)}`
    return action ? `${base}/${action}` : base
  }

  private get<T>(path: string, params: HttpParams): Observable<T> {
    const context = new HttpContext().set(KEEP_HTTP_ERROR, true)
    return this.http.get<Result<T>>(apiUrl(path), { params, context }).pipe(
      map(unwrap),
      catchError((e: unknown) => throwError(() => toApiError(e)))
    )
  }

  private post(path: string, body: object): Observable<Grant> {
    const context = new HttpContext()
      .set(KEEP_HTTP_ERROR, true)
      .set(SKIP_RETRY, true)
    return this.http.post<Result<Grant>>(apiUrl(path), body, { context }).pipe(
      map(unwrap),
      catchError((e: unknown) => throwError(() => toApiError(e)))
    )
  }
}
