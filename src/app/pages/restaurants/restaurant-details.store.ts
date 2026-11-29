import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import { Subscription } from 'rxjs'
import { connectResource, createResource } from '@shared/models/resource'
import { RESTAURANTS_API } from './restaurants-api'
import {
  Basics,
  Branch,
  Device,
  OrderingSettings,
  RestaurantDetails,
  Settings
} from './restaurant-details.types'

export const RESTAURANT_NOT_FOUND = 'Restaurant.NotFound'

export type DetailsSection =
  'basics' | 'orderingSettings' | 'settings' | 'branch' | 'device'

/**
 * Details of one restaurant. The six sections come from ONE call: they load,
 * fail and retry together. Bind it with `load(id)` from the route param.
 */
@Injectable()
export class RestaurantDetailsStore {
  private readonly api = inject(RESTAURANTS_API)
  private readonly destroyRef = inject(DestroyRef)

  private readonly _restaurantId = signal<string | null>(null)
  private readonly _expiresAt = signal<string | null>(null)
  private sub: Subscription | null = null
  private logoRefreshed = false

  readonly restaurantId = this._restaurantId.asReadonly()
  readonly details = createResource<RestaurantDetails>()
  /** Edit session expiry from the last `patchSection` (P6), else null. */
  readonly expiresAt = this._expiresAt.asReadonly()

  readonly notFound = computed(
    () =>
      this.details().status === 'error' &&
      this.details().errorCode === RESTAURANT_NOT_FOUND
  )
  /** One error for all six sections (not the not-found state). */
  readonly failed = computed(
    () => this.details().status === 'error' && !this.notFound()
  )
  readonly loading = computed(
    () => this.details().status === 'loading' && this.details().data === null
  )
  readonly data = computed(() => this.details().data)

  // Section selectors: each section renders its own empty state.
  readonly basics = computed(() => this.data()?.basics ?? null)
  readonly settings = computed(() => this.data()?.settings ?? null)
  readonly branches = computed(() => this.data()?.branches ?? [])
  readonly currentPlan = computed(() => this.data()?.currentPlan ?? null)
  readonly menuCounts = computed(() => this.data()?.menuCounts ?? null)
  readonly devices = computed(() => this.data()?.devices ?? [])
  readonly hasBranches = computed(() => this.branches().length > 0)
  readonly hasDevices = computed(() => this.devices().length > 0)
  readonly hasCurrentPlan = computed(() => this.currentPlan() !== null)

  constructor() {
    this.destroyRef.onDestroy(() => this.sub?.unsubscribe())
  }

  /** Binds the store to a restaurant and loads it; same id is a no-op. */
  load(id: string): void {
    if (id === this._restaurantId()) return
    this._restaurantId.set(id)
    this._expiresAt.set(null)
    this.logoRefreshed = false
    this.sub?.unsubscribe()
    this.details.set({ status: 'idle', data: null, errorCode: null })
    this.fetch(id)
  }

  /** Reloads all six sections (also the one Retry). */
  refresh(): void {
    const id = this._restaurantId()
    if (id) this.fetch(id)
  }

  /**
   * Reload after a logo load error (a presigned URL may have expired). At most
   * ONE reload per `load(id)`, so a permanently broken logo cannot loop.
   */
  refreshOnLogoError(): void {
    if (this.logoRefreshed) return
    this.logoRefreshed = true
    this.refresh()
  }

  /**
   * Applies the `{section, expiresAt}` response of an edit call without a
   * reload. `basics`, `orderingSettings` and `settings` merge fields; `branch`
   * and `device` replace the item with the same id (ignored when absent).
   */
  patchSection(
    section: DetailsSection,
    value: unknown,
    expiresAt?: string | null
  ): void {
    if (expiresAt !== undefined) this._expiresAt.set(expiresAt)
    this.details.update((r) => {
      const d = r.data
      if (!d) return r
      return { ...r, data: this.apply(d, section, value) }
    })
  }

  private apply(
    d: RestaurantDetails,
    section: DetailsSection,
    value: unknown
  ): RestaurantDetails {
    switch (section) {
      case 'basics':
        return { ...d, basics: { ...d.basics, ...(value as Partial<Basics>) } }
      case 'orderingSettings':
        return {
          ...d,
          basics: {
            ...d.basics,
            orderingSettings: {
              ...d.basics.orderingSettings,
              ...(value as Partial<OrderingSettings>)
            }
          }
        }
      case 'settings':
        return {
          ...d,
          settings: { ...d.settings, ...(value as Partial<Settings>) }
        }
      case 'branch': {
        const b = value as Branch
        return {
          ...d,
          branches: d.branches.map((x) => (x.id === b.id ? b : x))
        }
      }
      case 'device': {
        const v = value as Device
        return { ...d, devices: d.devices.map((x) => (x.id === v.id ? v : x)) }
      }
    }
  }

  private fetch(id: string): void {
    this.sub = connectResource(this.details, this.api.getDetails(id))
  }
}
