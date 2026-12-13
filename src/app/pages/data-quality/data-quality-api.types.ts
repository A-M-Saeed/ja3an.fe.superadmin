import { Observable } from 'rxjs'
import type { Paged } from '@core/http/api-paging'
import type { RevenueQuery } from '../revenue/revenue-api.types'

/**
 * Every check the backend returns, always all of them, in this order. Which
 * ones the page shows is decided in `data-quality.hidden-checks.ts`.
 */
export const DATA_QUALITY_CODES = [
  'taxMismatch',
  'taxRateNot14',
  'restaurantMissing',
  'paidWithoutPaidAt',
  'nonEgpOrEmptyCurrency',
  'duplicateInvoiceRows',
  'pendingTooLong',
  'addonPurchaseStuck'
] as const

export type DataQualityCode = (typeof DATA_QUALITY_CODES)[number]

export type DataQualitySeverity = 'critical' | 'warning' | 'info'
export type DataQualityScope = 'period' | 'allTime'
/** What the rows of a check are: payments, payment sessions or add-on purchases. */
export type DataQualityEntity = 'payment' | 'session' | 'addonPurchase'

export interface DataQualityCheck {
  /** A newer backend may send a code this build does not know; it is ignored. */
  code: DataQualityCode
  severity: DataQualitySeverity
  /** Backend grouping constant (`tax`, `integrity`, `operations`, ...). */
  group: string
  scope: DataQualityScope
  entity: DataQualityEntity
  count: number
  /** Never null: 0 when nothing is at stake. */
  amountAffected: number
}

/** PROPOSED `GET SuperAdmin/Revenue/DataQuality` (endpoint #31). */
export interface RevenueDataQuality {
  /** Offset-aware ISO instant the backend computed the checks. */
  generatedAt: string
  from: string
  to: string
  currency: string
  checks: DataQualityCheck[]
}

/** Query of one page of the affected rows of a check (endpoint #40). */
export interface DataQualityItemsQuery extends RevenueQuery {
  pageNumber: number
  pageSize: number
}

/**
 * One row flagged by a data quality check: one common DTO for the three
 * entities, the fields of the other entities are null. Plain data only: no
 * phone or personal fields. For sessions and purchases `amount`, `subtotal`
 * and `tax` come from the linked payment (0 when there is none).
 */
export interface DataQualityItem {
  entity: DataQualityEntity
  /** Null for a session or purchase without a linked payment. */
  paymentId: string | null
  restaurantId: string
  /** Null when the restaurant row is missing. */
  restaurantName: string | null
  amount: number
  subtotal: number
  tax: number
  currency: string | null
  status: string
  /** Offset-aware ISO instant, or null. */
  paidAt: string | null
  invoiceId: string | null
  createdAt: string | null
  sessionId: string | null
  pendingSince: string | null
  /** Payment rail of a session; null when unknown. */
  rail: string | null
  purchaseId: string | null
  /** Add-on kind of a purchase. */
  kind: string | null
  count: number | null
  planName: string | null
  expiresAt: string | null
}

/** PROPOSED endpoint #40 response: the shared paging shape. */
export type DataQualityItemsPage = Paged<DataQualityItem>

export interface DataQualityApi {
  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality>
  /** PROPOSED endpoint #40: the rows behind one check, paged. */
  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage>
}
