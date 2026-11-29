import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { mockNow } from '@core/mocks/mock-clock'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { fail, instant } from '@core/mocks/mock-responses'
import { findSeedRestaurant } from '@core/mocks/seed/restaurants-seed'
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
  ChangesPage,
  GRANT_TABS,
  Grant,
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
  findStoredGrant,
  loadChanges,
  loadGrants
} from './grants-mock.data'

export const MAX_GRANTS_PAGE_SIZE = 50
export const DEFAULT_GRANTS_PAGE_SIZE = 20

function invalidField(field: string): never {
  throw fail('SuperAdmin.Validation.Failed', 400, [
    { code: field, message: 'SuperAdmin.Validation.Failed' }
  ])
}

function notImplemented(): never {
  throw new ApiError({
    status: 501,
    code: 'NotImplemented',
    message: 'not implemented'
  })
}

/** `Grants/New`, `All`, `{id}` and `{id}/Changes` of the mock. */
@Injectable({ providedIn: 'root' })
export class GrantsMockService implements GrantsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private readonly admin = inject(MockAdminService)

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
        invalidField('pageSize')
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

  /** Part B (FE-T228) replaces this placeholder. */
  start(id: string, version: number): Observable<Grant> {
    void id
    void version
    return respond(() => {
      mockGuard('grants', 'Grants.start')
      return notImplemented()
    }, this.latency)
  }

  /** Part B (FE-T229) replaces this placeholder. */
  takeOver(
    id: string,
    version: number,
    expectedHolderId: string
  ): Observable<Grant> {
    void id
    void version
    void expectedHolderId
    return respond(() => {
      mockGuard('grants', 'Grants.takeOver')
      return notImplemented()
    }, this.latency)
  }

  /** Part B (FE-T230) replaces this placeholder. */
  complete(id: string, version: number): Observable<Grant> {
    void id
    void version
    return respond(() => {
      mockGuard('grants', 'Grants.complete')
      return notImplemented()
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
        invalidField('pageNumber')
      }
      if (
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > CHANGES_PAGE_SIZE
      ) {
        invalidField('pageSize')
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
