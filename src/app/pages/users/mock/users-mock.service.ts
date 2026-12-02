import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import {
  assertValidRange,
  assertValidSignedUpRange
} from '@core/mocks/mock-range'
import { fail } from '@core/mocks/mock-responses'
import {
  SeedRestaurant,
  findSeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { normalizeArabic } from '@core/restaurant-options/arabic-normalize'
import { addDays } from '@core/time/cairo-time'
import {
  PlanSummary,
  SignUpGranularity,
  SignUpPoint,
  SignUpSeries,
  USER_PLANS,
  USER_TYPES,
  UserPlan,
  UserRow,
  UsersApi,
  UsersPage,
  UsersQuery,
  UsersSummary
} from '../users-api.types'
import {
  granularityFor,
  weekStart
} from '../../revenue/mock/revenue-mock.service'
import {
  MockUser,
  planAsOf,
  signUpDay,
  signUpInstant,
  signUpMs,
  usersSeed
} from './users-mock.data'

/**
 * About how long the slow paths take (`Users/PlanSummary` and `Users/Search`
 * with `plan`). Applied only when `SA_MOCK_LATENCY` yields a non-zero delay,
 * so specs that provide zero latency (`provideZeroLatencyMocks`) never wait.
 */
export const PLAN_SUMMARY_DELAY_MS = 6000
export const MAX_Q_LENGTH = 100
export const MAX_PAGE_SIZE = 50

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function invalid(field: string): never {
  throw fail('SuperAdmin.Validation.Failed', 400, [
    { code: field, message: 'SuperAdmin.Validation.Failed' }
  ])
}

function monthStart(day: string): string {
  return day.slice(0, 8) + '01'
}

/** Bucket start of `day`, clamped to `from` (the last bucket needs no clamp). */
function bucketOf(
  day: string,
  granularity: SignUpGranularity,
  from: string
): string {
  const start =
    granularity === 'day'
      ? day
      : granularity === 'week'
        ? weekStart(day)
        : monthStart(day)
  return start < from ? from : start
}

/** Parsed and validated `Users/Search` filters. */
interface Filters {
  q: string
  userType?: string
  roles: string[]
  restaurantId?: string
  ownerId?: string
  plan?: UserPlan
  from?: string
  to?: string
  isBlocked?: boolean
  pageNumber: number
  pageSize: number
}

const has = (v: string | null | undefined): v is string =>
  v !== null && v !== undefined && v !== ''

/** The restaurants a user belongs to: an owner's own ones, a staff's one. */
export function restaurantsOf(u: MockUser): SeedRestaurant[] {
  if (u.ownedRestaurants.length > 0) return u.ownedRestaurants
  return u.restaurant ? [u.restaurant] : []
}

/**
 * Mock `Users/*`. Customers are only ever a count; no user row is a
 * customer. Paid/free comes from the user's RESTAURANT (seed `isPaid`).
 */
@Injectable({ providedIn: 'root' })
export class UsersMockService implements UsersApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getSummary(from: string, to: string): Observable<UsersSummary> {
    return respond(() => {
      mockGuard('dashboard', 'Users.getSummary')
      assertValidRange(from, to)
      const seed = usersSeed()
      let customerAccounts = 0
      for (const n of seed.customerAccountsByRestaurant.values()) {
        customerAccounts += n
      }
      const count = (type: string): number =>
        seed.users.filter((u) => u.userType === type).length
      return {
        from,
        to,
        counts: {
          customerAccounts,
          restaurantOwners: count('RestaurantOwner'),
          restaurantStaff: count('RestaurantStaff'),
          platformUsers: count('PlatformUser')
        },
        newSignUps: this.signUpsByDay(from, to).total
      }
    }, this.latency)
  }

  getSignUps(from: string, to: string): Observable<SignUpSeries> {
    return respond(() => {
      mockGuard('dashboard', 'Users.getSignUps')
      assertValidRange(from, to)
      const granularity = granularityFor(from, to)
      const perDay = this.signUpsByDay(from, to).days
      // Zero-filled ascending buckets, first clamped to `from`.
      const buckets = new Map<string, number>()
      for (let day = from; day <= to; day = addDays(day, 1)) {
        const key = bucketOf(day, granularity, from)
        buckets.set(key, (buckets.get(key) ?? 0) + (perDay.get(day) ?? 0))
      }
      const points: SignUpPoint[] = [...buckets.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count }))
      return { granularity, points }
    }, this.latency)
  }

  getPlanSummary(): Observable<PlanSummary> {
    return respond(
      () => {
        mockGuard('planSummary', 'Users.getPlanSummary')
        let paid = 0
        let free = 0
        for (const u of usersSeed().users) {
          const owned = restaurantsOf(u)
          if (owned.length === 0) continue
          // Each user counts once; an owner is PAID if ANY restaurant is paid.
          if (owned.some((r) => r.isPaid)) paid++
          else free++
        }
        return {
          paidRestaurantUsers: paid,
          freeRestaurantUsers: free,
          asOf: planAsOf()
        }
      },
      () => this.slowLatency()
    )
  }

  search(query: UsersQuery): Observable<UsersPage> {
    return respond(
      () => {
        const f = this.parse(query)
        mockGuard(f.plan ? 'planSummary' : 'dashboard', 'Users.search')
        return this.run(f)
      },
      () => this.searchLatency(query)
    )
  }

  /** The base latency, or the slow-path delay when the base is not zero. */
  private slowLatency(): number {
    return this.latency() === 0 ? 0 : PLAN_SUMMARY_DELAY_MS
  }

  /** Slow only for a valid plan filter; a rejected query answers promptly. */
  private searchLatency(query: UsersQuery): number {
    try {
      const f = this.parse(query)
      return f.plan ? this.slowLatency() : this.latency()
    } catch {
      return this.latency()
    }
  }

  /** Sign-ups of all four groups per Cairo day in `[from, to]`. */
  private signUpsByDay(
    from: string,
    to: string
  ): { days: Map<string, number>; total: number } {
    const seed = usersSeed()
    const days = new Map<string, number>()
    let total = 0
    const bump = (day: string, n: number): void => {
      if (day < from || day > to || n === 0) return
      days.set(day, (days.get(day) ?? 0) + n)
      total += n
    }
    for (const u of seed.users) {
      const day = signUpDay(u, seed.today)
      // A null created date is never counted.
      if (day !== null) bump(day, 1)
    }
    for (const [day, n] of seed.customerSignUpsByDay) bump(day, n)
    return { days, total }
  }

  private parse(query: UsersQuery): Filters {
    const pageNumber = query.pageNumber ?? 1
    const pageSize = query.pageSize ?? 10
    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > MAX_PAGE_SIZE
    ) {
      throw fail('SuperAdmin.Paging.Invalid', 400)
    }
    const q = (query.q ?? '').trim()
    if (q.length > MAX_Q_LENGTH) invalid('q')
    const userType = query.userType as string | undefined
    if (
      has(userType) &&
      !(USER_TYPES as readonly string[]).includes(userType)
    ) {
      throw fail('SuperAdmin.Users.InvalidUserType', 400)
    }
    if (has(query.ownerId) && !GUID.test(query.ownerId)) invalid('ownerId')
    const plan = query.plan as string | undefined
    if (has(plan) && !(USER_PLANS as readonly string[]).includes(plan)) {
      invalid('plan')
    }
    if (has(query.restaurantId) && !GUID.test(query.restaurantId)) {
      invalid('restaurantId')
    }
    const from = query.signedUpFrom
    const to = query.signedUpTo
    if (has(from) !== has(to))
      invalid(has(from) ? 'signedUpTo' : 'signedUpFrom')
    assertValidSignedUpRange(from, to)
    return {
      q,
      userType: has(userType) ? userType : undefined,
      roles: query.roles ?? [],
      restaurantId: has(query.restaurantId) ? query.restaurantId : undefined,
      ownerId: has(query.ownerId) ? query.ownerId : undefined,
      plan: has(plan) ? (plan as UserPlan) : undefined,
      from: has(from) ? from : undefined,
      to: has(to) ? to : undefined,
      isBlocked: query.isBlocked,
      pageNumber,
      pageSize
    }
  }

  private run(f: Filters): UsersPage {
    if (f.restaurantId && !findSeedRestaurant(f.restaurantId)) {
      throw fail('Restaurant.NotFound', 404)
    }
    const seed = usersSeed()
    if (
      f.ownerId &&
      !seed.users.some(
        (u) => u.id === f.ownerId && u.userType === 'RestaurantOwner'
      )
    ) {
      throw fail('SuperAdmin.Users.NotFound', 404)
    }
    const needle = normalizeArabic(f.q)
    const matches = seed.users.filter((u) => {
      if (f.userType && u.userType !== f.userType) return false
      if (f.roles.length > 0 && !f.roles.some((r) => u.roles.includes(r))) {
        return false
      }
      // A restaurant or plan filter excludes platform users.
      const restaurants = restaurantsOf(u)
      if (f.restaurantId && !restaurants.some((r) => r.id === f.restaurantId)) {
        return false
      }
      if (f.ownerId && u.ownerId !== f.ownerId) return false
      if (f.plan) {
        // Owners (several restaurants) are PAID if ANY owned restaurant is
        // paid; FREE means none is paid. Same rule as getPlanSummary.
        const anyPaid = restaurants.some((r) => r.isPaid)
        if (restaurants.length === 0 || anyPaid !== (f.plan === 'paid')) {
          return false
        }
      }
      if (f.from && f.to) {
        const day = signUpDay(u, seed.today)
        if (day === null || day < f.from || day > f.to) return false
      }
      if (f.isBlocked !== undefined && u.isBlocked !== f.isBlocked) return false
      if (needle) {
        const hay = `${normalizeArabic(u.name ?? '')}\n${normalizeArabic(u.email ?? '')}`
        if (!hay.includes(needle)) return false
      }
      return true
    })
    // The fixed order: sign-up date descending, nulls last, then id.
    const ms = new Map(matches.map((u) => [u.id, signUpMs(u, seed.today)]))
    matches.sort((a, b) => {
      const x = ms.get(a.id) ?? null
      const y = ms.get(b.id) ?? null
      if (x !== y) {
        if (x === null) return 1
        if (y === null) return -1
        return y - x
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
    const start = (f.pageNumber - 1) * f.pageSize
    return {
      items: matches
        .slice(start, start + f.pageSize)
        .map((u) => this.toRow(u, seed.today)),
      pageNumber: f.pageNumber,
      pageSize: f.pageSize,
      totalCount: matches.length
    }
  }

  private toRow(u: MockUser, today: string): UserRow {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      roles: [...u.roles],
      restaurantId: u.restaurant?.id ?? null,
      restaurantNameAr: u.restaurant?.nameAr ?? null,
      restaurantNameEn: u.restaurant?.nameEn ?? null,
      signUpDate: signUpInstant(u, today),
      isBlocked: u.isBlocked,
      // Always set for owners; absent for staff and platform rows.
      ...(u.userType === 'RestaurantOwner'
        ? { restaurantCount: u.ownedRestaurants.length }
        : {})
    }
  }
}
