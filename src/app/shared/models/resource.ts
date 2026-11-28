import { WritableSignal, signal } from '@angular/core'
import { Observable, Subscription } from 'rxjs'
import { toApiError } from '@core/http/api-error'

export type ResourceStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Page and card load state (data-model.md). */
export interface Resource<T> {
  status: ResourceStatus
  data: T | null
  errorCode: string | null
}

export function createResource<T>(): WritableSignal<Resource<T>> {
  return signal<Resource<T>>({ status: 'idle', data: null, errorCode: null })
}

/** True while a reload runs over data already shown (render it dimmed). */
export function isReloading<T>(r: Resource<T>): boolean {
  return r.status === 'loading' && r.data !== null
}

const inFlight = new WeakMap<object, Subscription>()

/**
 * Loads `source$` into `resource`. A new load unsubscribes the previous
 * request (cancellation) and keeps the old data while loading; a failed
 * reload keeps the old data and flags `errorCode` (from `ApiError.code`).
 */
export function connectResource<T>(
  resource: WritableSignal<Resource<T>>,
  source$: Observable<T>
): Subscription {
  inFlight.get(resource)?.unsubscribe()
  resource.update((r) => ({ ...r, status: 'loading', errorCode: null }))
  const sub = source$.subscribe({
    next: (data) => resource.set({ status: 'ready', data, errorCode: null }),
    error: (err: unknown) =>
      resource.update((r) => ({
        ...r,
        status: 'error',
        errorCode: toApiError(err).code
      })),
    complete: () =>
      resource.update((r) =>
        r.status === 'loading' ? { ...r, status: 'ready' } : r
      )
  })
  inFlight.set(resource, sub)
  return sub
}
