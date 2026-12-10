import { Observable } from 'rxjs'
import type { Paged } from '@core/http/api-paging'
import type { RevenueQuery } from '../revenue/revenue-api.types'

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

export interface DataQualityApi {
  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality>
  /** PROPOSED endpoint #40: the payments behind one check, paged. */
  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage>
}
