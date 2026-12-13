import { DestroyRef, Injectable, inject } from '@angular/core'
import { Subscription } from 'rxjs'
import { rangeForPreset } from '@shared/models/period'
import { connectResource, createResource } from '@shared/models/resource'
import { DATA_QUALITY_API } from './data-quality-api'
import { RevenueDataQuality } from './data-quality-api.types'

/**
 * Page-scoped state of the data quality page (provided in the route). The page
 * owns no period: every load sends the fixed range "last 30 days ending today"
 * (Africa/Cairo, re-read at each load) because the backend still requires
 * `from`/`to`. One request, its own error and Retry; a new load cancels the
 * one in flight.
 */
@Injectable()
export class DataQualityStore {
  private readonly api = inject(DATA_QUALITY_API)
  private readonly destroyRef = inject(DestroyRef)
  private sub: Subscription | null = null

  readonly dataQuality = createResource<RevenueDataQuality>()

  constructor() {
    this.destroyRef.onDestroy(() => this.sub?.unsubscribe())
    this.reload()
  }

  /** Reloads every check (Refresh and Retry). */
  reload(): void {
    const { from, to } = rangeForPreset('30d')
    this.sub = connectResource(
      this.dataQuality,
      this.api.getDataQuality({ from, to })
    )
  }
}
