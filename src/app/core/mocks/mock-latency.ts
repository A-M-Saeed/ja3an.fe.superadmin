import { InjectionToken } from '@angular/core'
import { Observable, defer, map, timer } from 'rxjs'
import { toApiError } from '../http/api-error'

/** Returns the delay in ms for one mock call (random 250..700 by default). */
export const SA_MOCK_LATENCY = new InjectionToken<() => number>(
  'SA_MOCK_LATENCY',
  {
    providedIn: 'root',
    factory: () => () => 250 + Math.floor(Math.random() * 451)
  }
)

/**
 * Runs `work` after `latency` ms (a number, or a function such as the value of
 * `SA_MOCK_LATENCY`). Anything `work` throws is turned into the `ApiError` the
 * HTTP services reject with (`toApiError`).
 */
export function respond<T>(
  work: () => T,
  latency: number | (() => number) = 0
): Observable<T> {
  return defer(() =>
    timer(typeof latency === 'function' ? latency() : latency).pipe(
      map(() => {
        try {
          return work()
        } catch (e) {
          throw toApiError(e)
        }
      })
    )
  )
}
