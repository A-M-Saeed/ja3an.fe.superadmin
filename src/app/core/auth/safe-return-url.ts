/** First path segments of the shell routes (nav items plus their nested paths). */
const KNOWN_ROUTES: readonly string[] = [
  'revenue',
  'data-quality',
  'restaurants-revenue',
  'restaurants-sales',
  'users',
  'restaurants',
  'support-requests'
]

export const DEFAULT_RETURN_URL = '/revenue'

const SCHEME = /^[a-z][a-z0-9+.-]*:/i

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i)
    if (c <= 0x1f || c === 0x7f) return true
  }
  return false
}

/**
 * Returns `url` only when it is an internal app path of a known route;
 * anything else (external, protocol-relative, `javascript:`, backslash,
 * unknown or empty) gives `/revenue` (FR-004).
 */
export function sanitizeReturnUrl(url: string | null | undefined): string {
  if (typeof url !== 'string' || url === '') return DEFAULT_RETURN_URL
  if (!url.startsWith('/') || url.startsWith('//')) return DEFAULT_RETURN_URL
  if (url.includes('\\') || SCHEME.test(url) || hasControlChar(url)) {
    return DEFAULT_RETURN_URL
  }
  const path = url.split(/[?#]/, 1)[0]
  const first = path.split('/')[1]
  return KNOWN_ROUTES.includes(first) ? url : DEFAULT_RETURN_URL
}
