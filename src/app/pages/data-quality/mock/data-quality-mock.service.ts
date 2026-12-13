import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { fail } from '@core/mocks/mock-responses'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { assertValidRange } from '@core/mocks/mock-range'
import { mockStore } from '@core/mocks/mock-store'
import type { RevenueQuery } from '../../revenue/revenue-api.types'
import {
  DATA_QUALITY_CODES,
  DataQualityApi,
  DataQualityCheck,
  DataQualityCode,
  DataQualityItem,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  DataQualityScope,
  DataQualitySeverity,
  RevenueDataQuality
} from '../data-quality-api.types'
import {
  DATA_QUALITY_CLEAN_FLAG,
  DATA_QUALITY_ENTITY_OF,
  MockQualityItem,
  dataQualitySeed,
  cancellationItemRows,
  isTaxRateNot14,
  paidSessionItemRows,
  scheduledChangeItemRows,
  webhookItemRows,
  purchaseItemRows,
  qualityItemRows,
  sessionItemRows
} from './data-quality-mock.data'

const CURRENCY = 'EGP'

/** Severity, group and scope of each check (proposed contract constants). */
const CHECK_META: Record<
  DataQualityCode,
  { severity: DataQualitySeverity; group: string; scope: DataQualityScope }
> = {
  taxMismatch: { severity: 'critical', group: 'tax', scope: 'period' },
  taxRateNot14: { severity: 'warning', group: 'tax', scope: 'period' },
  restaurantMissing: {
    severity: 'critical',
    group: 'integrity',
    scope: 'allTime'
  },
  paidWithoutPaidAt: {
    severity: 'critical',
    group: 'timing',
    scope: 'allTime'
  },
  nonEgpOrEmptyCurrency: {
    severity: 'warning',
    group: 'currency',
    scope: 'period'
  },
  duplicateInvoiceRows: {
    severity: 'critical',
    group: 'integrity',
    scope: 'allTime'
  },
  pendingTooLong: {
    severity: 'warning',
    group: 'operations',
    scope: 'allTime'
  },
  addonPurchaseStuck: {
    severity: 'critical',
    group: 'operations',
    scope: 'allTime'
  },
  paidSessionWithoutPayment: {
    severity: 'critical',
    group: 'integrity',
    scope: 'allTime'
  },
  webhookEventFailed: {
    severity: 'critical',
    group: 'operations',
    scope: 'allTime'
  },
  scheduledChangeNotApplied: {
    severity: 'critical',
    group: 'operations',
    scope: 'allTime'
  },
  cancellationStuck: {
    severity: 'warning',
    group: 'operations',
    scope: 'allTime'
  }
}

const toMoney = (cents: number): number => cents / 100
const cents = (n: number): number => Math.round(n * 100)

/** The backend accepts an integer pageSize 1..50 (the UI offers 10/25/50). */
const MAX_PAGE_SIZE = 50

/** Plain item of a payment row: the mock-only fields (`code`...) are dropped. */
function toItem(r: MockQualityItem): DataQualityItem {
  const item: Partial<MockQualityItem> = { ...r }
  delete item.code
  delete item.taxRate
  delete item.date
  return item as DataQualityItem
}

/**
 * The rows behind one check, already sorted as the backend sorts them:
 * payments `paid_at` desc then id, sessions `pendingSince` asc, purchases
 * `expiresAt` asc. Period checks honour `from`/`to`, all-time checks ignore
 * them. The clean flag empties every check.
 */
function rowsOf(code: DataQualityCode, query: RevenueQuery): DataQualityItem[] {
  if (mockStore<boolean>(DATA_QUALITY_CLEAN_FLAG).get() === true) return []
  const seed = dataQualitySeed()
  if (code === 'pendingTooLong') return sessionItemRows(seed)
  if (code === 'addonPurchaseStuck') return purchaseItemRows(seed)
  if (code === 'paidSessionWithoutPayment') return paidSessionItemRows(seed)
  if (code === 'webhookEventFailed') return webhookItemRows(seed)
  if (code === 'scheduledChangeNotApplied') {
    return scheduledChangeItemRows(seed)
  }
  if (code === 'cancellationStuck') return cancellationItemRows(seed)
  const period = CHECK_META[code].scope === 'period'
  return qualityItemRows(seed)
    .filter(
      (r) =>
        (code === 'taxRateNot14'
          ? isTaxRateNot14(r.taxRate)
          : r.code === code) &&
        (!period || (r.date >= query.from && r.date <= query.to))
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (a.paymentId ?? '').localeCompare(b.paymentId ?? '')
    )
    .map(toItem)
}

/** Mock data quality checks (all twelve) and the rows behind them. */
@Injectable({ providedIn: 'root' })
export class DataQualityMockService implements DataQualityApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality> {
    return respond(() => {
      mockGuard('dashboard', 'Revenue.getDataQuality')
      assertValidRange(query.from, query.to)
      const { from, to } = query
      const check = (code: DataQualityCode): DataQualityCheck => {
        const rows = rowsOf(code, query)
        return {
          code,
          ...CHECK_META[code],
          entity: DATA_QUALITY_ENTITY_OF[code],
          count: rows.length,
          amountAffected: toMoney(
            rows.reduce((a, r) => a + cents(r.amount ?? 0), 0)
          )
        }
      }
      return {
        generatedAt: new Date().toISOString(),
        from,
        to,
        currency: CURRENCY,
        checks: DATA_QUALITY_CODES.map(check)
      }
    }, this.latency)
  }

  /** Endpoint #40: the rows behind one check (see `rowsOf` for the order). */
  getDataQualityItems(
    code: DataQualityCode,
    query: DataQualityItemsQuery
  ): Observable<DataQualityItemsPage> {
    return respond(() => {
      mockGuard('dashboard', 'Revenue.getDataQualityItems')
      if (!(DATA_QUALITY_CODES as readonly string[]).includes(code)) {
        throw fail('SuperAdmin.Revenue.InvalidCheckCode', 400)
      }
      assertValidRange(query.from, query.to)
      const { pageNumber, pageSize } = query
      if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > MAX_PAGE_SIZE
      ) {
        throw fail('SuperAdmin.Paging.Invalid', 400)
      }
      const rows = rowsOf(code, query)
      const start = (pageNumber - 1) * pageSize
      return {
        items: rows.slice(start, start + pageSize),
        pageNumber,
        pageSize,
        totalCount: rows.length
      }
    }, this.latency)
  }
}
