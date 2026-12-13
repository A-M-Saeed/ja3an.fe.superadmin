import {
  DATA_QUALITY_CODES,
  DATA_QUALITY_KNOWN_ENTITIES,
  type DataQualityKnownEntity,
  type DataQualityCheck,
  type DataQualityEntity,
  type DataQualitySeverity,
  type RevenueDataQuality
} from './data-quality-api.types'
import { HIDDEN_CHECK_CODES } from './data-quality.hidden-checks'

/**
 * The group of a check, shown as a chip beside its name: financial and
 * integrity (payment checks and the integrity group), or operations (the rest).
 */
export type DataQualityTableGroup = 'financial' | 'operations'

export interface DataQualityRow {
  check: DataQualityCheck
  group: DataQualityTableGroup
}

export interface DataQualityView {
  /** Visible checks in the backend order. */
  checks: DataQualityCheck[]
  /** The one table: financial and integrity rows first, then operations. */
  rows: DataQualityRow[]
  /** Visible checks with count > 0. */
  withIssues: number
  /** Number of visible checks. */
  total: number
  critical: number
  warnings: number
  allClear: boolean
}

const SEVERITIES: readonly DataQualitySeverity[] = [
  'critical',
  'warning',
  'info'
]

/**
 * True when the page shows this check (known code, not hidden, usable
 * severity). An unknown entity is fine: its rows get a generic layout.
 */
export function isVisibleCheck(check: DataQualityCheck): boolean {
  const code: string = check.code
  return (
    (DATA_QUALITY_CODES as readonly string[]).includes(code) &&
    !(HIDDEN_CHECK_CODES as readonly string[]).includes(code) &&
    SEVERITIES.includes(check.severity)
  )
}

/** Payment checks and the integrity group are financial, the rest operations. */
function isFinancial(check: DataQualityCheck): boolean {
  return check.entity === 'payment' || check.group === 'integrity'
}

/**
 * The page model: only visible checks. Hidden and unknown checks are in no
 * row, no count and no amount. Rows keep the backend order inside each group.
 */
export function toDataQualityView(report: RevenueDataQuality): DataQualityView {
  const checks = report.checks.filter(isVisibleCheck)
  const flagged = checks.filter((c) => c.count > 0)
  const rows: DataQualityRow[] = [
    ...checks
      .filter(isFinancial)
      .map((check) => ({ check, group: 'financial' as const })),
    ...checks
      .filter((c) => !isFinancial(c))
      .map((check) => ({ check, group: 'operations' as const }))
  ]
  return {
    checks,
    rows,
    withIssues: flagged.length,
    total: checks.length,
    critical: flagged.filter((c) => c.severity === 'critical').length,
    warnings: flagged.filter((c) => c.severity === 'warning').length,
    allClear: flagged.length === 0
  }
}

/** First 8 characters of an id: enough to tell rows apart. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id
}

const ITEM_STATUS_KEYS: Record<string, string> = {
  Paid: 'paid',
  Pending: 'pending',
  Failed: 'failed',
  Cancelled: 'cancelled',
  Refunded: 'refunded',
  Created: 'created',
  Expired: 'expired',
  Succeeded: 'succeeded',
  Received: 'received'
}

/** Translation key of a row status; unknown values stay plain text. */
export function itemStatusKey(status: string): string | null {
  return ITEM_STATUS_KEYS[status] ?? null
}

const ITEM_RAIL_KEYS: Record<string, string> = {
  card: 'card',
  fawry: 'fawry'
}

/** Translation key of a payment rail; null for an unknown value (shown raw). */
export function itemRailKey(rail: string): string | null {
  return ITEM_RAIL_KEYS[rail.trim().toLowerCase()] ?? null
}

export interface SeverityStyle {
  icon: string
  tone: 'danger' | 'warning' | 'info'
}

/** Icon and tone of a severity (colour is never the only cue: text too). */
export const SEVERITY_STYLES: Record<DataQualitySeverity, SeverityStyle> = {
  critical: { icon: 'pi pi-times-circle', tone: 'danger' },
  warning: { icon: 'pi pi-exclamation-triangle', tone: 'warning' },
  info: { icon: 'pi pi-info-circle', tone: 'info' }
}

