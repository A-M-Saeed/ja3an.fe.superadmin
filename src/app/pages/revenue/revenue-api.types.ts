import { Observable } from 'rxjs'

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
}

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
}
