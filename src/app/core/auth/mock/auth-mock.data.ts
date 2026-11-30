import type { LoginValue } from '../auth-api.types'
import { MANAGE_PLATFORM_USERS } from '../user-admin-rules'

/** Mock-only. Reached through the mock registry, never by production code. */

/** Marker that `scripts/verify-no-mocks.mjs` looks for in built bundles. */
export const MOCK_LOGIN = 'MOCK_LOGIN'

/** Every mock account email ends with this domain. */
export const MOCK_EMAIL_DOMAIN = '@mock.ja3an.test'

export interface MockAccount {
  id: string
  /** Display name. */
  name: string
  /** Sign-in user name: the login matches it case-insensitively. */
  email: string
  /** Fixed password; the login matches it case-sensitively. */
  password: string
  roles: string[]
  permissions: string[]
}

/** A fixed account whose correct credentials end in a login failure. */
export interface MockFailureAccount {
  email: string
  password: string
  /** Failure code of the 401 `Result` (same codes as the real backend). */
  code: string
}

const PLATFORM_PERMISSIONS = ['PlatformAdministration']

/** Three platform admins so takeover can be shown in two browsers. */
export const MOCK_ADMINS: readonly MockAccount[] = [
  {
    id: '11111111-1111-4111-8111-aaaaaaaaaaa1',
    name: 'Admin One',
    email: 'admin.one' + MOCK_EMAIL_DOMAIN,
    password: 'AdminOne#2026',
    roles: ['SystemOwner'],
    permissions: [...PLATFORM_PERMISSIONS, MANAGE_PLATFORM_USERS]
  },
  {
    id: '22222222-2222-4222-8222-bbbbbbbbbbb2',
    name: 'Admin Two',
    email: 'admin.two' + MOCK_EMAIL_DOMAIN,
    password: 'AdminTwo#2026',
    roles: ['SystemAdmin'],
    permissions: PLATFORM_PERMISSIONS
  },
  {
    id: '33333333-3333-4333-8333-ccccccccccc3',
    name: 'Admin Three',
    email: 'admin.three' + MOCK_EMAIL_DOMAIN,
    password: 'AdminThree#2026',
    roles: ['SystemSupport'],
    permissions: PLATFORM_PERMISSIONS
  }
]

/** The one non-platform account: used to check the staff-only refusal. */
export const MOCK_RESTAURANT_OWNER: MockAccount = {
  id: '55555555-5555-4555-8555-eeeeeeeeeee5',
  name: 'Restaurant Owner',
  email: 'owner' + MOCK_EMAIL_DOMAIN,
  password: 'Owner#2026',
  roles: ['RestaurantOwner'],
  permissions: ['SalesDashboard']
}

export const MOCK_ACCOUNTS: readonly MockAccount[] = [
  ...MOCK_ADMINS,
  MOCK_RESTAURANT_OWNER
]

/** Accounts that fail to sign in with the right password, like the backend. */
export const MOCK_FAILURE_ACCOUNTS: readonly MockFailureAccount[] = [
  {
    email: 'disabled' + MOCK_EMAIL_DOMAIN,
    password: 'Disabled#2026',
    code: 'AccountDisabled'
  },
  {
    email: 'unverified' + MOCK_EMAIL_DOMAIN,
    password: 'Unverified#2026',
    code: 'EmailNotVerified'
  },
  {
    email: 'inactive' + MOCK_EMAIL_DOMAIN,
    password: 'Inactive#2026',
    code: 'UserNotActive'
  },
  {
    email: 'not-allowed' + MOCK_EMAIL_DOMAIN,
    password: 'NotAllowed#2026',
    code: 'DashboardNotAllowed'
  }
]

/** Finds an account by id. */
export function mockAccountById(id: string): MockAccount | undefined {
  return MOCK_ACCOUNTS.find((a) => a.id === id)
}

export type MockCredentialMatch =
  { kind: 'account'; account: MockAccount } | { kind: 'failure'; code: string }

/**
 * Matches the typed credentials against the account table: the email is
 * trimmed and case-insensitive, the password is exact. `undefined` means
 * unknown email or wrong password (the backend says `LoginFailed` for both).
 */
export function matchMockCredentials(
  userName: string,
  password: string
): MockCredentialMatch | undefined {
  const email = userName.trim().toLowerCase()
  const account = MOCK_ACCOUNTS.find(
    (a) => a.email === email && a.password === password
  )
  if (account) return { kind: 'account', account }
  const failure = MOCK_FAILURE_ACCOUNTS.find(
    (a) => a.email === email && a.password === password
  )
  return failure ? { kind: 'failure', code: failure.code } : undefined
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
    email: account.email,
    imageUrl: null,
    roles: [...account.roles],
    permissions: [...account.permissions]
  }
}
