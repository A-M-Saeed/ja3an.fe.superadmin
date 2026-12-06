import { mockNow } from '@core/mocks/mock-clock'
import { mockToday } from '@core/mocks/mock-range'
import { createSeededRandom } from '@core/mocks/seeded-random'
import {
  RESTAURANTS_SEED,
  SeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { addDays } from '@core/time/cairo-time'
import { MOCK_ADMINS } from '@core/auth/mock/auth-mock.data'
import { UserType } from '../users-api.types'

/**
 * Mock users (FE-T165). About 300 users linked to the shared restaurant seed:
 * owners, staff and platform users. Customers are NEVER rows: they exist only
 * as one aggregate count per restaurant (plus dated sign-up counts for the
 * sign-ups figures). There is no phone, mobile, national id, PIN, last login
 * or usage time field anywhere.
 *
 * Deterministic: same ids, names and flags on every load; the sign-up dates
 * are relative to the mock clock (`mockNow()`), so they move with it.
 */
export interface MockUser {
  id: string
  name: string | null
  email: string | null
  roles: string[]
  userType: UserType
  /** `null` for platform users. For an owner: the first restaurant owned. */
  restaurant: SeedRestaurant | null
  /** Owners: every restaurant owned (an owner can own several). */
  ownedRestaurants: SeedRestaurant[]
  /** Staff: the owner of their restaurant; `null` for everyone else. */
  ownerId: string | null
  /** Days before today (Cairo) of the sign-up; `null` = no created date. */
  signUpDaysAgo: number | null
  /** Hour 06..20 (Cairo) of the sign-up. */
  signUpHour: number
  signUpMinute: number
  isBlocked: boolean
  /**
   * `false` = the user has no sign-in (Keycloak) account: ResetPassword is
   * 409 `NoIdentityAccount`. Absent = has one.
   */
  hasIdentityAccount?: boolean
}

export interface MockUsersSeed {
  users: MockUser[]
  /** Aggregate customer accounts per restaurant id. */
  customerAccountsByRestaurant: Map<string, number>
  /** Customer sign-ups per Cairo day (aggregate only). */
  customerSignUpsByDay: Map<string, number>
  /** The Cairo "today" this seed was built for. */
  today: string
}

/** The seeded sign-up window: 400 days before today, and today itself. */
export const USERS_SEED_DAYS = 400
export const USERS_SEED_TOTAL = 300
export const PLATFORM_USER_COUNT = 9
/** Every owner has at least this many staff under him. */
export const MIN_STAFF_PER_OWNER = 3
/** The owner who owns two restaurants, and the second restaurant's name. */
export const MULTI_RESTAURANT_OWNER_INDEX = 0
/** A FREE restaurant (Koshary Corner): the multi owner holds one paid, one free. */
export const SECOND_RESTAURANT_INDEX = 4

export const MULTI_ROLE_USER_NAME = 'Mona Hassan'
export const MULTI_ROLE_USER_ROLES = [
  'RestaurantManager',
  'RestaurantHR',
  'BranchManager'
]
export const HR_USER_NAME = 'Hana Soliman'
export const BLOCKED_USER_NAME = 'Karim Fouad'

const FIRST_EN = [
  'Ahmed',
  'Mohamed',
  'Omar',
  'Youssef',
  'Khaled',
  'Tarek',
  'Sara',
  'Laila',
  'Nour',
  'Dina',
  'Hossam',
  'Rania',
  'Amr',
  'Salma',
  'Mahmoud',
  'Yasmin'
]
const LAST_EN = [
  'Hassan',
  'Ali',
  'Mostafa',
  'Ibrahim',
  'Saleh',
  'Nasser',
  'Farouk',
  'Mansour',
  'Adel',
  'Zaki'
]
const NAMES_AR = [
  'أحمد حسن',
  'محمد علي',
  'عمر إبراهيم',
  'يوسف صالح',
  'خالد ناصر',
  'طارق فاروق',
  'سارة منصور',
  'ليلى عادل',
  'نور زكي',
  'دينا مصطفى',
  'حسام الدين',
  'رانيا أحمد',
  'عمرو سعيد',
  'سلمى كامل',
  'محمود شريف',
  'ياسمين فؤاد'
]

const STAFF_ROLE_SETS: string[][] = [
  ['RestaurantManager'],
  ['RestaurantCashier'],
  ['RestaurantWaiter'],
  ['BranchManager'],
  ['BranchFloorSupervisor'],
  ['RestaurantWaiter'],
  ['RestaurantCashier'],
  ['RestaurantHR'],
  ['RestaurantManager', 'BranchManager'],
  ['BranchManager', 'BranchFloorSupervisor']
]

/**
 * The platform users: the three mock admins (so the signed-in admin appears
 * in the list and the admin switch can act as each role) plus extras. Exactly
 * one SystemOwner (to show the last-owner rule).
 */
const EXTRA_PLATFORM_ROLES: string[][] = [
  ['SystemAdmin'],
  ['SystemAdmin'],
  ['SystemSupport'],
  ['SystemSupport'],
  ['SystemSupport'],
  ['SystemSupport']
]

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '')
}

