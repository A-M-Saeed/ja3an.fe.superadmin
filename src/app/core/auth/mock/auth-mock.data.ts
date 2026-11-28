import type { LoginValue } from '../auth-api.types'

/** Mock-only. Reached through the mock registry, never by production code. */

/** Marker that `scripts/verify-no-mocks.mjs` looks for in built bundles. */
export const MOCK_LOGIN = 'MOCK_LOGIN'

/** Every mock account email ends with this domain. */
export const MOCK_EMAIL_DOMAIN = '@mock.ja3an.test'

export interface MockAccount {
  /** Short name the login accepts as the user name (the email works too). */
  key: string
  id: string
  name: string
  roles: string[]
  permissions: string[]
}

const PLATFORM_PERMISSIONS = ['PlatformAdministration']

/** Three platform admins so takeover can be shown in one browser. */
export const MOCK_ADMINS: readonly MockAccount[] = [
  {
    key: 'admin-a',
    id: '11111111-1111-4111-8111-aaaaaaaaaaa1',
    name: 'Mock Admin A',
    roles: ['SystemOwner'],
    permissions: PLATFORM_PERMISSIONS
  },
  {
    key: 'admin-b',
    id: '22222222-2222-4222-8222-bbbbbbbbbbb2',
    name: 'Mock Admin B',
    roles: ['SystemAdmin'],
    permissions: PLATFORM_PERMISSIONS
  },
  {
    key: 'admin-c',
    id: '33333333-3333-4333-8333-ccccccccccc3',
    name: 'Mock Admin C',
    roles: ['SystemSupport'],
    permissions: PLATFORM_PERMISSIONS
  }
]

export const MOCK_CUSTOMER: MockAccount = {
  key: 'customer',
  id: '44444444-4444-4444-8444-ddddddddddd4',
  name: 'Mock Customer',
  roles: ['User'],
  permissions: []
}

export const MOCK_RESTAURANT_OWNER: MockAccount = {
  key: 'restaurant-owner',
  id: '55555555-5555-4555-8555-eeeeeeeeeee5',
  name: 'Mock Restaurant Owner',
  roles: ['RestaurantOwner'],
  permissions: ['SalesDashboard']
}

/** Holds a platform role next to a restaurant role: allowed in. */
export const MOCK_MULTI_ROLE: MockAccount = {
  key: 'multi-role',
  id: '66666666-6666-4666-8666-fffffffffff6',
  name: 'Mock Multi Role',
  roles: ['RestaurantOwner', 'SystemSupport'],
  permissions: ['SalesDashboard', ...PLATFORM_PERMISSIONS]
}

export const MOCK_ACCOUNTS: readonly MockAccount[] = [
  ...MOCK_ADMINS,
  MOCK_CUSTOMER,
  MOCK_RESTAURANT_OWNER,
  MOCK_MULTI_ROLE
]

/** User names that make the mock login fail with the given code (HTTP 401). */
export const MOCK_FAILURE_ACCOUNTS: Readonly<Record<string, string>> = {
  disabled: 'AccountDisabled',
  unverified: 'EmailNotVerified',
  inactive: 'UserNotActive',
  'not-allowed': 'DashboardNotAllowed'
}

export function mockEmail(account: MockAccount): string {
  return account.key + MOCK_EMAIL_DOMAIN
}

/** Finds an account by id. */
export function mockAccountById(id: string): MockAccount | undefined {
  return MOCK_ACCOUNTS.find((a) => a.id === id)
}

/**
 * Finds an account by user name: the short key or the full mock email. An
 * empty user name means admin A.
 */
export function mockAccountByUserName(
  userName: string
): MockAccount | undefined {
  const name = userName.trim().toLowerCase()
  if (name === '') return MOCK_ADMINS[0]
  const key = name.endsWith(MOCK_EMAIL_DOMAIN)
    ? name.slice(0, -MOCK_EMAIL_DOMAIN.length)
    : name
  return MOCK_ACCOUNTS.find((a) => a.key === key)
}

function base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const TEN_YEARS_S = 10 * 365 * 24 * 3600

/** A synthetic unsigned JWT: valid structure, long `exp`, claims `sub`, `name`. */
export function buildMockJwt(sub: string, name: string): string {
  const iat = Math.floor(Date.now() / 1000)
  const header = base64Url(JSON.stringify({ alg: 'none', typ: 'JWT' }))
  const payload = base64Url(
    JSON.stringify({ sub, name, iat, exp: iat + TEN_YEARS_S })
  )
  return `${header}.${payload}.mock-signature`
}

let refreshCounter = 0

/** A mock refresh token that carries its account id; each one is unique. */
export function buildMockRefreshToken(accountId: string): string {
  refreshCounter += 1
  return `mock-refresh.${accountId}.${Date.now()}.${refreshCounter}`
}

/** The account id inside a mock refresh token, or `null` for any other string. */
export function accountIdOfMockRefresh(token: string): string | null {
  const parts = token.split('.')
  return parts.length === 4 && parts[0] === 'mock-refresh' ? parts[1] : null
}

/**
 * A full login `value` whose token `sub` is the account id. This is the ONLY
 * source of the mock identity: used by the mock login and the mock admin
 * switch.
 */
export function buildMockSession(accountId: string): LoginValue {
  const account = mockAccountById(accountId) ?? MOCK_ADMINS[0]
  return {
    accessToken: buildMockJwt(account.id, account.name),
    refreshToken: buildMockRefreshToken(account.id),
    expiresIn: TEN_YEARS_S,
    refreshExpiresIn: TEN_YEARS_S,
    userId: account.id,
    name: account.name,
    email: mockEmail(account),
    imageUrl: null,
    roles: [...account.roles],
    permissions: [...account.permissions]
  }
}
