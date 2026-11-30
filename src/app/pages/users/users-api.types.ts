import { Observable } from 'rxjs'
import { Paged } from '@core/http/api-paging'

/** `GET SuperAdmin/Users/Summary`. `from` and `to` are Cairo `yyyy-MM-dd`. */
export interface UsersCounts {
  /** One account per restaurant, not distinct people. Never listed. */
  customerAccounts: number
  restaurantOwners: number
  restaurantStaff: number
  platformUsers: number
}

export interface UsersSummary {
  from: string
  to: string
  /** Current totals (point in time), blocked users included. */
  counts: UsersCounts
  /** Sign-ups of all four groups in the period (null sign-up dates excluded). */
  newSignUps: number
}

/** `GET SuperAdmin/Users/PlanSummary`: its own, slow, independent endpoint. */
export interface PlanSummary {
  paidRestaurantUsers: number
  freeRestaurantUsers: number
  /** Instant (with offset) the numbers were computed. */
  asOf: string
}

export type SignUpGranularity = 'day' | 'week' | 'month'

export interface SignUpPoint {
  /** Cairo bucket start (`yyyy-MM-dd`). */
  date: string
  count: number
}

export interface SignUpSeries {
  /** Chosen by the server; the client never sends it. */
  granularity: SignUpGranularity
  points: SignUpPoint[]
}

/** The ten role codes the filter ships. Other codes may still appear on rows. */
export const USER_ROLE_CODES = [
  'SystemOwner',
  'SystemAdmin',
  'SystemSupport',
  'RestaurantOwner',
  'RestaurantManager',
  'RestaurantHR',
  'RestaurantCashier',
  'RestaurantWaiter',
  'BranchManager',
  'BranchFloorSupervisor'
] as const
export type UserRoleCode = (typeof USER_ROLE_CODES)[number]

/** `Customer` is never a choice: customers are never listed. */
export const USER_TYPES = [
  'RestaurantOwner',
  'RestaurantStaff',
  'PlatformUser'
] as const
export type UserType = (typeof USER_TYPES)[number]

export const USER_PLANS = ['paid', 'free'] as const
export type UserPlan = (typeof USER_PLANS)[number]

/** One owner, staff member or platform user. Never a customer. */
export interface UserRow {
  id: string
  name?: string | null
  email?: string | null
  /** Role codes; unknown or legacy codes are shown raw. */
  roles: string[]
  /** `null` for platform users. */
  restaurantId?: string | null
  restaurantNameAr?: string | null
  restaurantNameEn?: string | null
  /** Instant with offset, or `null` when the user has no created date. */
  signUpDate?: string | null
  isBlocked: boolean
  /**
   * Owners only, additive: how many restaurants the owner owns (the
   * restaurant columns above describe the first one). Absent means 1.
   */
  restaurantCount?: number
}

/** Query of `GET SuperAdmin/Users/Search`. */
export interface UsersQuery {
  /** Trimmed, at most 100 characters; whitespace-only means no filter. */
  q?: string
  userType?: UserType
  /** A user matches when they hold any of the codes. */
  roles?: string[]
  restaurantId?: string
  /**
   * Additive (spec users-split): only the staff working under this owner's
   * restaurants. Combine with `userType=RestaurantStaff`.
   */
  ownerId?: string
  /** Slow path (long timeout, no automatic retry). */
  plan?: UserPlan
  /** Cairo date; both ends or none; `signedUpTo <= today`. */
  signedUpFrom?: string
  signedUpTo?: string
  isBlocked?: boolean
  /** >= 1. Always sent. */
  pageNumber: number
  /** 10, 20 or 50. Always sent. */
  pageSize: number
  /** API-only: the portal store never sets or sends these. */
  sortBy?: 'name' | 'signUpDate'
  sortDir?: 'asc' | 'desc'
}

export type UsersPage = Paged<UserRow>

/** Every method resolves to the already-unwrapped value. */
export interface UsersApi {
  getSummary(from: string, to: string): Observable<UsersSummary>
  /** No parameters, independent of the period. */
  getPlanSummary(): Observable<PlanSummary>
  getSignUps(from: string, to: string): Observable<SignUpSeries>
  search(query: UsersQuery): Observable<UsersPage>
}
