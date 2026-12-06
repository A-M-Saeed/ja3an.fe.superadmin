import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  HttpHeaders,
  HttpResponse
} from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, of, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR } from '@core/http/http-context'
import {
  BranchOption,
  RestaurantOption,
  RestaurantOptionsApi
} from './restaurant-options-api.types'

interface OptionsCache {
  etag: string
  body: RestaurantOption[]
}

/**
 * `GET SuperAdmin/Restaurants/Options` (strong ETag: the last body is kept
 * next to its ETag, a repeat call sends `If-None-Match` and a 304 resolves to
 * the cached list, never to an error) and
 * `GET SuperAdmin/Restaurants/{id}/Branches`. There is no search call.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantOptionsHttpService implements RestaurantOptionsApi {
  private readonly http = inject(HttpClient)
  private cache: OptionsCache | null = null

  getOptions(): Observable<RestaurantOption[]> {
    const cached = this.cache
    const headers = cached
      ? new HttpHeaders({ 'If-None-Match': cached.etag })
      : new HttpHeaders()
    return this.http
      .get<Result<RestaurantOption[]>>(
        apiUrl('SuperAdmin/Restaurants/Options'),
        {
          headers,
          observe: 'response',
          context: new HttpContext().set(KEEP_HTTP_ERROR, true)
        }
      )
      .pipe(
        map((res) => this.fromResponse(res, cached)),
        catchError((e: unknown) => {
          if (cached && e instanceof HttpErrorResponse && e.status === 304) {
            return of(cached.body)
          }
          return throwError(() => toApiError(e))
        })
      )
  }

  getBranches(restaurantId: string): Observable<BranchOption[]> {
    return this.http
      .get<Result<BranchOption[]>>(
        apiUrl(
          `SuperAdmin/Restaurants/${encodeURIComponent(restaurantId)}/Branches`
        ),
        { context: new HttpContext().set(KEEP_HTTP_ERROR, true) }
      )
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }

  private fromResponse(
    res: HttpResponse<Result<RestaurantOption[]>>,
    cached: OptionsCache | null
  ): RestaurantOption[] {
    if (res.status === 304 && cached) return cached.body
    const body = unwrap(res.body as Result<RestaurantOption[]>)
    const etag = res.headers.get('ETag')
    this.cache = etag ? { etag, body } : null
    return body
  }
}
