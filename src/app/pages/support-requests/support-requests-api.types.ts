import { Observable } from 'rxjs'
import type { Paged } from '@core/http/api-paging'

/** Wire statuses. `Expired` is derived from time, never stored. */
export type GrantStatus = 'New' | 'InProgress' | 'Done' | 'Expired'

export interface GrantHolder {
  id: string
  name: string
}

/** What the caller may do; used only to show or hide buttons. */
export interface GrantPermissions {
  canStart: boolean
  canContinue: boolean
  canTakeOver: boolean
  canComplete: boolean
}

/**
 * Wire value of `complainType` (closed server enum). The field is optional and
 * typed as a plain string so an unknown or missing value still renders (the UI
 * shows a neutral label, see `complainTypeKey`).
 */
export type ComplainTypeWire = string | null

/** Fields shared by list items and the detail. */
interface GrantBase {
  id: string
  /** Human readable, sequential, never reused. */
  number: number
  /** The owner's plain text (up to 2000 chars). Never rendered as HTML. */
  message: string
  /** `suggestion` | `complaint` | `support`; tolerate anything else. */
  complainType?: ComplainTypeWire
  createdAt: string
  /** `createdAt + 168 h`. */
  expiresAt: string
  status: GrantStatus
  isUrgent: boolean
  holder: GrantHolder | null
  /** Compare-and-set token of Start, TakeOver and Complete. */
  version: number
}

/** A row of `Grants/New` and `Grants/All`: restaurant fields are flat. */
export interface GrantListItem extends GrantBase {
  restaurantId: string
  restaurantNameAr: string | null
  restaurantNameEn: string | null
}

export interface GrantRestaurant {
  id: string
  nameAr: string | null
  nameEn: string | null
}

/** `Grants/{id}` and the result of Start, TakeOver and Complete. */
export interface Grant extends GrantBase {
  restaurant: GrantRestaurant
  startedAt: string | null
  completedAt: string | null
  permissions: GrantPermissions
  serverNow: string
}

export interface GrantsNew {
  serverNow: string
  items: GrantListItem[]
}

export type GrantTab = 'all' | 'red' | 'expired' | 'new' | 'inProgress' | 'done'

export const GRANT_TABS: readonly GrantTab[] = [
  'all',
  'red',
  'expired',
  'new',
  'inProgress',
  'done'
]

export interface GrantTabCounts {
  all: number
  red: number
  expired: number
  new: number
  inProgress: number
  done: number
}

export interface GrantsAllPage extends Paged<GrantListItem> {
  tabCounts: GrantTabCounts
  serverNow: string
}

export interface GrantsAllQuery {
  /** Default `all`. */
  tab?: GrantTab
  /** Default 1. */
  pageNumber?: number
  /** 1..50, default 20. */
  pageSize?: number
}

export type ChangeKind = 'Change' | 'Start' | 'TakeOver' | 'Complete'

/** Known values; the backend may add more, so the fields stay plain strings. */
export const CHANGE_AREAS = [
  'Basics',
  'OrderingSettings',
  'Settings',
  'Branch',
  'Device'
] as const
export const CHANGE_SUB_AREAS = [
  'Logo',
  'Info',
  'WorkingHours',
  'Location',
  'Delivery'
] as const
export const CHANGE_ACTIONS = ['Updated', 'Renamed', 'Deactivated'] as const

export interface ChangeTakeOver {
  fromId: string
  fromName: string
  toId: string
  toName: string
}

/** One line of the changes list. No before/after values, ever. */
export interface ChangeEntry {
  id: string
  kind: ChangeKind
  /** Unknown values are allowed (generic label fallback). */
  area: string | null
  subArea: string | null
  action: string | null
  targetNameAr: string | null
  targetNameEn: string | null
  actor: GrantHolder
  at: string
  takeOver: ChangeTakeOver | null
}

/** The flat wrapper of `Grants/{id}/Changes`: ascending by `at`. */
export interface ChangesPage extends Paged<ChangeEntry> {
  serverNow: string
  grantId: string
  number: number
}

/** `Changes` page size: 1..50, default 50. */
export const CHANGES_PAGE_SIZE = 50

/** Failure codes of the grants endpoints (`ApiError.code`). */
export const GRANT_ERROR = {
  notFound: 'Grant.NotFound',
  targetNotFound: 'Grant.TargetNotFound',
  notHolder: 'Grant.NotHolder',
  alreadyStarted: 'Grant.AlreadyStarted',
  alreadyDone: 'Grant.AlreadyDone',
  expired: 'Grant.Expired',
  holderChanged: 'Grant.HolderChanged',
  alreadyHolder: 'Grant.AlreadyHolder',
  notInProgress: 'Grant.NotInProgress',
  staleVersion: 'Grant.StaleVersion',
  readOnlyField: 'Grant.ReadOnlyField'
} as const
export type GrantErrorCode = (typeof GRANT_ERROR)[keyof typeof GRANT_ERROR]

/**
 * Every endpoint resolves with the already unwrapped value and rejects with
 * `ApiError`. Start, TakeOver and Complete return the full grant detail.
 */
export interface GrantsApi {
  getNew(): Observable<GrantsNew>
  getAll(query: GrantsAllQuery): Observable<GrantsAllPage>
  getGrant(id: string): Observable<Grant>
  start(id: string, version: number): Observable<Grant>
  takeOver(
    id: string,
    version: number,
    expectedHolderId: string
  ): Observable<Grant>
  complete(id: string, version: number): Observable<Grant>
  getChanges(
    id: string,
    pageNumber?: number,
    pageSize?: number
  ): Observable<ChangesPage>
}
