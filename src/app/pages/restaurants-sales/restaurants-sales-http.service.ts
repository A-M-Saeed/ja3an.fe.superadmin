import { HttpClient, HttpContext } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR, SKIP_RETRY } from '@core/http/http-context'
import { normalizeCurrency } from '@shared/models/currency'
import {
  RestaurantsSalesApi,
  SalesRequest,
  SalesResult
} from './restaurants-sales-api.types'

/**
 * `POST SuperAdmin/Dashboard/RestaurantsSales`: a read-only POST (nothing is
 * changed). The currency is sent upper-case. It is never retried
 * automatically (the user's Retry replaces it) and keeps its error (no global
 * toast): `CurrencyMismatch` and the other `SuperAdmin.Dashboard.*` codes
 * reach the caller as an `ApiError`.
 */
@Injectable({ providedIn: 'root' })
export class SalesDashboardHttpService implements RestaurantsSalesApi {
  private readonly http = inject(HttpClient)

  getSales(request: SalesRequest): Observable<SalesResult> {
    const body: SalesRequest = {
      ...request,
      currency: normalizeCurrency(request.currency)
    }
    return this.http
      .post<Result<SalesResult>>(
        apiUrl('SuperAdmin/Dashboard/RestaurantsSales'),
        body,
        {
          context: new HttpContext()
            .set(KEEP_HTTP_ERROR, true)
            .set(SKIP_RETRY, true)
        }
      )
      .pipe(
        map(unwrap),
        catchError((e: unknown) => throwError(() => toApiError(e)))
      )
  }
}
