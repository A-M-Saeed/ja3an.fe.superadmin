import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { fail, serverError } from '@core/mocks/mock-responses'
import {
  RESTAURANTS_SEED,
  SeedRestaurant,
  findSeedRestaurant,
  seedCurrency
} from '@core/mocks/seed/restaurants-seed'
import {
  BranchOption,
  RestaurantOption,
  RestaurantOptionsApi
} from '../restaurant-options-api.types'

const nameKey = (r: SeedRestaurant): string =>
  (r.nameEn || r.nameAr || '').toLowerCase()

function byNameThenId(a: SeedRestaurant, b: SeedRestaurant): number {
  const ka = nameKey(a)
  const kb = nameKey(b)
  if (ka !== kb) return ka < kb ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

const toOption = (r: SeedRestaurant): RestaurantOption => ({
  id: r.id,
  nameAr: r.nameAr,
  nameEn: r.nameEn,
  isActive: r.isActive,
  // No Currency setting: null (the backend invents no default).
  currency: seedCurrency(r),
  branchCount: r.branches.length
})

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
 * Mock `Restaurants/Options` and `Restaurants/{id}/Branches` over the shared
 * seed. The mock behaves like a client that sends `If-None-Match`: it keeps
 * the last body and its ETag and returns that same list when the ETag still
 * matches (no 304 marker type exists).
 */
@Injectable({ providedIn: 'root' })
export class RestaurantOptionsMockService implements RestaurantOptionsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private cached: { etag: string; body: RestaurantOption[] } | null = null

  getOptions(): Observable<RestaurantOption[]> {
    return respond(() => {
      mockGuard('dashboard', 'RestaurantOptions.getOptions')
      const body = [...RESTAURANTS_SEED].sort(byNameThenId).map(toOption)
      const etag = etagOf(body)
      if (this.cached?.etag === etag) return this.cached.body
      this.cached = { etag, body }
      return body
    }, this.latency)
  }

  getBranches(restaurantId: string): Observable<BranchOption[]> {
    return respond(() => {
      mockGuard('dashboard', 'RestaurantOptions.getBranches')
      const restaurant = findSeedRestaurant(restaurantId)
      if (!restaurant) throw fail('Restaurant.NotFound', 404)
      if (restaurant.reserved === 'failing') throw serverError()
      return restaurant.branches
        .map(({ id, nameAr, nameEn }) => ({ id, nameAr, nameEn }))
        .sort((a, b) =>
          a.nameEn !== b.nameEn
            ? a.nameEn < b.nameEn
              ? -1
              : 1
            : a.id < b.id
              ? -1
              : 1
        )
    }, this.latency)
  }
}
