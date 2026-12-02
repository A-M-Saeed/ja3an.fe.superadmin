import { Observable } from 'rxjs'

/**
 * The one cap on `restaurantIds` (GET, ids in the URL: 50 ids are about 2.5 KB,
 * 200 would pass the usual 8 KB request-line limit). Above it the server
 * answers 400 `SuperAdmin.Dashboard.TooManyIds`. The picker blocks the 51st
 * selection and the store never sends more. There is no "select all":
 * an empty list means every restaurant of the currency.
 */
export const MAX_RESTAURANT_IDS = 50

/**
 * PROPOSED endpoints (needs backend team decision), see
 * specs/001-superadmin-portal/contracts/proposed/dashboard-platform.md.
 *
 * Query of every call: `GET SuperAdmin/Dashboard/{Overview|Operations|
 * Heatmap|TopItems|RestaurantsRanking}`. `from` and `to` are Cairo
 * `yyyy-MM-dd`, both inclusive. Amounts are never converted between
 * currencies: only restaurants of `currency` take part.
 */
export interface DashboardQuery {
  from: string
  to: string
  currency: string
  /**
   * Empty = every restaurant of the currency (also what "no selection" and
   * "select all" send). At most MAX_RESTAURANT_IDS ids.
   */
  restaurantIds: string[]
  /** At most 50 ids; only with exactly one restaurant. */
  branchIds: string[]
}

export type DashboardGranularity = 'hour' | 'day'

export interface ApiPeriod {
  from: string
  to: string
  previousFrom: string
  previousTo: string
  granularity: DashboardGranularity
  timeZone: string
  /** Cairo time "today" is compared until (one-day periods of today only). */
  comparedUntil: string | null
}

export interface ApiKpi {
  current: number
  previous: number
  /** Percent of the previous value; null when the previous one is 0. */
  changePercent: number | null
}

export interface ApiKpis {
  revenue: ApiKpi
  orders: ApiKpi
  averageOrder: ApiKpi
}

/** One bucket: `yyyy-MM-dd` (daily) or `yyyy-MM-ddTHH:00` (hourly). */
export interface ApiSeriesPoint {
  bucket: string
  orders: number
  /** Null in the previous series after `comparedUntil`. */
  revenue: number | null
}

export interface ApiSplit {
  key: string
  orders: number
  revenue: number
  share: number
}

export interface ApiPaymentPart {
  orders: number
  amount: number
}

export interface ApiPayments {
  cash: ApiPaymentPart
  online: ApiPaymentPart
  other?: ApiPaymentPart | null
  /** Refunds are shown apart and never netted from revenue. */
  refunded: ApiPaymentPart
}

/**
 * Average per restaurant, over every restaurant of the currency that has
 * sales greater than 0 in the period, INCLUDING the selected ones.
 * revenue and orders = total / restaurantCount; averageOrder = total revenue
 * / total orders (weighted); `series` is the per-restaurant mean per bucket.
 */
export interface ApiPlatformAverage {
  restaurantCount: number
  kpis: ApiKpis
  series: { current: ApiSeriesPoint[]; previous: ApiSeriesPoint[] }
}

/** One selected restaurant's own revenue line (2+ restaurants selected). */
export interface ApiRestaurantSeries {
  restaurantId: string
  name: string
  nameAr: string
  current: ApiSeriesPoint[]
}

/** The most restaurant lines the overview carries (accepted by the backend; the server applies it too, see contract). */
export const MAX_RESTAURANT_LINES = 6

export interface OverviewResult {
  period: ApiPeriod
  currency: string
  /** Restaurants behind the figures (selection with sales, or all with sales). */
  restaurantCount: number
  kpis: ApiKpis
  series: {
    granularity: DashboardGranularity
    current: ApiSeriesPoint[]
    previous: ApiSeriesPoint[]
    /**
     * One line per selected restaurant, only when `restaurantIds` has 2 or
     * more entries: the top 6 by revenue in the period (highest first).
     */
    byRestaurant?: ApiRestaurantSeries[]
    /** True when more than 6 restaurants were selected (lines were cut). */
    byRestaurantTruncated?: boolean
    /** How many restaurants were selected (the N of "top 6 of N"). */
    totalSelected?: number
  }
  channels: ApiSplit[]
  orderTypes: ApiSplit[]
  payments: ApiPayments
  platformAverage: ApiPlatformAverage
}

export interface RejectionReason {
  reason: string
  count: number
}

export interface OperationsResult {
  decided: number
  accepted: number
  rejected: number
  acceptedPercent: number | null
  rejectedPercent: number | null
  topRejectionReasons: RejectionReason[]
  medianAcceptSeconds: number | null
  medianCompleteSeconds: number | null
  /** Platform or selection wide, right now. */
  live: {
    pendingNow: number
    awaitingCompletion: number
    refundIssues: number
  }
}

export interface HeatmapResult {
  /** `weekday` 0 = Sunday .. 6 = Saturday; `hours` has 24 Cairo hours. */
  days: { weekday: number; hours: number[] }[]
  maxOrders: number
  totalOrders: number
}

export interface TopItem {
  itemId: string
  name: string
  nameAr: string
  imageUrl?: string | null
  orders: number
  revenue: number
  previousOrders: number
  previousRevenue: number
  ordersChangePercent: number | null
}

export interface TopItemsResult {
  items: TopItem[]
}

export interface RankedRestaurant {
  restaurantId: string
  nameAr?: string | null
  nameEn?: string | null
  orders: number
  revenue: number
  averageOrder: number
  medianAcceptSeconds: number | null
  previousRevenue: number
  revenueChangePercent: number | null
}

export interface RestaurantsRankingResult {
  /** Highest revenue first, at most 50 rows. */
  restaurants: RankedRestaurant[]
}

export interface RestaurantsRevenueApi {
  getOverview(query: DashboardQuery): Observable<OverviewResult>
  getOperations(query: DashboardQuery): Observable<OperationsResult>
  getHeatmap(query: DashboardQuery): Observable<HeatmapResult>
  /** Exactly one restaurant; otherwise `TopItemsRequireSingleRestaurant`. */
  getTopItems(query: DashboardQuery): Observable<TopItemsResult>
  getRestaurantsRanking(
    query: DashboardQuery
  ): Observable<RestaurantsRankingResult>
}
