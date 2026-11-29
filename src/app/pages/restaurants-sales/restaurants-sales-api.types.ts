import { Observable } from 'rxjs'

/**
 * Body of `POST SuperAdmin/Dashboard/RestaurantsSales` (read-only POST).
 * `from` and `to` are Cairo `yyyy-MM-dd`, both inclusive. Amounts are never
 * converted between currencies: only restaurants of `currency` are included.
 */
export interface SalesRequest {
  from: string
  to: string
  currency: string
  /** At most 200 ids. */
  restaurantIds: string[]
  /** At most 50 ids; only with exactly one restaurant. */
  branchIds: string[]
}

export type SalesLineKind = 'restaurant' | 'average'

/** One drawn line. The page renders it exactly as received. */
export interface SalesLine {
  key: string
  kind: SalesLineKind
  restaurantId?: string
  nameAr?: string | null
  nameEn?: string | null
  /** One value per label. */
  salesPoints: number[]
  netSalesPoints: number[]
  totalSales: number
  totalNetSales: number
}

export type SalesGranularity = 'day' | 'hour'

export interface SalesTotals {
  sales: number
  netSales: number
  /** Every restaurant of the selection, zero-sales ones included. */
  restaurantCount: number
}

export interface SalesResult {
  currency: string
  granularity: SalesGranularity
  labels: string[]
  series: SalesLine[]
  /** Restaurants behind the average line (zero-sales ones excluded). */
  averageOf: number
  totals: SalesTotals
}

export interface RestaurantsSalesApi {
  getSales(request: SalesRequest): Observable<SalesResult>
}
