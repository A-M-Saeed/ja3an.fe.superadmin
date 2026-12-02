import { Observable } from 'rxjs'

/**
 * One row of `SuperAdmin/Restaurants/Options`: EVERY restaurant, active and
 * inactive. Names are nullable (either or both can be missing). `currency` is
 * the restaurant's raw currency string or null when it has none (no default is
 * invented); callers normalise it before use.
 */
export interface RestaurantOption {
  id: string
  nameAr?: string | null
  nameEn?: string | null
  isActive: boolean
  currency: string | null
  branchCount: number
}

/** One row of `SuperAdmin/Restaurants/{id}/Branches`. */
export interface BranchOption {
  id: string
  nameAr: string
  nameEn: string
}

/**
 * Restaurant options domain, shared by the sales, users and restaurants
 * pages. The ETag / 304 handling lives inside the implementations: a repeat
 * `getOptions()` resolves to the cached list and the interface exposes no
 * "use cache" marker. There is no search call (search is client side).
 */
export interface RestaurantOptionsApi {
  getOptions(): Observable<RestaurantOption[]>
  getBranches(restaurantId: string): Observable<BranchOption[]>
}
