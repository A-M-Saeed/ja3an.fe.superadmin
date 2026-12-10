import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { fail } from '@core/mocks/mock-responses'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { assertValidRange } from '@core/mocks/mock-range'
import { mockStore } from '@core/mocks/mock-store'
import type { RevenueQuery } from '../../revenue/revenue-api.types'
import {
  DataQualityApi,
  DataQualityCheck,
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueDataQuality
} from '../data-quality-api.types'
import { DATA_QUALITY_CODES } from '../data-quality.mappers'
import {
  ALL_TIME_MISSING_RESTAURANT,
  DATA_QUALITY_CLEAN_FLAG,
  MockQualityIssue,
  dataQualitySeed,
  isTaxRateNot14,
  qualityItemRows
} from './data-quality-mock.data'

const CURRENCY = 'EGP'
const ALL_TIME_CODES: readonly DataQualityCode[] = [
  'restaurantMissing',
  'paidWithoutPaidAt',
  'duplicateInvoiceRows'
]

const toMoney = (cents: number): number => cents / 100
const cents = (n: number): number => Math.round(n * 100)

/** The backend accepts an integer pageSize 1..50 (the UI offers 10/20/50). */
const MAX_PAGE_SIZE = 50

/** Mock data quality checks and the payments behind them. */
@Injectable({ providedIn: 'root' })
export class DataQualityMockService implements DataQualityApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getDataQuality(query: RevenueQuery): Observable<RevenueDataQuality> {
    return respond(() => {
      mockGuard('dashboard', 'Revenue.getDataQuality')
      assertValidRange(query.from, query.to)
      const { from, to } = query
      const clean = mockStore<boolean>(DATA_QUALITY_CLEAN_FLAG).get() === true
      // taxRateNot14 is computed from the stored rate of each row.
      const matches = (i: MockQualityIssue, code: MockQualityIssue['code']) =>
        code === 'taxRateNot14' ? isTaxRateNot14(i.taxRate) : i.code === code
      const inPeriod = (code: MockQualityIssue['code']) =>
        clean
          ? []
          : dataQualitySeed().qualityIssues.filter(
              (i) => matches(i, code) && i.date >= from && i.date <= to
            )
      const period = (code: MockQualityIssue['code']): DataQualityCheck => {
        const rows = inPeriod(code)
        return {
          code,
          count: rows.length,
          amountAffected: toMoney(
            rows.reduce((a, r) => a + cents(r.amount), 0)
          ),
          scope: 'period'
        }
      }
      // Surplus duplicate rows (all but the oldest of each group): the same
      // rows the Items endpoint lists, so count and totalCount agree.
      const duplicates = qualityItemRows(dataQualitySeed()).filter(
        (r) => r.code === 'duplicateInvoiceRows'
      )
      const allTime = (
        code: DataQualityCheck['code'],
        count: number,
        amount: number
      ): DataQualityCheck => ({
        code,
        count: clean ? 0 : count,
        amountAffected: clean ? 0 : amount,
        scope: 'allTime'
      })
      return {
        from,
        to,
        currency: CURRENCY,
        checks: [
          period('taxMismatch'),
          period('taxRateNot14'),
          allTime(
            'restaurantMissing',
            ALL_TIME_MISSING_RESTAURANT.count,
            ALL_TIME_MISSING_RESTAURANT.amount
          ),
          allTime('paidWithoutPaidAt', 0, 0),
          period('nonEgpOrEmptyCurrency'),
          allTime(
            'duplicateInvoiceRows',
            duplicates.length,
            toMoney(duplicates.reduce((a, r) => a + cents(r.amount), 0))
          )
        ]
      }
    }, this.latency)
  }

  /**
   * Endpoint #40: the payments behind one check, newest first. Period checks
   * honour `from`/`to`; all-time checks ignore them (the range is still
   * validated). The clean flag empties every check.
   */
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
      const clean = mockStore<boolean>(DATA_QUALITY_CLEAN_FLAG).get() === true
      const allTime = ALL_TIME_CODES.includes(code)
      const rows = clean
        ? []
        : qualityItemRows(dataQualitySeed())
            .filter(
              (r) =>
                (code === 'taxRateNot14'
                  ? isTaxRateNot14(r.taxRate)
                  : r.code === code) &&
                (allTime || (r.date >= query.from && r.date <= query.to))
            )
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) ||
                a.paymentId.localeCompare(b.paymentId)
            )
      const start = (pageNumber - 1) * pageSize
      return {
        items: rows.slice(start, start + pageSize).map((r) => ({
          paymentId: r.paymentId,
          restaurantId: r.restaurantId,
          restaurantName: r.restaurantName,
          amount: r.amount,
          subtotal: r.subtotal,
          tax: r.tax,
          currency: r.currency,
          status: r.status,
          paidAt: r.paidAt,
          invoiceId: r.invoiceId,
          createdAt: r.createdAt
        })),
        pageNumber,
        pageSize,
        totalCount: rows.length
      }
    }, this.latency)
  }
}
