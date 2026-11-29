import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { Lookups, LookupsApi } from '../lookups-api.types'
import { buildLookupsBody } from './lookups-mock.data'

/** Small stable string hash standing in for a strong ETag. */
function etagOf(body: unknown): string {
  const text = JSON.stringify(body)
  let h = 5381
  for (let i = 0; i < text.length; i++) {
    h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0
  }
  return `"${h.toString(16)}"`
}

/**
 * Mock `SuperAdmin/Lookups` over the real seed values. Behaves like a client
 * that sends `If-None-Match`: it keeps the last body and its ETag and returns
 * that same object again while the ETag still matches (no 304 marker type).
 */
@Injectable({ providedIn: 'root' })
export class LookupsMockService implements LookupsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private cached: { etag: string; body: Lookups } | null = null

  getLookups(): Observable<Lookups> {
    return respond(() => {
      mockGuard('dashboard', 'Lookups.getLookups')
      const body = buildLookupsBody()
      const etag = etagOf(body)
      if (this.cached?.etag === etag) return this.cached.body
      this.cached = { etag, body }
      return body
    }, this.latency)
  }
}
