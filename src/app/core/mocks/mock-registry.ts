import { Injector, inject } from '@angular/core'
import type { AuthApi } from '../auth/auth-api.types'
import type { NotificationsApi } from '../notifications/notifications-api.types'
import type { NotificationsRealtime } from '../notifications/notifications-realtime'
import type { LookupsApi } from '../lookups/lookups-api.types'
import type { RestaurantOptionsApi } from '../restaurant-options/restaurant-options-api.types'
import type { DataQualityApi } from '../../pages/data-quality/data-quality-api.types'
import type { RevenueApi } from '../../pages/revenue/revenue-api.types'
import type { RestaurantsRevenueApi } from '../../pages/restaurants-revenue/restaurants-revenue-api.types'
import type { GrantEditApi } from '../../pages/restaurants/edit/grant-edit-api.types'
import type { RestaurantsApi } from '../../pages/restaurants/restaurants-api.types'
import type { GrantsApi } from '../../pages/support-requests/support-requests-api.types'
import type { UsersApi } from '../../pages/users/users-api.types'
import type { UserAccountsApi } from '../../pages/users/user-accounts-api.types'

/**
 * The only door to the mock dev tools and the mock auth service. Production
 * code reaches it from the header component, `app.config.ts` and the
 * `AUTH_API` token. The `dev` and `production` builds replace this file with
 * `mock-registry.noop.ts` (angular.json fileReplacements).
 */

/** Call from an app initializer (injection context), only when `environment.useMocks`. */
export async function installMockDevTools(): Promise<void> {
  const injector = inject(Injector)
  const { installMockDevTools: install } =
    await import('./dev/install-mock-dev-tools')
  install(injector)
}

/** Resolves the mock admin switch component class, or `null` when absent. */
export async function loadMockAdminSwitch(): Promise<unknown | null> {
  const { MockAdminSwitchComponent } =
    await import('./dev/mock-admin-switch/mock-admin-switch.component')
  return MockAdminSwitchComponent
}

/** Resolves the mock auth service, or `null` when mocks are not built in. */
export async function loadMockAuthApi(
  injector: Injector
): Promise<AuthApi | null> {
  const { AuthMockService } = await import('../auth/mock/auth-mock.service')
  return injector.get(AuthMockService)
}

/** Resolves the mock notifications service, or `null` when mocks are not built in. */
export async function loadMockNotificationsApi(
  injector: Injector
): Promise<NotificationsApi | null> {
  const { NotificationsMockService } =
    await import('../notifications/mock/notifications-mock.service')
  return injector.get(NotificationsMockService)
}

/** Resolves the mock realtime source, or `null` when mocks are not built in. */
export async function loadMockNotificationsRealtime(
  injector: Injector
): Promise<NotificationsRealtime | null> {
  const { NotificationsMockRealtime } =
    await import('../notifications/mock/notifications-mock-realtime')
  return injector.get(NotificationsMockRealtime)
}

/** Resolves the mock revenue service, or `null` when mocks are not built in. */
export async function loadMockRevenueApi(
  injector: Injector
): Promise<RevenueApi | null> {
  const { RevenueMockService } =
    await import('../../pages/revenue/mock/revenue-mock.service')
  return injector.get(RevenueMockService)
}

/** Resolves the mock data quality service, or `null` when mocks are not built in. */
export async function loadMockDataQualityApi(
  injector: Injector
): Promise<DataQualityApi | null> {
  const { DataQualityMockService } =
    await import('../../pages/data-quality/mock/data-quality-mock.service')
  return injector.get(DataQualityMockService)
}

/** Resolves the mock restaurants revenue service, or `null` when mocks are not built in. */
export async function loadMockRestaurantsRevenueApi(
  injector: Injector
): Promise<RestaurantsRevenueApi | null> {
  const { RestaurantsRevenueMockService } =
    await import('../../pages/restaurants-revenue/mock/restaurants-revenue-mock.service')
  return injector.get(RestaurantsRevenueMockService)
}

/** Resolves the mock restaurant options service, or `null` when mocks are not built in. */
export async function loadMockRestaurantOptionsApi(
  injector: Injector
): Promise<RestaurantOptionsApi | null> {
  const { RestaurantOptionsMockService } =
    await import('../restaurant-options/mock/restaurant-options-mock.service')
  return injector.get(RestaurantOptionsMockService)
}

/** Resolves the mock users service, or `null` when mocks are not built in. */
export async function loadMockUsersApi(
  injector: Injector
): Promise<UsersApi | null> {
  const { UsersMockService } =
    await import('../../pages/users/mock/users-mock.service')
  return injector.get(UsersMockService)
}

/** Resolves the mock user accounts service, or `null` when mocks are not built in. */
export async function loadMockUserAccountsApi(
  injector: Injector
): Promise<UserAccountsApi | null> {
  const { UserAccountsMockService } =
    await import('../../pages/users/mock/user-accounts-mock.service')
  return injector.get(UserAccountsMockService)
}

/** Resolves the mock lookups service, or `null` when mocks are not built in. */
export async function loadMockLookupsApi(
  injector: Injector
): Promise<LookupsApi | null> {
  const { LookupsMockService } =
    await import('../lookups/mock/lookups-mock.service')
  return injector.get(LookupsMockService)
}

/** Resolves the mock restaurants directory service, or `null` when mocks are not built in. */
export async function loadMockRestaurantsApi(
  injector: Injector
): Promise<RestaurantsApi | null> {
  const { RestaurantsMockService } =
    await import('../../pages/restaurants/mock/restaurants-mock.service')
  return injector.get(RestaurantsMockService)
}

/** Resolves the mock grants service, or `null` when mocks are not built in. */
export async function loadMockGrantsApi(
  injector: Injector
): Promise<GrantsApi | null> {
  const { GrantsMockService } =
    await import('../../pages/support-requests/mock/grants-mock.service')
  return injector.get(GrantsMockService)
}

/** Resolves the mock grant edit service, or `null` when mocks are not built in. */
export async function loadMockGrantEditApi(
  injector: Injector
): Promise<GrantEditApi | null> {
  const { GrantEditMockService } =
    await import('../../pages/restaurants/edit/mock/grant-edit-mock.service')
  return injector.get(GrantEditMockService)
}