function guidFactory(rng: ReturnType<typeof createSeededRandom>): () => string {
  const hex = (n: number): string =>
    Array.from({ length: n }, () => rng.int(0, 15).toString(16)).join('')
  return () =>
    `${hex(8)}-${hex(4)}-4${hex(3)}-${rng.pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`
}

function restaurantByName(nameEn: string): SeedRestaurant {
  const found = RESTAURANTS_SEED.find((r) => r.nameEn === nameEn)
  if (!found) throw new Error(`seed restaurant missing: ${nameEn}`)
  return found
}

type NewUser = Partial<MockUser> &
  Pick<MockUser, 'name' | 'roles' | 'userType' | 'restaurant'>

function build(today: string): MockUsersSeed {
  const rng = createSeededRandom(20261130)
  const guid = guidFactory(rng)
  const users: MockUser[] = []
  const daysAgo = (): number => rng.int(0, USERS_SEED_DAYS - 1)
  const emailDomain = (r: SeedRestaurant | null, i: number): string =>
    r
      ? `${slug(r.nameEn ?? `restaurant${i}`)}.example.com`
      : 'ja3an.example.com'

  /** `email: undefined` means "generate one"; `null` means really null. */
  const add = (partial: NewUser & { id?: string }): MockUser => {
    const index = users.length
    const generatedId = guid()
    const user: MockUser = {
      ownedRestaurants: [],
      ownerId: null,
      signUpDaysAgo: daysAgo(),
      signUpHour: rng.int(6, 20),
      signUpMinute: rng.int(0, 59),
      isBlocked: false,
      ...partial,
      id: partial.id ?? generatedId,
      email: partial.email ?? null
    }
    if (partial.email === undefined) {
      user.email = `${slug(user.name ?? `user${index}`)}${index}@${emailDomain(user.restaurant, index)}`
    }
    users.push(user)
    return user
  }

  // The fixed, hand-checkable users.
  const alSham = restaurantByName('Al Sham Restaurant')
  const cairoKebab = restaurantByName('Cairo Kebab')
  const nilePizza = restaurantByName('Nile Pizza')
  add({
    name: MULTI_ROLE_USER_NAME,
    email: 'mona@alsham.example.com',
    roles: [...MULTI_ROLE_USER_ROLES],
    userType: 'RestaurantStaff',
    restaurant: alSham,
    signUpDaysAgo: 9
  })
  add({
    name: HR_USER_NAME,
    email: 'hana@cairokebab.example.com',
    roles: ['RestaurantHR'],
    userType: 'RestaurantStaff',
    restaurant: cairoKebab,
    signUpDaysAgo: 14
  })
  add({
    name: BLOCKED_USER_NAME,
    email: 'karim@nilepizza.example.com',
    roles: ['RestaurantWaiter'],
    userType: 'RestaurantStaff',
    restaurant: nilePizza,
    signUpDaysAgo: 40,
    isBlocked: true
  })
  // Null fields, really null.
  add({
    name: null,
    email: 'no.name@alsham.example.com',
    roles: ['RestaurantCashier'],
    userType: 'RestaurantStaff',
    restaurant: alSham,
    signUpDaysAgo: 21
  })
  add({
    name: 'No Email Staff',
    email: null,
    hasIdentityAccount: false,
    roles: ['RestaurantWaiter'],
    userType: 'RestaurantStaff',
    restaurant: cairoKebab,
    signUpDaysAgo: 22
  })
  add({
    name: 'No Date Staff',
    roles: ['RestaurantManager'],
    userType: 'RestaurantStaff',
    restaurant: nilePizza,
    signUpDaysAgo: null
  })
  add({
    name: null,
    email: null,
    roles: ['RestaurantWaiter'],
    userType: 'RestaurantStaff',
    restaurant: alSham,
    signUpDaysAgo: null
  })
  // An old user still holding a removed legacy role code.
  add({
    name: 'Legacy Operator',
    roles: ['RestaurantOperation', 'RestaurantCashier'],
    userType: 'RestaurantStaff',
    restaurant: cairoKebab,
    signUpDaysAgo: 390
  })

  // One owner per restaurant (inactive restaurants included), except that the
  // owner of the first restaurant also owns the fourth.
  const ownerOf = new Map<string, MockUser>()
  RESTAURANTS_SEED.forEach((r, i) => {
    if (i === SECOND_RESTAURANT_INDEX) {
      const shared = ownerOf.get(
        RESTAURANTS_SEED[MULTI_RESTAURANT_OWNER_INDEX].id
      )
      if (shared) {
        shared.ownedRestaurants.push(r)
        ownerOf.set(r.id, shared)
        return
      }
    }
    const name =
      i % 3 === 0
        ? NAMES_AR[i % NAMES_AR.length]
        : `${FIRST_EN[i % FIRST_EN.length]} ${LAST_EN[(i * 3) % LAST_EN.length]}`
    const owner = add({
      name: i % 11 === 5 ? null : name,
      roles: ['RestaurantOwner'],
      userType: 'RestaurantOwner',
      restaurant: r,
      isBlocked: i % 17 === 4,
      // One owner without a sign-in account (empty identityProviderId).
      ...(i === 2 ? { hasIdentityAccount: false } : {})
    })
    owner.ownedRestaurants = [r]
    ownerOf.set(r.id, owner)
  })

  // Platform users (null restaurant): the mock admins first, then extras.
  const platform: {
    id?: string
    name: string
    email?: string
    roles: string[]
  }[] = [
    ...MOCK_ADMINS.map((a) => ({
      id: a.id,
      name: a.name,
      email: a.email,
      roles: [...a.roles]
    })),
    ...EXTRA_PLATFORM_ROLES.map((roles, i) => ({
      name: `${FIRST_EN[(i * 5) % FIRST_EN.length]} ${LAST_EN[(i * 7) % LAST_EN.length]}`,
      roles
    }))
  ]
  platform.slice(0, PLATFORM_USER_COUNT).forEach((p, i) => {
    add({
      id: p.id,
      name: p.name,
      email: p.email,
      roles: p.roles,
      userType: 'PlatformUser',
      restaurant: null,
      signUpDaysAgo: i === PLATFORM_USER_COUNT - 1 ? null : daysAgo()
    })
  })

  const addStaff = (r: SeedRestaurant): void => {
    const i = users.length
    const name =
      rng.next() < 0.4
        ? NAMES_AR[rng.int(0, NAMES_AR.length - 1)]
        : `${rng.pick(FIRST_EN)} ${rng.pick(LAST_EN)}`
    const roll = rng.next()
    add({
      name: roll < 0.04 ? null : name,
      email: roll > 0.96 ? null : undefined,
      roles: [...rng.pick(STAFF_ROLE_SETS)],
      userType: 'RestaurantStaff',
      restaurant: r,
      signUpDaysAgo: roll > 0.5 && roll < 0.53 ? null : daysAgo(),
      isBlocked: i % 13 === 0
    })
  }

  // Every owner gets at least three staff, counting the fixed ones above.
  for (const owner of new Set(ownerOf.values())) {
    const owned = new Set(owner.ownedRestaurants.map((r) => r.id))
    const have = (): number =>
      users.filter(
        (u) =>
          u.userType === 'RestaurantStaff' &&
          u.restaurant &&
          owned.has(u.restaurant.id)
      ).length
    while (have() < MIN_STAFF_PER_OWNER) addStaff(owner.ownedRestaurants[0])
  }

  // Staff fill the rest, spread over random restaurants.
  while (users.length < USERS_SEED_TOTAL) addStaff(rng.pick(RESTAURANTS_SEED))

  for (const u of users) {
    if (u.userType === 'RestaurantStaff' && u.restaurant) {
      u.ownerId = ownerOf.get(u.restaurant.id)?.id ?? null
    }
  }

  // Customers: aggregate only, per restaurant and per Cairo day.
  const customerAccountsByRestaurant = new Map<string, number>()
  const customerSignUpsByDay = new Map<string, number>()
  let windowTotal = 0
  for (let d = 0; d < USERS_SEED_DAYS; d++) {
    const n = rng.int(0, 7)
    customerSignUpsByDay.set(addDays(today, -d), n)
    windowTotal += n
  }
  // The window sign-ups are spread over the restaurants, plus older accounts.
  const share = Math.floor(windowTotal / RESTAURANTS_SEED.length)
  RESTAURANTS_SEED.forEach((r, i) => {
    const extra = i === 0 ? windowTotal % RESTAURANTS_SEED.length : 0
    customerAccountsByRestaurant.set(
      r.id,
      share + extra + (r.zeroSales ? 0 : rng.int(40, 600))
    )
  })
  return { users, customerAccountsByRestaurant, customerSignUpsByDay, today }
}

