import { MOCK_ADMINS, MockAccount } from '@core/auth/mock/auth-mock.data'
import { mockNow } from '@core/mocks/mock-clock'
import { mockStore } from '@core/mocks/mock-store'
import { LAPSED_RESTAURANT } from '@core/mocks/seed/restaurant-details-seed'
import {
  RESTAURANTS_SEED,
  SeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import {
  MOCK_GRANT_IDS,
  SEEDED_EXPIRING_NOTIFIED_GRANT_IDS
} from '@core/notifications/mock/notifications-mock.data'
import { VALIDITY_MS } from '../grant-rules'
import type {
  ChangeKind,
  ChangeTakeOver,
  GrantHolder
} from '../support-requests-api.types'

/** Mock-only. Reached through the mock registry, never by production code. */

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** The grant ids of the notification seed plus the ones only this seed uses. */
export const GRANT_IDS = {
  ...MOCK_GRANT_IDS,
  lapsedSubscription: 'a0000000-0000-4000-8000-000000000009',
  doneRecent: 'a0000000-0000-4000-8000-00000000000a',
  boundaryRed: 'a0000000-0000-4000-8000-00000000000b',
  boundaryLeavesTable: 'a0000000-0000-4000-8000-00000000000c',
  boundaryExpires: 'a0000000-0000-4000-8000-00000000000d'
} as const

/** Mock admins A, B and C (the takeover scenarios). */
export const MOCK_ADMIN_A: MockAccount = MOCK_ADMINS[0]
export const MOCK_ADMIN_B: MockAccount = MOCK_ADMINS[1]
export const MOCK_ADMIN_C: MockAccount = MOCK_ADMINS[2]

/** The `{id, name}` of a mock admin id, or `null` for an unknown id. */
export function mockHolderOf(adminId: string | null): GrantHolder | null {
  const admin = MOCK_ADMINS.find((a) => a.id === adminId)
  return admin ? { id: admin.id, name: admin.name } : null
}

/** A grant as the mock keeps it. Instants are epoch ms; Expired is derived. */
export interface StoredGrant {
  id: string
  number: number
  restaurantId: string
  message: string
  createdAtMs: number
  expiresAtMs: number
  /** Stored states only. */
  status: 'New' | 'InProgress' | 'Done'
  holder: GrantHolder | null
  startedAtMs: number | null
  completedAtMs: number | null
  version: number
  /** The "1 day left" notification was already created (sweeper, once). */
  expiringNotified: boolean
  /**
   * Seeded "held by someone else" request: the first TakeOver reports
   * `Grant.HolderChanged` once, then this flag is cleared.
   */
  holderChangedOnce: boolean
}

/** A change entry as the mock keeps it (no before/after values, ever). */
export interface StoredChange {
  id: string
  kind: ChangeKind
  area: string | null
  subArea: string | null
  action: string | null
  targetNameAr: string | null
  targetNameEn: string | null
  actor: GrantHolder
  atMs: number
  takeOver: ChangeTakeOver | null
}

const grantsStore = mockStore<StoredGrant[]>('grants')
const changesStore = mockStore<Record<string, StoredChange[]>>('grantChanges')

let changeCounter = 0

/** A fresh unique change entry id (GUID shaped). */
export function newChangeId(): string {
  changeCounter += 1
  const tail = (Date.now().toString(16) + changeCounter.toString(16))
    .padStart(12, '0')
    .slice(-12)
  return `c0000000-0000-4000-8000-${tail}`
}

function restaurantNamed(nameEn: string): SeedRestaurant {
  const r = RESTAURANTS_SEED.find((x) => x.nameEn === nameEn)
  if (!r) throw new Error(`grants seed: unknown restaurant ${nameEn}`)
  return r
}

interface SeedGrantSpec {
  id: string
  restaurant: string
  message: string
  ageMs: number
  status: StoredGrant['status']
  holder?: MockAccount
  /** Hours after creation the grant was started. */
  startedAfterMs?: number
  completedAfterMs?: number
  version: number
  holderChangedOnce?: boolean
}

/** One spec per seeded grant, in number order (numbers start at 1001). */
const SPECS: readonly SeedGrantSpec[] = [
  {
    id: GRANT_IDS.new2Hours,
    restaurant: 'Al Sham Restaurant',
    message: 'Please update the restaurant logo.',
    ageMs: 2 * HOUR,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.new2Days,
    restaurant: 'Cairo Kebab',
    message: 'نرجو تعديل ساعات العمل يوم الجمعة.',
    ageMs: 2.3 * DAY,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.urgent,
    restaurant: 'Nile Pizza',
    message: 'The call-center number is wrong, please fix it.',
    ageMs: 6.2 * DAY,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.new3Days,
    restaurant: 'Abu Ali Grill',
    message: 'نريد تغيير عنوان الفرع الرئيسي.',
    ageMs: 3.5 * DAY,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.inProgressA,
    restaurant: 'Falafel House',
    message: 'Turn off cash on delivery for now.',
    ageMs: 1.5 * DAY,
    status: 'InProgress',
    holder: MOCK_ADMIN_A,
    startedAfterMs: 2 * HOUR,
    version: 2
  },
  {
    id: GRANT_IDS.inProgressB,
    restaurant: 'Burger Lab',
    message: 'من فضلكم غيّروا اسم الفرع إلى "برجر لاب - المعادي".',
    ageMs: 3.2 * DAY,
    status: 'InProgress',
    holder: MOCK_ADMIN_B,
    startedAfterMs: 3 * HOUR,
    version: 2,
    holderChangedOnce: true
  },
  {
    id: GRANT_IDS.done,
    restaurant: 'Koshary Corner',
    message: 'Please review all branch working hours and fix them.',
    ageMs: 5 * DAY,
    status: 'Done',
    holder: MOCK_ADMIN_A,
    startedAfterMs: HOUR,
    completedAfterMs: 6 * HOUR,
    version: 3
  },
  {
    id: GRANT_IDS.expired,
    restaurant: 'Pasta Point',
    message: 'Update the social media links.',
    ageMs: 8.5 * DAY,
    status: 'InProgress',
    holder: MOCK_ADMIN_A,
    startedAfterMs: 4 * HOUR,
    version: 2
  },
  {
    id: GRANT_IDS.lapsedSubscription,
    restaurant: LAPSED_RESTAURANT,
    message: 'اشتراكنا انتهى لكن نحتاج تعديل وصف المطعم.',
    ageMs: DAY,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.doneRecent,
    restaurant: 'Giza Gyros',
    message: 'Rename the POS device in the main branch.',
    ageMs: DAY,
    status: 'Done',
    holder: MOCK_ADMIN_B,
    startedAfterMs: HOUR,
    completedAfterMs: 2 * HOUR,
    version: 3
  },
  {
    id: GRANT_IDS.boundaryRed,
    restaurant: 'Sushi Zen',
    message: 'Boundary demo: turns red in about 2 minutes.',
    ageMs: 6 * DAY - 2 * MINUTE,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.boundaryLeavesTable,
    restaurant: 'Taco Town',
    message: 'Boundary demo: leaves the New table in about 2 minutes.',
    ageMs: 3 * DAY - 2 * MINUTE,
    status: 'New',
    version: 1
  },
  {
    id: GRANT_IDS.boundaryExpires,
    restaurant: 'Zamalek Zest',
    message: 'Boundary demo: expires in about 2 minutes.',
    ageMs: 7 * DAY - 2 * MINUTE,
    status: 'New',
    version: 1
  }
]

/** Number of Change entries in the seeded done grant (more than one page). */
export const DONE_SEED_CHANGE_COUNT = 55

const CHANGE_SHAPES: readonly {
  area: string
  subArea: string | null
  action: string
  target: [string, string | null] | null
}[] = [
  { area: 'Basics', subArea: null, action: 'Updated', target: null },
  { area: 'Basics', subArea: 'Logo', action: 'Updated', target: null },
  { area: 'OrderingSettings', subArea: null, action: 'Updated', target: null },
  { area: 'Settings', subArea: null, action: 'Updated', target: null },
  {
    area: 'Branch',
    subArea: 'Info',
    action: 'Updated',
    target: ['Maadi branch', 'فرع المعادي']
  },
  {
    area: 'Branch',
    subArea: 'WorkingHours',
    action: 'Updated',
    target: ['Nasr City branch', 'فرع مدينة نصر']
  },
  {
    area: 'Branch',
    subArea: 'Location',
    action: 'Updated',
    target: ['Zamalek branch', 'فرع الزمالك']
  },
  {
    area: 'Branch',
    subArea: 'Delivery',
    action: 'Updated',
    target: ['Maadi branch', 'فرع المعادي']
  },
  { area: 'Device', subArea: null, action: 'Renamed', target: ['POS 1', null] }
]

function entry(
  kind: ChangeKind,
  actor: GrantHolder,
  atMs: number,
  extra: Partial<StoredChange> = {}
): StoredChange {
  return {
    id: newChangeId(),
    kind,
    area: null,
    subArea: null,
    action: null,
    targetNameAr: null,
    targetNameEn: null,
    actor,
    atMs,
    takeOver: null,
    ...extra
  }
}

function changeEntry(
  actor: GrantHolder,
  atMs: number,
  index: number
): StoredChange {
  const shape = CHANGE_SHAPES[index % CHANGE_SHAPES.length]
  return entry('Change', actor, atMs, {
    area: shape.area,
    subArea: shape.subArea,
    action: shape.action,
    targetNameEn: shape.target?.[0] ?? null,
    targetNameAr: shape.target?.[1] ?? null
  })
}

function buildChanges(g: StoredGrant): StoredChange[] {
  if (!g.holder || g.startedAtMs === null) return []
  const out: StoredChange[] = [entry('Start', g.holder, g.startedAtMs)]
  const count =
    g.id === GRANT_IDS.done
      ? DONE_SEED_CHANGE_COUNT
      : g.status === 'Done'
        ? 2
        : 1
  for (let i = 0; i < count; i++) {
    out.push(changeEntry(g.holder, g.startedAtMs + (i + 1) * 4 * MINUTE, i))
  }
  if (g.status === 'Done' && g.completedAtMs !== null) {
    out.push(entry('Complete', g.holder, g.completedAtMs))
  }
  return out
}

/** The seeded grants and changes, relative to `now`. */
export function buildGrantsSeed(now: number): {
  grants: StoredGrant[]
  changes: Record<string, StoredChange[]>
} {
  const grants: StoredGrant[] = []
  const changes: Record<string, StoredChange[]> = {}
  SPECS.forEach((spec, i) => {
    const createdAtMs = now - spec.ageMs
    const holder = spec.holder
      ? { id: spec.holder.id, name: spec.holder.name }
      : null
    const g: StoredGrant = {
      id: spec.id,
      number: 1001 + i,
      restaurantId: restaurantNamed(spec.restaurant).id,
      message: spec.message,
      createdAtMs,
      expiresAtMs: createdAtMs + VALIDITY_MS,
      status: spec.status,
      holder,
      startedAtMs:
        spec.startedAfterMs === undefined
          ? null
          : createdAtMs + spec.startedAfterMs,
      completedAtMs:
        spec.completedAfterMs === undefined
          ? null
          : createdAtMs + spec.completedAfterMs,
      version: spec.version,
      expiringNotified: SEEDED_EXPIRING_NOTIFIED_GRANT_IDS.includes(spec.id),
      holderChangedOnce: spec.holderChangedOnce === true
    }
    grants.push(g)
    changes[g.id] = buildChanges(g)
  })
  assertAtMostOneOpenGrantPerRestaurant(grants, now)
  return { grants, changes }
}

/** An open grant is New or InProgress and not yet expired. */
function isOpen(g: StoredGrant, now: number): boolean {
  return g.status !== 'Done' && now < g.expiresAtMs
}

/** The restaurant ids that currently have an open grant. */
export function openGrantRestaurantIds(
  grants: readonly StoredGrant[],
  now: number
): Set<string> {
  return new Set(
    grants.filter((g) => isOpen(g, now)).map((g) => g.restaurantId)
  )
}

/** FR-039: throws when a restaurant has more than one open grant. */
export function assertAtMostOneOpenGrantPerRestaurant(
  grants: readonly StoredGrant[],
  now: number
): void {
  const seen = new Set<string>()
  for (const g of grants) {
    if (!isOpen(g, now)) continue
    if (seen.has(g.restaurantId)) {
      throw new Error(`restaurant ${g.restaurantId} has two open grants`)
    }
    seen.add(g.restaurantId)
  }
}

/**
 * The restaurant the demo timer (and Part C) uses for a new request: an
 * active, non-failing restaurant with NO open grant, or `undefined`.
 */
export function pickRestaurantWithoutOpenGrant(
  grants: readonly StoredGrant[] = loadGrants(),
  now: number = mockNow()
): SeedRestaurant | undefined {
  const busy = openGrantRestaurantIds(grants, now)
  return RESTAURANTS_SEED.find(
    (r) => r.isActive && r.reserved !== 'failing' && !busy.has(r.id)
  )
}

function ensureSeeded(): void {
  if (grantsStore.get() !== null) return
  const seed = buildGrantsSeed(mockNow())
  grantsStore.set(seed.grants)
  changesStore.set(seed.changes)
}

/** Every stored grant (seeded on first access, persisted in `sa.mock.grants`). */
export function loadGrants(): StoredGrant[] {
  ensureSeeded()
  return grantsStore.get() ?? []
}

export function saveGrants(grants: readonly StoredGrant[]): void {
  grantsStore.set([...grants])
}

export function findStoredGrant(id: string): StoredGrant | undefined {
  return loadGrants().find((g) => g.id === id)
}

/** Stores one grant (replaces the row with the same id). */
export function saveGrant(grant: StoredGrant): void {
  saveGrants(loadGrants().map((g) => (g.id === grant.id ? grant : g)))
}

/** The change entries of a grant in insertion order (`sa.mock.grantChanges`). */
export function loadChanges(grantId: string): StoredChange[] {
  ensureSeeded()
  return changesStore.get()?.[grantId] ?? []
}

/** Appends one entry to the grant's changes and returns it. */
export function appendChange(
  grantId: string,
  change: Omit<StoredChange, 'id'>
): StoredChange {
  ensureSeeded()
  const stored: StoredChange = { id: newChangeId(), ...change }
  changesStore.update((all) => {
    const next = { ...(all ?? {}) }
    next[grantId] = [...(next[grantId] ?? []), stored]
    return next
  })
  return stored
}

/** The next grant number (the highest stored one plus one). */
export function nextGrantNumber(
  grants: readonly StoredGrant[] = loadGrants()
): number {
  return grants.reduce((max, g) => Math.max(max, g.number), 1000) + 1
}

let grantCounter = 0

/** A fresh unique grant id (GUID shaped, never a seeded one). */
export function newGrantId(): string {
  grantCounter += 1
  const tail = (Date.now().toString(16) + grantCounter.toString(16))
    .padStart(12, '0')
    .slice(-12)
  return `a1000000-0000-4000-8000-${tail}`
}

/**
 * Creates and stores a real New grant (FR-039 callers pass a restaurant with
 * no open grant). It starts at `version` 1, valid for 168 h from `now`.
 */
export function createNewGrant(
  restaurantId: string,
  message: string,
  now: number = mockNow()
): StoredGrant {
  const grants = loadGrants()
  const grant: StoredGrant = {
    id: newGrantId(),
    number: nextGrantNumber(grants),
    restaurantId,
    message,
    createdAtMs: now,
    expiresAtMs: now + VALIDITY_MS,
    status: 'New',
    holder: null,
    startedAtMs: null,
    completedAtMs: null,
    version: 1,
    expiringNotified: false,
    holderChangedOnce: false
  }
  saveGrants([...grants, grant])
  return grant
}
