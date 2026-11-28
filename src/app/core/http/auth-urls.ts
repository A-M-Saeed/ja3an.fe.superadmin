import { apiUrl } from './api-url'

function matches(url: string, path: string): boolean {
  return url.toLowerCase().includes(apiUrl(path).toLowerCase())
}

/** `User/Login`: a 401 here is a login failure, never an expired session. */
export function isLoginUrl(url: string): boolean {
  return matches(url, 'User/Login')
}

/** The calls that must not carry a bearer or trigger a refresh. */
export function isRefreshUrl(url: string): boolean {
  return matches(url, 'User/refreshToken')
}

export function isRevokeUrl(url: string): boolean {
  return matches(url, 'User/revokeToken')
}
