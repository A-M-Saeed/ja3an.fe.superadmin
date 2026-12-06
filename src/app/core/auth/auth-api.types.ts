import type { Observable } from 'rxjs'

export interface LoginRequest {
  userName: string
  password: string
  rememberMe: boolean
  recaptchaToken: string
}

/**
 * The `value` of the shared `User/Login` response. The misspelled
 * `restautantDomain` and the restaurant-only fields are not modelled.
 */
export interface LoginValue {
  accessToken: string
  refreshToken: string
  expiresIn: number
  refreshExpiresIn: number
  userId: string
  name: string
  email: string
  imageUrl: string | null
  roles: string[]
  permissions: string[]
}

/** The `value` of `User/refreshToken`. */
export interface RefreshValue {
  accessToken: string
  refreshToken: string
}

/** Every method resolves with the unwrapped value and rejects with `ApiError`. */
export interface AuthApi {
  login(request: LoginRequest): Observable<LoginValue>
  refreshToken(refreshToken: string): Observable<RefreshValue>
  revokeToken(refreshToken: string): Observable<void>
}

/** The login failures the backend reports (HTTP 401, message is the code). */
export const LOGIN_FAILURE_CODES = [
  'LoginFailed',
  'AccountDisabled',
  'EmailNotVerified',
  'UserNotActive',
  'DashboardNotAllowed'
] as const
export type LoginFailureCode = (typeof LOGIN_FAILURE_CODES)[number]
