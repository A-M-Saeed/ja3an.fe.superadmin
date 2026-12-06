import { ApiError, toApiError } from '../http/api-error'

/** Code of the error `AuthService.login()` rejects with for a non-platform account. */
export const STAFF_ONLY_CODE = 'StaffOnly'

const LOGIN_ERROR_KEYS: Readonly<Record<string, string>> = {
  LoginFailed: 'AUTH.loginFailed',
  AccountDisabled: 'AUTH.accountDisabled',
  EmailNotVerified: 'AUTH.emailNotVerified',
  UserNotActive: 'AUTH.userNotActive',
  DashboardNotAllowed: 'AUTH.dashboardNotAllowed',
  [STAFF_ONLY_CODE]: 'AUTH.staffOnly',
  Network: 'AUTH.networkError'
}

export function staffOnlyError(): ApiError {
  return new ApiError({ status: 403, code: STAFF_ONLY_CODE })
}

/** The `AUTH.*` i18n key of a failed login. */
export function loginErrorKey(err: unknown): string {
  return LOGIN_ERROR_KEYS[toApiError(err).code] ?? 'AUTH.unknownError'
}
