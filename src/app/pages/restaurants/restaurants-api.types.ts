import { Observable } from 'rxjs'
import { Paged } from '@core/http/api-paging'
import { Financials } from './restaurant-financials.types'
import { RestaurantDetails } from './restaurant-details.types'

/** One card or row of `GET SuperAdmin/Restaurants/List`. */
export interface RestaurantListItem {
  id: string
  nameAr?: string | null
  nameEn?: string | null
  /** Absolute URL or null. Opaque: never modified (no appended query). */
  logoUrl?: string | null
  /**
   * Plan = the Kill Bill product name (`Ja3an` / `Ja3an Connect`). Both are
   * null for a restaurant without a subscription (then `isPaid` is false).
   */
  planNameAr?: string | null
  planNameEn?: string | null
  isPaid: boolean
  isActive: boolean
  branchCount: number
}

/** Sortable columns of the list (PROPOSED, see contracts/proposed). */
export const RESTAURANT_SORT_COLUMNS = [
  'name',
  'branchCount',
  'isActive'
] as const
export type RestaurantSortBy = (typeof RESTAURANT_SORT_COLUMNS)[number]
export type SortDir = 'asc' | 'desc'

/** Query of `GET SuperAdmin/Restaurants/List`. */
export interface RestaurantsQuery {
  /** Trimmed, at most 100 characters; whitespace-only means no filter. */
  q?: string
  /** >= 1. Always sent. */
  pageNumber: number
  /** 10, 20 or 50. Always sent. */
  pageSize: number
  /**
   * PROPOSED (not backend-approved): name, branchCount or isActive. Omitted
   * means the default order (name, then id). Never plan or isPaid.
   */
  sortBy?: RestaurantSortBy
  /** Only sent with `sortBy`; default `asc`. */
  sortDir?: SortDir
}

export type RestaurantsPage = Paged<RestaurantListItem>

/**
 * Every method resolves to the already-unwrapped value. `getDetails` is ONE
 * call feeding the six detail sections (they succeed or fail together);
 * `getFinancials` is independent of it and has its own period.
 */
export interface RestaurantsApi {
  getList(query: RestaurantsQuery): Observable<RestaurantsPage>
  /** 404 `Restaurant.NotFound` for an unknown id. */
  getDetails(id: string): Observable<RestaurantDetails>
  /**
   * `from` and `to` are Cairo `yyyy-MM-dd`, both inclusive (same style as the
   * P3/P4 calls; the store turns its `Period` into the two dates). 404
   * `Restaurant.NotFound`, 400 `SuperAdmin.Range.*`.
   */
  getFinancials(id: string, from: string, to: string): Observable<Financials>
}
