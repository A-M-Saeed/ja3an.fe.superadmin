import type { Delta } from './restaurants-revenue.definitions'

/**
 * What the dashboard cards render. Built from the wire contracts by
 * `restaurants-revenue.mappers.ts`; nothing here knows a server field name.
 */

export type KpiKey = 'revenue' | 'orders' | 'averageOrder' | 'conversion'
export type KpiFormat = 'money' | 'count' | 'percent'

export interface KpiTile {
  key: KpiKey
  format: KpiFormat
  /** Null = no value to show (no orders, or menu views unavailable). */
  current: number | null
  previous: number | null
  delta: Delta
  /** One value per bucket of the current period. */
  spark: number[]
  /** The other side of the tile: the average (single, multi) or null. */
  average: number | null
  /** The average of orders keeps one decimal. */
  averageDecimal: boolean
}

export interface RevenueSeries {
  granularity: 'hour' | 'day'
  /** Bucket keys of the current period: `yyyy-MM-dd` or `yyyy-MM-ddTHH:mm`. */
  buckets: string[]
  /** Bucket keys of the previous period, index-aligned with `buckets`. */
  previousBuckets: string[]
  revenue: number[]
  orders: number[]
  /** Null after `comparedUntil` (today vs yesterday until this time). */
  previousRevenue: (number | null)[]
  previousOrders: (number | null)[]
  /** Per-restaurant mean of the current period, index-aligned. */
  averageRevenue: number[]
  averageOrders: number[]
  /** The mean of the previous period; null after `comparedUntil`. */
  averagePreviousRevenue: (number | null)[]
  averagePreviousOrders: (number | null)[]
  /** One line per selected restaurant (2+ selected), highest revenue first. */
  restaurantLines: RestaurantLine[]
}

export interface RestaurantLine {
  id: string
  nameEn: string
  nameAr: string
  revenue: number[]
  orders: number[]
}

/** One slice of a share bar or ranked bar list. */
export interface ShareRow {
  key: string
  /** Transloco key of the label. */
  labelKey: string
  /** What the bar measures (orders, or an amount for payments). */
  value: number
  /** Orders behind the slice, when `value` is an amount. */
  orders?: number
  /** 0-100, of the visible total. */
  share: number
  /** CSS colour, a `var(--viz-...)` token. */
  color: string
}

export interface PaymentsView {
  rows: ShareRow[]
  total: number
  refundedOrders: number
  refundedAmount: number
}

export interface AverageFigure {
  current: number
  previous: number
  changePercent: number | null
}

export interface AverageView {
  /** Restaurants of the currency that have sales in the period. */
  restaurantCount: number
  revenue: number
  orders: number
  averageOrder: number
  /** The same figures with their previous period (the "no selection" tiles). */
  figures: {
    revenue: AverageFigure
    orders: AverageFigure
    averageOrder: AverageFigure
  }
}

export interface OverviewView {
  currency: string
  /** ISO time the previous day is compared until (Today only), else null. */
  comparedUntil: string | null
  granularity: 'hour' | 'day'
  orders: { current: number; previous: number }
  revenue: { current: number; previous: number; changePercent: number | null }
  averageOrder: {
    current: number
    previous: number
    changePercent: number | null
  }
  ordersChangePercent: number | null
  series: RevenueSeries
  channels: ShareRow[]
  channelOrders: number
  orderTypes: ShareRow[]
  payments: PaymentsView
  average: AverageView
  /** The restaurant lines were cut to the top 6 of `totalSelected`. */
  linesTruncated: boolean
  totalSelected: number
}

/** What the selection makes the tiles and the chart show. */
export type ViewMode = 'average' | 'single' | 'multi'

export interface HandlingView {
  decided: number
  accepted: number
  rejected: number
  /** 0-100, null when nothing was decided. */
  acceptedPercent: number | null
  rejectedPercent: number | null
  topReasons: string[]
  medianAcceptSeconds: number | null
  medianCompleteSeconds: number | null
  live: {
    pendingNow: number
    awaitingCompletion: number
    refundIssues: number
  }
}

export interface HeatCell {
  hour: number
  count: number
  /** 1-6, the step of the sequential ramp. */
  level: number
}

export interface HeatRow {
  /** 0 = Sunday ... 6 = Saturday. */
  weekday: number
  cells: HeatCell[]
}

export interface HeatmapView {
  /** Hours shown, in column order (may wrap past midnight). */
  hours: number[]
  rows: HeatRow[]
  max: number
  total: number
  peak: { weekday: number; hour: number; count: number } | null
}

export interface TopItemRow {
  id: string
  name: string
  nameAr: string
  imageUrl: string | null
  orders: number
  revenue: number
  delta: Delta
}

export interface RestaurantRow {
  id: string
  nameAr: string | null
  nameEn: string | null
  revenue: number
  orders: number
  averageOrder: number
  medianAcceptSeconds: number | null
  delta: Delta
  /** Revenue as a share of the top restaurant, 0-100 (bar length). */
  barShare: number
}
