import { HttpInterceptorFn } from '@angular/common/http'
import { inject } from '@angular/core'
import { AuthService } from '../../auth/auth.service'
import { apiUrl } from '../api-url'
import { isLoginUrl, isRefreshUrl, isRevokeUrl } from '../auth-urls'

/**
 * Adds the current bearer to API calls only (never to the Transloco asset
 * fetch or another origin, and not to login, refresh or revoke); sits inside
 * retry so every attempt re-reads it.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(apiUrl(''))) return next(req)
  if (isLoginUrl(req.url) || isRefreshUrl(req.url) || isRevokeUrl(req.url)) {
    return next(req)
  }
  const token = inject(AuthService).currentAccessToken()
  return token
    ? next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }))
    : next(req)
}
