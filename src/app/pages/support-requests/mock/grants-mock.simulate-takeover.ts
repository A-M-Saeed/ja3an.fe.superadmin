import { Signal, computed, signal } from '@angular/core'
import { Router } from '@angular/router'
import { registerMockDevAction } from '@core/mocks/dev/mock-dev-actions'
import { mockNow } from '@core/mocks/mock-clock'
import type { NotificationsMockRealtime } from '@core/notifications/mock/notifications-mock-realtime'
import type { NotificationsMockService } from '@core/notifications/mock/notifications-mock.service'
import {
  MOCK_ADMIN_A,
  MOCK_ADMIN_C,
  StoredGrant,
  findStoredGrant,
  loadGrants,
  mockHolderOf
} from './grants-mock.data'
import { applyTakeOver } from './grants-mock.takeover'

/** Mock-only. Reached through the mock registry, never by production code. */

/** Id of the action in the mock admin switch (it lists it by this id). */
export const SIMULATE_TAKEOVER_ACTION_ID = 'simulate-takeover'

/** Bumped after every grant write so the action's `enabled` re-evaluates. */
const revision = signal(0)

/** Call after anything that changes who holds which grant. */
export function notifyGrantsChanged(): void {
  revision.update((n) => n + 1)
}

/** In-progress grants the admin holds that have not expired. */
function heldInProgress(adminId: string | null, now: number): StoredGrant[] {
  if (!adminId) return []
  return loadGrants().filter(
    (g) =>
      g.status === 'InProgress' &&
      g.holder?.id === adminId &&
      now < g.expiresAtMs
  )
}

/**
 * The grant the takeover applies to: the one open in the route when the
 * signed-in admin holds it, else the most recently started one.
 */
export function pickGrantToTakeOver(
  adminId: string | null,
  routeUrl: string,
  now: number = mockNow()
): StoredGrant | undefined {
  const held = heldInProgress(adminId, now)
  const routeId = /support-requests\/([^/?#]+)/.exec(routeUrl)?.[1]
  const open = routeId ? held.find((g) => g.id === routeId) : undefined
  if (open) return open
  return [...held].sort(
    (a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0)
  )[0]
}

/** Makes mock admin C the holder (A when the signed-in admin is C). */
export function simulateTakeover(
  grant: StoredGrant,
  signedInId: string,
  inbox: NotificationsMockService,
  realtime: NotificationsMockRealtime
): StoredGrant {
  const target = signedInId === MOCK_ADMIN_C.id ? MOCK_ADMIN_A : MOCK_ADMIN_C
  const fresh = findStoredGrant(grant.id) ?? grant
  const next = applyTakeOver(
    fresh,
    mockHolderOf(target.id) ?? { id: target.id, name: target.name },
    mockNow(),
    inbox,
    realtime
  )
  notifyGrantsChanged()
  return next
}

/** Registers "Simulate takeover by another admin" in the mock admin switch. */
export function registerSimulateTakeover(deps: {
  currentAdminId: Signal<string | null>
  router: Router
  inbox: NotificationsMockService
  realtime: NotificationsMockRealtime
}): void {
  const enabled = computed(() => {
    revision()
    return heldInProgress(deps.currentAdminId(), mockNow()).length > 0
  })
  registerMockDevAction({
    id: SIMULATE_TAKEOVER_ACTION_ID,
    label: 'Simulate takeover by another admin',
    hint: 'Start a support request first. The takeover applies to the request you are handling.',
    enabled,
    run: () => {
      const adminId = deps.currentAdminId()
      if (!adminId) return
      const grant = pickGrantToTakeOver(adminId, deps.router.url)
      if (grant) simulateTakeover(grant, adminId, deps.inbox, deps.realtime)
    }
  })
}
