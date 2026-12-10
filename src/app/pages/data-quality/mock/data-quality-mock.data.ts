import { addDays } from '@core/time/cairo-time'
import {
  NORMAL_TAX_RATE,
  currentSeedDate,
  restaurantId,
  restaurantName,
  splitVat
} from '../../revenue/mock/revenue-mock.data'
import type {
  DataQualityCode,
  DataQualityItem
} from '../data-quality-api.types'

const round2 = (n: number): number => Math.round(n * 100) / 100

/** One flagged row behind a data quality check (period checks are dated). */
export interface MockQualityIssue {
  code:
    | 'taxMismatch'
    | 'taxRateNot14'
    | 'nonEgpOrEmptyCurrency'
    | 'duplicateInvoiceRows'
  date: string
  amount: number
  /**
   * Invoice the payment belongs to. Only `duplicateInvoiceRows` uses it: the
   * rows that share an `invoiceId` form one duplicate group (the default seed
   * has none).
   */
  invoiceId?: string
  /** Stored tax rate as a fraction; 0.14 is the normal rate. */
  taxRate: number
}

export const TAX_RATE_TOLERANCE = 0.0001

/** `taxRateNot14`: the stored rate differs from 14% by more than the tolerance. */
export function isTaxRateNot14(taxRate: number): boolean {
  return Math.abs(taxRate - NORMAL_TAX_RATE) > TAX_RATE_TOLERANCE
}

/** One payment behind a data quality check, as endpoint #40 returns it. */
export interface MockQualityItem extends DataQualityItem {
  code: DataQualityCode
  /** Stored tax rate as a fraction. */
  taxRate: number
  /** Cairo `yyyy-MM-dd` the period checks filter on. */
  date: string
}

export interface DataQualitySeed {
  seedDate: string
  qualityIssues: MockQualityIssue[]
}

/** Mock flag: when set, every data quality check is clear. */
/** Key kept from the revenue page: `sa.mock.revenue.dataQualityClean`. */
export const DATA_QUALITY_CLEAN_FLAG = 'revenue.dataQualityClean'
/** All-time findings of the mock (a legacy row without a restaurant). */
export const ALL_TIME_MISSING_RESTAURANT = { count: 2, amount: 342.99 }
/** Amounts of the two payments behind `ALL_TIME_MISSING_RESTAURANT`. */
export const MISSING_RESTAURANT_AMOUNTS = [228, 114.99] as const

/** Seeded findings (dated relative to the revenue seed date). */
export function generateDataQualitySeed(seedDate: string): DataQualitySeed {
  const qualityIssues: MockQualityIssue[] = [
    {
      code: 'taxRateNot14',
      date: addDays(seedDate, -25),
      amount: 57,
      taxRate: 0.1
    },
    {
      code: 'taxRateNot14',
      date: addDays(seedDate, -3),
      amount: 114,
      taxRate: 0.1
    },
    {
      code: 'nonEgpOrEmptyCurrency',
      date: addDays(seedDate, -12),
      amount: 28.5,
      taxRate: NORMAL_TAX_RATE
    },
    {
      code: 'taxMismatch',
      date: addDays(seedDate, -100),
      amount: 171.25,
      taxRate: NORMAL_TAX_RATE
    }
  ]
  return { seedDate, qualityIssues }
}

let cache: DataQualitySeed | null = null

/** The seed for the persisted seed date (rebuilt after a mock reset). */
export function dataQualitySeed(): DataQualitySeed {
  const date = currentSeedDate()
  if (!cache || cache.seedDate !== date) cache = generateDataQualitySeed(date)
  return cache
}

const hex8 = (n: number): string => (0x5a000000 + n * 7919).toString(16)

function qualityItem(
  n: number,
  code: DataQualityCode,
  date: string,
  restaurant: number,
  amount: number,
  taxRate: number = NORMAL_TAX_RATE,
  invoiceId = `inv-dq-${n}`
): MockQualityItem {
  const split = splitVat(amount)
  let subtotal = split.subtotal
  let tax = split.taxAmount
  let currency = 'EGP'
  let name = restaurantName(restaurant)
  if (code === 'taxMismatch') {
    tax = round2(tax + 1)
  } else if (code === 'taxRateNot14') {
    subtotal = round2(amount / (1 + taxRate))
    tax = round2(amount - subtotal)
  } else if (code === 'nonEgpOrEmptyCurrency') {
    currency = 'USD'
  } else if (code === 'restaurantMissing') {
    name = null
  }
  return {
    code,
    taxRate,
    date,
    paymentId: `${hex8(n)}-0000-4000-8000-${String(n).padStart(12, '0')}`,
    restaurantId: restaurantId(restaurant),
    restaurantName: name,
    amount,
    subtotal,
    tax,
    currency,
    status: 'Paid',
    paidAt: `${date}T10:30:00+02:00`,
    invoiceId,
    createdAt: `${date}T10:00:00+02:00`
  }
}

/**
 * `duplicateInvoiceRows` lists the SURPLUS rows only (backend rule): in every
 * group of rows sharing an `invoiceId`, all but the oldest (`createdAt`, then
 * `paymentId`) are surplus, so the check count equals the Items `totalCount`.
 */
export function surplusDuplicateRows(
  rows: readonly MockQualityItem[]
): MockQualityItem[] {
  const groups = new Map<string, MockQualityItem[]>()
  for (const r of rows) {
    const key = r.invoiceId ?? r.paymentId
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  const surplus: MockQualityItem[] = []
  for (const group of groups.values()) {
    group
      .sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) ||
          a.paymentId.localeCompare(b.paymentId)
      )
      .slice(1)
      .forEach((r) => surplus.push(r))
  }
  return surplus
}

/**
 * Every payment behind a data quality check: one row per seeded issue, plus
 * the all-time legacy rows. Counts and amounts of the card come from the same
 * rows, so the dialog always lists exactly as many as the card says. For
 * `duplicateInvoiceRows` only the surplus rows are returned.
 */
export function qualityItemRows(seed: DataQualitySeed): MockQualityItem[] {
  const all = seed.qualityIssues.map((i, idx) =>
    qualityItem(
      idx + 1,
      i.code,
      i.date,
      (idx % 6) + 2,
      i.amount,
      i.taxRate,
      i.invoiceId
    )
  )
  const rows = [
    ...all.filter((r) => r.code !== 'duplicateInvoiceRows'),
    ...surplusDuplicateRows(
      all.filter((r) => r.code === 'duplicateInvoiceRows')
    )
  ]
  MISSING_RESTAURANT_AMOUNTS.forEach((amount, idx) =>
    rows.push(
      qualityItem(
        100 + idx,
        'restaurantMissing',
        addDays(seed.seedDate, idx === 0 ? -200 : -90),
        900 + idx,
        amount
      )
    )
  )
  return rows
}
