/** Replaces `mock-registry.ts` in the dev and production builds: no mock code. */
import type { Injector } from '@angular/core'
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

export async function installMockDevTools(): Promise<void> {
  // intentionally empty
}

export async function loadMockAdminSwitch(): Promise<unknown | null> {
  return null
}

export async function loadMockAuthApi(
  injector: Injector
): Promise<AuthApi | null> {
  void injector
  return null
}

export async function loadMockNotificationsApi(
  injector: Injector
): Promise<NotificationsApi | null> {
  void injector
  return null
}

export async function loadMockNotificationsRealtime(
  injector: Injector
): Promise<NotificationsRealtime | null> {
  void injector
  return null
}

export async function loadMockRevenueApi(
  injector: Injector
): Promise<RevenueApi | null> {
  void injector
  return null
}

export async function loadMockDataQualityApi(
  injector: Injector
): Promise<DataQualityApi | null> {
  void injector
  return null
}

export async function loadMockRestaurantsRevenueApi(
  injector: Injector
): Promise<RestaurantsRevenueApi | null> {
  void injector
  return null
}

export async function loadMockRestaurantOptionsApi(
  injector: Injector
): Promise<RestaurantOptionsApi | null> {
  void injector
  return null
}

export async function loadMockUsersApi(
  injector: Injector
): Promise<UsersApi | null> {
  void injector
  return null
}

export async function loadMockUserAccountsApi(
  injector: Injector
): Promise<UserAccountsApi | null> {
  void injector
  return null
}

export async function loadMockLookupsApi(
  injector: Injector
): Promise<LookupsApi | null> {
  void injector
  return null
}

export async function loadMockRestaurantsApi(
  injector: Injector
): Promise<RestaurantsApi | null> {
  void injector
  return null
}

export async function loadMockGrantsApi(
  injector: Injector
): Promise<GrantsApi | null> {
  void injector
  return null
}

export async function loadMockGrantEditApi(
  injector: Injector
): Promise<GrantEditApi | null> {
  void injector
  return null
}
