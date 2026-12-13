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
  'addonPurchaseStuck',
  'paidSessionWithoutPayment',
  'webhookEventFailed',
  'scheduledChangeNotApplied',
  'cancellationStuck'
] as const

export type DataQualityCode = (typeof DATA_QUALITY_CODES)[number]

export type DataQualitySeverity = 'critical' | 'warning' | 'info'
export type DataQualityScope = 'period' | 'allTime'
/** The row types this build knows how to show. */
export const DATA_QUALITY_KNOWN_ENTITIES = [
  'payment',
  'session',
  'addonPurchase',
  'webhookEvent',
  'scheduledChange',
  'cancellation'
] as const

export type DataQualityKnownEntity =
  (typeof DATA_QUALITY_KNOWN_ENTITIES)[number]
/**
 * What the rows of a check are. A newer backend may send a type this build
 * does not know: it gets a generic row and a neutral chip, never a crash.
 */
export type DataQualityEntity =
  DataQualityKnownEntity | (string & Record<never, never>)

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
 * One row flagged by a data quality check: one common DTO for every entity
 * (`entity` says which), the fields of the other entities are null. Plain
 * data only: no phone or personal fields, never a payload or error text. For
 * sessions, purchases and scheduled changes `amount`, `subtotal` and `tax`
 * come from the linked payment (0 when there is none). A webhook event has no
 * restaurant: `restaurantId` is always null for it.
 */
export interface DataQualityItem {
  entity: DataQualityEntity
  /** Null for a row without a linked payment (orphan session, ...). */
  paymentId: string | null
  /** Null for an orphan session or a webhook event. */
  restaurantId: string | null
  /** Null when the restaurant is missing or the row has none. */
  restaurantName: string | null
  /** 0 (not null) on a row without a linked payment; see `hasLinkedAmount`. */
  amount: number | null
  subtotal: number | null
  tax: number | null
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
  /**
   * Add-on kind of a purchase (`Branches` / `Mobile` / `Upgrade`); `PlanChange` / `AddAddon` of a scheduled
   * change; `FreeGrace` / `EndOfTerm` / `Immediate` / `MobileAddon` of a
   * cancellation.
   */
  kind: string | null
  count: number | null
  planName: string | null
  expiresAt: string | null
  eventId: string | null
  scheduledChangeId: string | null
  cancellationId: string | null
  /** Notification type of a webhook event. */
  eventType: string | null
  /** System a webhook event came from. */
  source: string | null
  /** Equals `createdAt` on a webhook event; only `receivedAt` is shown. */
  receivedAt: string | null
  processedAt: string | null
  ageMinutes: number | null
  /** Quantity of a scheduled change. */
  quantity: number | null
  appliedAt: string | null
  requestedAt: string | null
  dueAt: string | null
  attempts: number | null
  /** A cancellation failed with an error (the text is never sent). */
  hasError: boolean | null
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