let cache: MockUsersSeed | null = null

/** The seed for the current mock "today" (rebuilt when the clock crosses a day). */
export function usersSeed(): MockUsersSeed {
  const today = mockToday()
  if (!cache || cache.today !== today) cache = build(today)
  return cache
}

/** Drops the cached seed (a role change rewrites it): specs call this. */
export function resetUsersSeed(): void {
  cache = null
}

/** Cairo `yyyy-MM-dd` of a user's sign-up, or `null`. */
export function signUpDay(user: MockUser, today: string): string | null {
  return user.signUpDaysAgo === null
    ? null
    : addDays(today, -user.signUpDaysAgo)
}

const two = (n: number): string => String(n).padStart(2, '0')

/** The sign-up instant (offset +02:00), or `null`. */
export function signUpInstant(user: MockUser, today: string): string | null {
  const day = signUpDay(user, today)
  return day === null
    ? null
    : `${day}T${two(user.signUpHour)}:${two(user.signUpMinute)}:00+02:00`
}

/** Milliseconds of the sign-up instant, or `null`. */
export function signUpMs(user: MockUser, today: string): number | null {
  const instant = signUpInstant(user, today)
  return instant === null ? null : Date.parse(instant)
}

/** The instant the plan numbers are "computed" (mock clock), offset +02:00. */
export function planAsOf(): string {
  const shifted = new Date(mockNow() + 2 * 3_600_000)
  return shifted.toISOString().replace(/Z$/, '+02:00')
}
