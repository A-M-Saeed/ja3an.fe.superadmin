import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { mockNow } from '@core/mocks/mock-clock'
import { isForceStale, mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { fail, instant, unauthenticated } from '@core/mocks/mock-responses'
import { findSeedRestaurant } from '@core/mocks/seed/restaurants-seed'
import { NotificationsMockRealtime } from '@core/notifications/mock/notifications-mock-realtime'
import { NotificationsMockService } from '@core/notifications/mock/notifications-mock.service'
import { Router } from '@angular/router'
import {
  compareForAllTable,
  deriveStatus,
  isExpired,
  isUrgent,
  tabCounts,
  tableOf,
  tabOf
} from '../grant-rules'
import {
  CHANGES_PAGE_SIZE,
  ChangeEntry,
  ChangeKind,
  ChangesPage,
  GRANT_ERROR,
  GRANT_TABS,
  Grant,
  GrantHolder,
  GrantListItem,
  GrantPermissions,
  GrantsAllPage,
  GrantsAllQuery,
  GrantsApi,
  GrantsNew
} from '../support-requests-api.types'
import {
  StoredChange,
  StoredGrant,
  appendChange,
  findStoredGrant,
  loadChanges,
  loadGrants,
  mockHolderOf,
  saveGrant
} from './grants-mock.data'
import {
  notifyGrantsChanged,
  registerSimulateTakeover
} from './grants-mock.simulate-takeover'
import { applyTakeOver } from './grants-mock.takeover'

export const MAX_GRANTS_PAGE_SIZE = 50
export const DEFAULT_GRANTS_PAGE_SIZE = 20

/** One bad field: `error.code` is the property name (single-field shape). */
function invalidField(field: string): never {
  throw fail(field, 400, [
    { code: field, message: 'SuperAdmin.Validation.Failed' }
  ])
}

/** A failed call whose Result body carries `value.holder`. */
function holderConflict(
  code: string,
  holder: GrantHolder | null,
  status = 409
): ReturnType<typeof fail> {
  return fail(code, status, [], { holder: holder ? { ...holder } : null })
}

function changeOf(
  kind: ChangeKind,
  actor: GrantHolder,
  atMs: number
): Omit<StoredChange, 'id'> {
  return {
    kind,
    area: null,
    subArea: null,
    action: null,
    targetNameAr: null,
    targetNameEn: null,
    actor: { ...actor },
    atMs,
    takeOver: null
  }
}

/** `Grants/New`, `All`, `{id}` and `{id}/Changes` of the mock. */
@Injectable({ providedIn: 'root' })
export class GrantsMockService implements GrantsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private readonly admin = inject(MockAdminService)
  private readonly inbox = inject(NotificationsMockService)
  private readonly realtime = inject(NotificationsMockRealtime)

  constructor() {
    registerSimulateTakeover({
      currentAdminId: this.admin.currentAdminId,
      router: inject(Router),
      inbox: this.inbox,
      realtime: this.realtime
    })
    this.realtime.ping$.subscribe(() => notifyGrantsChanged())
  }

  /** The signed-in mock admin as `{id, name}`; 401 without a session. */
  private callerHolder(): GrantHolder {
    const id = this.admin.currentAdminId()
    if (!id) throw unauthenticated()
    return mockHolderOf(id) ?? { id, name: id }
  }

  getNew(): Observable<GrantsNew> {
    return respond(() => {
      mockGuard('grants', 'Grants.getNew')
      const now = mockNow()
      const items = loadGrants()
        .filter((g) => tableOf(this.times(g), now) === 'new')
        .sort(
          (a, b) =>
            b.createdAtMs - a.createdAtMs ||
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        )
        .map((g) => this.toItem(g, now))
      return { serverNow: instant(now), items }
    }, this.latency)
  }

  getAll(query: GrantsAllQuery): Observable<GrantsAllPage> {
    return respond(() => {
      mockGuard('grants', 'Grants.getAll')
      const pageNumber = query.pageNumber ?? 1
      if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw fail('SuperAdmin.Paging.Invalid', 400)
      }
      const pageSize = query.pageSize ?? DEFAULT_GRANTS_PAGE_SIZE
      if (
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > MAX_GRANTS_PAGE_SIZE
      ) {
        throw fail('SuperAdmin.Paging.Invalid', 400)
      }
      const tab = query.tab ?? 'all'
      if (!GRANT_TABS.includes(tab)) invalidField('tab')

      const now = mockNow()
      const grants = loadGrants()
      const table2 = grants
        .map((g) => ({ g, t: this.times(g) }))
        .filter(({ t }) => tableOf(t, now) === 'all')
      const matching = table2
        .filter(({ t }) => tab === 'all' || tabOf(t, now) === tab)
        .sort((a, b) => compareForAllTable(a.t, b.t, now))
      const start = (pageNumber - 1) * pageSize
      return {
        items: matching
          .slice(start, start + pageSize)
          .map(({ g }) => this.toItem(g, now)),
        pageNumber,
        pageSize,
        totalCount: matching.length,
        tabCounts: tabCounts(
          grants.map((g) => this.times(g)),
          now
        ),
        serverNow: instant(now)
      }
    }, this.latency)
  }

  getGrant(id: string): Observable<Grant> {
    return respond(() => {
      mockGuard('grants', 'Grants.getGrant')
      return this.toDetail(this.requireGrant(id), mockNow())
    }, this.latency)
  }

  start(id: string, version: number): Observable<Grant> {
    return respond(() => {
      mockGuard('grants', 'Grants.start')
      const caller = this.callerHolder()
      const g = this.requireGrant(id)
      const now = mockNow()
      if (g.status === 'Done') throw fail(GRANT_ERROR.alreadyDone, 409)
      if (isExpired(this.times(g), now)) throw fail(GRANT_ERROR.expired, 409)
      if (g.status === 'InProgress') {
        // Replay by the holder: the current detail, no entry, no version check.
        if (g.holder?.id === caller.id) return this.toDetail(g, now)
        throw holderConflict(GRANT_ERROR.alreadyStarted, g.holder)
      }
      if (g.version !== version || isForceStale()) {
        throw fail(GRANT_ERROR.staleVersion, 409)
      }
      const next: StoredGrant = {
        ...g,
        status: 'InProgress',
        holder: caller,
        startedAtMs: now,
        version: g.version + 1
      }
      saveGrant(next)
      appendChange(g.id, changeOf('Start', caller, now))
      notifyGrantsChanged()
      return this.toDetail(next, now)
    }, this.latency)
  }

  takeOver(
    id: string,
    version: number,
    expectedHolderId: string
  ): Observable<Grant> {
    return respond(() => {
      mockGuard('grants', 'Grants.takeOver')
      const caller = this.callerHolder()
      const g = this.requireGrant(id)
      const now = mockNow()
      if (isExpired(this.times(g), now)) throw fail(GRANT_ERROR.expired, 409)
      if (g.status !== 'InProgress') {
        throw fail(GRANT_ERROR.notInProgress, 409)
      }
      if (g.holder?.id === caller.id) {
        throw fail(GRANT_ERROR.alreadyHolder, 409)
      }
      if (g.holderChangedOnce) {
        // The seeded "held by someone else" request: report once, then work.
        saveGrant({ ...g, holderChangedOnce: false })
        throw holderConflict(GRANT_ERROR.holderChanged, g.holder)
      }
      if (g.holder?.id !== expectedHolderId) {
        throw holderConflict(GRANT_ERROR.holderChanged, g.holder)
      }
      if (g.version !== version || isForceStale()) {
        throw fail(GRANT_ERROR.staleVersion, 409)
      }
      const next = applyTakeOver(g, caller, now, this.inbox, this.realtime)
      notifyGrantsChanged()
      return this.toDetail(next, now)
    }, this.latency)
  }

  complete(id: string, version: number): Observable<Grant> {
    return respond(() => {
      mockGuard('grants', 'Grants.complete')
      const caller = this.callerHolder()
      const g = this.requireGrant(id)
      const now = mockNow()
      const isHolder = g.holder?.id === caller.id
      if (g.status === 'Done') {
        if (isHolder) return this.toDetail(g, now)
        throw holderConflict(GRANT_ERROR.notHolder, g.holder, 403)
      }
      if (isExpired(this.times(g), now)) throw fail(GRANT_ERROR.expired, 409)
      if (g.status === 'New') throw fail(GRANT_ERROR.notInProgress, 409)
      if (!isHolder) throw holderConflict(GRANT_ERROR.notHolder, g.holder, 403)
      if (g.version !== version || isForceStale()) {
        throw fail(GRANT_ERROR.staleVersion, 409)
      }
      const next: StoredGrant = {
        ...g,
        status: 'Done',
        completedAtMs: now,
        version: g.version + 1
      }
      saveGrant(next)
      appendChange(g.id, changeOf('Complete', caller, now))
      notifyGrantsChanged()
      return this.toDetail(next, now)
    }, this.latency)
  }

  getChanges(
    id: string,
    pageNumber = 1,
    pageSize = CHANGES_PAGE_SIZE
  ): Observable<ChangesPage> {
    return respond(() => {
      mockGuard('grants', 'Grants.getChanges')
      const grant = this.requireGrant(id)
      if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw fail('SuperAdmin.Paging.Invalid', 400)
      }
      if (
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > CHANGES_PAGE_SIZE
      ) {
        throw fail('SuperAdmin.Paging.Invalid', 400)
      }
      const sorted = [...loadChanges(id)].sort(
        (a, b) => a.atMs - b.atMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      )
      const start = (pageNumber - 1) * pageSize
      return {
        serverNow: instant(mockNow()),
        grantId: grant.id,
        number: grant.number,
        items: sorted.slice(start, start + pageSize).map(toChangeEntry),
        pageNumber,
        pageSize,
        totalCount: sorted.length
      }
    }, this.latency)
  }

  private requireGrant(id: string): StoredGrant {
    const grant = findStoredGrant(id)
    if (!grant) throw fail('Grant.NotFound', 404)
    return grant
  }

  private times(g: StoredGrant) {
    return {
      id: g.id,
      createdAt: g.createdAtMs,
      expiresAt: g.expiresAtMs,
      status: g.status
    }
  }

  private toItem(g: StoredGrant, now: number): GrantListItem {
    const t = this.times(g)
    const r = findSeedRestaurant(g.restaurantId)
    return {
      id: g.id,
      number: g.number,
      restaurantId: g.restaurantId,
      restaurantNameAr: r?.nameAr ?? null,
      restaurantNameEn: r?.nameEn ?? null,
      message: g.message,
      complainType: g.complainType,
      createdAt: instant(g.createdAtMs),
      expiresAt: instant(g.expiresAtMs),
      status: deriveStatus(t, now),
      isUrgent: isUrgent(t, now),
      holder: g.holder ? { ...g.holder } : null,
      version: g.version
    }
  }

  /** The detail the caller (the signed-in mock admin) is allowed to act on. */
  toDetail(g: StoredGrant, now: number): Grant {
    const item = this.toItem(g, now)
    const r = findSeedRestaurant(g.restaurantId)
    return {
      id: item.id,
      number: item.number,
      restaurant: {
        id: g.restaurantId,
        nameAr: r?.nameAr ?? null,
        nameEn: r?.nameEn ?? null
      },
      message: item.message,
      complainType: item.complainType,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt,
      status: item.status,
      isUrgent: item.isUrgent,
      holder: item.holder,
      startedAt: g.startedAtMs === null ? null : instant(g.startedAtMs),
      completedAt: g.completedAtMs === null ? null : instant(g.completedAtMs),
      version: item.version,
      permissions: this.permissionsFor(g, now),
      serverNow: instant(now)
    }
  }

  /** Per-caller permissions; all false for Done and Expired. */
  permissionsFor(g: StoredGrant, now: number): GrantPermissions {
    const none: GrantPermissions = {
      canStart: false,
      canContinue: false,
      canTakeOver: false,
      canComplete: false
    }
    if (g.status === 'Done' || isExpired(this.times(g), now)) return none
    const isHolder =
      g.holder !== null && g.holder.id === this.admin.currentAdminId()
    if (g.status === 'New') return { ...none, canStart: true }
    return {
      canStart: false,
      canContinue: isHolder,
      canComplete: isHolder,
      canTakeOver: !isHolder
    }
  }
}

function toChangeEntry(c: StoredChange): ChangeEntry {
  return {
    id: c.id,
    kind: c.kind,
    area: c.area,
    subArea: c.subArea,
    action: c.action,
    targetNameAr: c.targetNameAr,
    targetNameEn: c.targetNameEn,
    actor: { id: c.actor.id, name: c.actor.name },
    at: instant(c.atMs),
    takeOver: c.takeOver ? { ...c.takeOver } : null
  }
}
