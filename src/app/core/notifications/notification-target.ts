/** Where a click on a notification of an unknown or unsafe target lands. */
export const NOTIFICATION_FALLBACK_ROUTE = '/support-requests'

const PREFIX = 'superadmin:support-requests/'
const ID = /^[A-Za-z0-9_-]+$/

/**
 * Resolves a notification `actionLink` to an in-app route. Only
 * `superadmin:support-requests/{id}` is accepted (id of letters, digits,
 * `-` and `_`); any other scheme, `//`, backslash, `..` or control character
 * falls back to `/support-requests`.
 */
export function resolveNotificationTarget(
  actionLink: string | null | undefined
): string {
  if (typeof actionLink !== 'string' || !actionLink.startsWith(PREFIX)) {
    return NOTIFICATION_FALLBACK_ROUTE
  }
  const id = actionLink.slice(PREFIX.length)
  return ID.test(id) && id !== '..'
    ? `${NOTIFICATION_FALLBACK_ROUTE}/${id}`
    : NOTIFICATION_FALLBACK_ROUTE
}
