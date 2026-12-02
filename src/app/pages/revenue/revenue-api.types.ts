import { Observable } from 'rxjs'
import type { Paged } from '@core/http/api-paging'

/** Cairo `yyyy-MM-dd`, both ends inclusive (data-model.md Period). */
export interface RevenueQuery {
  from: string
  to: string
}

/**
 * Platform revenue figures for a period. Every money figure is a sum of the
 * stored per-payment values, so `totalInclVat = totalExclVat + vatAmount`
 * always holds and `totalExclVat` is NOT `Round(totalInclVat / 1.14)`. The
 * client never recomputes any of them.
 */
export interface RevenueSummary {
  from: string
  to: string
  currency: string
  totalInclVat: number
  totalExclVat: number
  vatAmount: number
  payingRestaurants: number
  failedPaymentAttempts: number
  /** Why payments failed in the period (PROPOSED, additive). */
  failedAttempts?: FailedAttempts
}

/**
 * One failure reason: fixed server text, shown as plain text only. An empty
 * or missing reason comes back as the empty-string group `''`.
 */
export interface FailedReasonCount {
  reason: string
  count: number
  /** Fraction of `total` in `0..1`. */
  share: number
}

export interface FailedRailCount {
  /** `Card`, `Fawry`, `MobileWallets` or `null` (unknown). */
  rail: string | null
  count: number
}

export interface FailedRestaurantCount {
  restaurantId: string
  /** `null` when the restaurant row is missing (no foreign key). */
  name: string | null
  count: number
}

/**
 * Breakdown of the failed payment attempts of the period (same set the
 * `failedPaymentAttempts` figure counts), by closed-at date.
 */
export interface FailedAttempts {
  total: number
  byReason: FailedReasonCount[]
  byRail: FailedRailCount[]
  /** Invoices of the period with `retry_count >= 2`. */
  retried: number
  topRestaurants: FailedRestaurantCount[]
}

export type DataQualityCode =
  | 'taxMismatch'
  | 'taxRateNot14'
  | 'restaurantMissing'
  | 'paidWithoutPaidAt'
  | 'nonEgpOrEmptyCurrency'
  | 'duplicateInvoiceRows'

export type DataQualityScope = 'period' | 'allTime'

export interface DataQualityCheck {
  code: DataQualityCode
  count: number
  amountAffected: number
  scope: DataQualityScope
}

/** PROPOSED `GET SuperAdmin/Revenue/DataQuality` (endpoint #31). */
export interface RevenueDataQuality {
  from: string
  to: string
  currency: string
  checks: DataQualityCheck[]
}

/** Query of one page of the affected payments of a check (endpoint #40). */
export interface DataQualityItemsQuery extends RevenueQuery {
  pageNumber: number
  pageSize: number
}

/**
 * One payment flagged by a data quality check. Plain data only: no phone or
 * personal fields. `restaurantName` is `null` when the restaurant row is
 * missing; `paidAt` is `null` for a paid payment without a paid date.
 */
export interface DataQualityItem {
  paymentId: string
  restaurantId: string
  restaurantName: string | null
  amount: number
  subtotal: number
  tax: number
  /** May be empty or null (that is what `nonEgpOrEmptyCurrency` flags). */
  currency: string | null
  status: string
  /** Offset-aware ISO instant, or null. */
  paidAt: string | null
  invoiceId: string | null
  createdAt: string
}

/** PROPOSED endpoint #40 response: the shared paging shape. */
export type DataQualityItemsPage = Paged<DataQualityItem>

export interface RevenueByPaymentType {
  newSubscription: number
  renewal: number
  planChange: number
  addOn: number
}

export type RevenueGranularity = 'day' | 'week' | 'month'

export interface RevenuePoint {
  /** Cairo bucket start (`yyyy-MM-dd`). */
  date: string
  inclVat: number
  exclVat: number
  /** Splits `exclVat`; the four values sum to it. */
  byPaymentType: RevenueByPaymentType
}

export interface RevenueSeries {
  /** Chosen by the server; the client never sends it. */
  granularity: RevenueGranularity
  currency: string
  points: RevenuePoint[]
  paymentTypeTotals: RevenueByPaymentType
}

export interface RevenueApi {
  getSummary(query: RevenueQuery): Observable<RevenueSummary>
  getSeries(query: RevenueQuery): Observable<RevenueSeries>
  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality>
  /** PROPOSED endpoint #40: the payments behind one check, paged. */
  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage>
}
