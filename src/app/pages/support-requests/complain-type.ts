/** Closed server enum (additive field `complainType`); never rendered raw. */
export const COMPLAIN_TYPES = ['suggestion', 'complaint', 'support'] as const
export type ComplainType = (typeof COMPLAIN_TYPES)[number]

/**
 * The i18n key of a complaint type. Unknown or missing values (a safety net:
 * the backend never sends them for new grants) give the neutral label, never
 * the raw server text.
 */
export function complainTypeKey(value: string | null | undefined): string {
  switch (value) {
    case 'suggestion':
      return 'SUPPORT.complainType.suggestion'
    case 'complaint':
      return 'SUPPORT.complainType.complaint'
    case 'support':
      return 'SUPPORT.complainType.support'
    default:
      return 'SUPPORT.complainType.unknown'
  }
}