/** The item columns of one entity (the keys of `DATA_QUALITY.items.columns`). */
export const ITEM_COLUMNS: Record<DataQualityKnownEntity, readonly string[]> = {
  payment: [
    'restaurant',
    'amount',
    'subtotal',
    'tax',
    'currency',
    'invoiceId',
    'status',
    'paidAt',
    'createdAt'
  ],
  session: [
    'restaurant',
    'pendingSince',
    'status',
    'paymentMethod',
    'linkedAmount'
  ],
  addonPurchase: [
    'restaurant',
    'kind',
    'count',
    'plan',
    'expiresAt',
    'status',
    'linkedAmount'
  ],
  webhookEvent: [
    'eventType',
    'source',
    'status',
    'receivedAt',
    'processedAt',
    'ageMinutes',
    'eventId'
  ],
  scheduledChange: [
    'restaurant',
    'changeKind',
    'plan',
    'quantity',
    'status',
    'invoiceId',
    'linkedAmount',
    'createdAt',
    'appliedAt'
  ],
  cancellation: [
    'restaurant',
    'cancelKind',
    'status',
    'requestedAt',
    'dueAt',
    'attempts',
    'hasError'
  ]
}

/** Columns of an entity this build does not know. */
export const GENERIC_ITEM_COLUMNS: readonly string[] = [
  'restaurant',
  'status',
  'createdAt'
]

/** A session that closed as Succeeded but has no payment: its own columns. */
const SESSION_WITHOUT_PAYMENT_COLUMNS: readonly string[] = [
  'restaurant',
  'createdAt',
  'status',
  'paymentMethod',
  'paymentId',
  'linkedAmount'
]

/** The columns of the rows of a check; a generic layout for an unknown entity. */
export function itemColumns(
  entity: DataQualityEntity,
  code: string
): readonly string[] {
  if (entity === 'session' && code === 'paidSessionWithoutPayment') {
    return SESSION_WITHOUT_PAYMENT_COLUMNS
  }
  return (
    (ITEM_COLUMNS as Record<string, readonly string[]>)[entity] ??
    GENERIC_ITEM_COLUMNS
  )
}

/** True when `entity` is one of the row types this build knows. */
export function isKnownEntity(
  entity: string
): entity is DataQualityKnownEntity {
  return (DATA_QUALITY_KNOWN_ENTITIES as readonly string[]).includes(entity)
}

const ADDON_KIND_KEYS: Record<string, string> = {
  Branches: 'branches',
  Mobile: 'mobile',
  Upgrade: 'upgrade'
}
/** Translation key of an add-on kind; null = show the raw text. */
export const addonKindKey = (kind: string): string | null =>
  ADDON_KIND_KEYS[kind] ?? null

/**
 * True when a session, purchase or scheduled-change row has a real linked
 * payment amount. The backend sends 0 (never null) when there is no invoice or
 * payment, so a missing or zero amount is shown as "Not available", not as
 * 0.00. (Payment rows show their own amount cells as they are.)
 */
export const hasLinkedAmount = (item: {
  amount: number | null | undefined
}): boolean =>
  item.amount !== null && item.amount !== undefined && item.amount !== 0

const CHANGE_KIND_KEYS: Record<string, string> = {
  PlanChange: 'planChange',
  AddAddon: 'addAddon'
}
const CANCEL_KIND_KEYS: Record<string, string> = {
  FreeGrace: 'freeGrace',
  EndOfTerm: 'endOfTerm',
  Immediate: 'immediate',
  MobileAddon: 'mobileAddon'
}

/** Translation key of a scheduled change kind; null = show the raw text. */
export const changeKindKey = (kind: string): string | null =>
  CHANGE_KIND_KEYS[kind] ?? null
/** Translation key of a cancellation kind; null = show the raw text. */
export const cancelKindKey = (kind: string): string | null =>
  CANCEL_KIND_KEYS[kind] ?? null
