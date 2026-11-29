import type {
  GrantStatus,
  GrantTab,
  GrantTabCounts
} from './support-requests-api.types'

/**
 * Pure grant rules (no Angular). Table membership, order and tab counts are
 * decided by the server; the browser uses these only for the colour, the text
 * label and the time remaining between fetches. Every duration is an ABSOLUTE
 * number of hours on instants, so a Cairo daylight-saving change never moves
 * a boundary, and `now` always comes from `ServerClock`, never the viewer.
 */

export const HOUR_MS = 3_600_000
/** Under this much time left an open grant is urgent (red). */
export const URGENT_WINDOW_MS = 24 * HOUR_MS
/** Table 1 holds open grants created less than this long ago. */
export const TABLE_ONE_WINDOW_MS = 72 * HOUR_MS
/** `expiresAt = createdAt + VALIDITY_MS`. */
export const VALIDITY_MS = 168 * HOUR_MS

/** The fields the rules read; a list item and a detail both fit. */
export interface GrantTimes {
  id: string
  createdAt: string | number
  expiresAt: string | number
  status: GrantStatus
}

export type GrantTable = 'new' | 'all'
export type GrantColour = 'gray' | 'yellow' | 'green' | 'red'
/** The single class of a Table 2 member (never `all`). */
export type GrantClass = Exclude<GrantTab, 'all'>

const instantMs = (v: string | number): number =>
  typeof v === 'number' ? v : Date.parse(v)

const createdMs = (g: GrantTimes): number => instantMs(g.createdAt)
const expiresMs = (g: GrantTimes): number => instantMs(g.expiresAt)

const isOpenStatus = (s: GrantStatus): boolean =>
  s === 'New' || s === 'InProgress'

/** Not Done and `now >= expiresAt` (a wire `Expired` also counts). */
export function isExpired(grant: GrantTimes, now: number): boolean {
  if (grant.status === 'Done') return false
  return grant.status === 'Expired' || now >= expiresMs(grant)
}

/** `Done` stays `Done`; otherwise `Expired` from time, else the stored one. */
export function deriveStatus(grant: GrantTimes, now: number): GrantStatus {
  if (grant.status === 'Done') return 'Done'
  if (isExpired(grant, now)) return 'Expired'
  return grant.status
}

/** Milliseconds left before expiry, never negative. */
export function remaining(grant: GrantTimes, now: number): number {
  return Math.max(0, expiresMs(grant) - now)
}

/** New or InProgress, not expired, strictly under 24 h left. Done never. */
export function isUrgent(grant: GrantTimes, now: number): boolean {
  if (!isOpenStatus(grant.status) || isExpired(grant, now)) return false
  return expiresMs(grant) - now < URGENT_WINDOW_MS
}

/**
 * Table 1 (`new`): created strictly less than 72 h ago and New or InProgress;
 * otherwise Table 2 (`all`). Independent of the 7-day validity.
 */
export function tableOf(grant: GrantTimes, now: number): GrantTable {
  if (!isOpenStatus(grant.status)) return 'all'
  return now - createdMs(grant) < TABLE_ONE_WINDOW_MS ? 'new' : 'all'
}

/** Red (urgent or expired), gray, yellow, green. Done is never red. */
export function colourOf(grant: GrantTimes, now: number): GrantColour {
  const status = deriveStatus(grant, now)
  if (status === 'Done') return 'green'
  if (status === 'Expired' || isUrgent(grant, now)) return 'red'
  return status === 'New' ? 'gray' : 'yellow'
}

/** The class of a grant: done, expired, red, new (gray) or inProgress. */
export function tabOf(grant: GrantTimes, now: number): GrantClass {
  const status = deriveStatus(grant, now)
  if (status === 'Done') return 'done'
  if (status === 'Expired') return 'expired'
  if (isUrgent(grant, now)) return 'red'
  return status === 'New' ? 'new' : 'inProgress'
}

const GROUP_RANK: Record<GrantClass, number> = {
  red: 0,
  expired: 1,
  new: 2,
  inProgress: 3,
  done: 4
}

/**
 * Table 2 order: red (soonest expiry first), Expired, New, InProgress, Done;
 * inside the other groups and on ties newest first, then `id` ascending.
 */
export function compareForAllTable(
  a: GrantTimes,
  b: GrantTimes,
  now: number
): number {
  const ta = tabOf(a, now)
  const tb = tabOf(b, now)
  if (ta !== tb) return GROUP_RANK[ta] - GROUP_RANK[tb]
  if (ta === 'red') {
    const byExpiry = expiresMs(a) - expiresMs(b)
    if (byExpiry !== 0) return byExpiry
  }
  const byNewest = createdMs(b) - createdMs(a)
  if (byNewest !== 0) return byNewest
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** Tab counts over Table 2 members only (Table 1 grants are ignored). */
export function tabCounts(
  grants: readonly GrantTimes[],
  now: number
): GrantTabCounts {
  const counts: GrantTabCounts = {
    all: 0,
    red: 0,
    expired: 0,
    new: 0,
    inProgress: 0,
    done: 0
  }
  for (const g of grants) {
    if (tableOf(g, now) !== 'all') continue
    counts.all += 1
    counts[tabOf(g, now)] += 1
  }
  return counts
}
