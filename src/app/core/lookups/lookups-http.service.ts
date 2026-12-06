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
import { Lookups, LookupsApi } from './lookups-api.types'

interface LookupsCache {
  etag: string
  body: Lookups
}

/**
 * `GET SuperAdmin/Lookups` (strong ETag: the last body is kept next to its
 * ETag, a repeat call sends `If-None-Match` and a 304 resolves to the cached
 * lists, never to an error).
 */
@Injectable({ providedIn: 'root' })
export class LookupsHttpService implements LookupsApi {
  private readonly http = inject(HttpClient)
  private cache: LookupsCache | null = null

  getLookups(): Observable<Lookups> {
    const cached = this.cache
    const headers = cached
      ? new HttpHeaders({ 'If-None-Match': cached.etag })
      : new HttpHeaders()
    return this.http
      .get<Result<Lookups>>(apiUrl('SuperAdmin/Lookups'), {
        headers,
        observe: 'response',
        context: new HttpContext().set(KEEP_HTTP_ERROR, true)
      })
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

  private fromResponse(
    res: HttpResponse<Result<Lookups>>,
    cached: LookupsCache | null
  ): Lookups {
    if (res.status === 304 && cached) return cached.body
    const body = unwrap(res.body as Result<Lookups>)
    const etag = res.headers.get('ETag')
    this.cache = etag ? { etag, body } : null
    return body
  }
}
