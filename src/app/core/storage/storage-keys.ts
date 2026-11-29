/** localStorage keys. Every key is prefixed `sa_` (super admin). */
export const STORAGE_KEYS = {
  token: 'sa_token',
  refresh: 'sa_refresh',
  user: 'sa_user',
  lang: 'sa_lang',
  theme: 'sa_theme',
  refreshFailed: 'sa_refresh_failed',
  view: 'sa_view'
} as const

/** Web Lock name that serialises token refresh across browser tabs. */
export const TOKEN_REFRESH_LOCK_NAME = 'ja3an-superadmin-token-refresh'
