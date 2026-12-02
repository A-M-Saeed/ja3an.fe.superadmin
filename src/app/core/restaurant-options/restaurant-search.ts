import { normalizeArabic } from './arabic-normalize'
import { displayName } from './restaurant-name'
import type { RestaurantOption } from './restaurant-options-api.types'

export const DEFAULT_SUGGESTION_LIMIT = 10

export interface RestaurantSearchOptions {
  /** Restrict to this currency (compared upper-case); omit for all. */
  currency?: string
  /** Maximum suggestions, default 10. */
  limit?: number
  /** Active language: the name it sorts by (default `en`). */
  lang?: string
}

/** The name in the active language, if the restaurant has one. */
const ownName = (o: RestaurantOption, lang: string): string =>
  ((lang === 'ar' ? o.nameAr : o.nameEn) ?? '').trim()

const nameKey = (o: RestaurantOption, lang: string): string =>
  normalizeArabic(displayName(o, lang))

/**
 * Deterministic order: restaurants with a name in the active language first,
 * then the normalised display name, then id.
 */
function comparator(
  lang: string
): (a: RestaurantOption, b: RestaurantOption) => number {
  return (a, b) => {
    const ha = ownName(a, lang) !== ''
    const hb = ownName(b, lang) !== ''
    if (ha !== hb) return ha ? -1 : 1
    const ka = nameKey(a, lang)
    const kb = nameKey(b, lang)
    if (ka !== kb) return ka < kb ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  }
}

function matches(o: RestaurantOption, needle: string): boolean {
  return (
    normalizeArabic(o.nameAr ?? '').includes(needle) ||
    normalizeArabic(o.nameEn ?? '').includes(needle)
  )
}

const sameCurrency = (o: RestaurantOption, currency: string): boolean =>
  (o.currency ?? '').trim().toUpperCase() === currency.trim().toUpperCase()

/**
 * Client-side search over the `Options` list (FR-025). A blank query gives no
 * suggestions. Inactive restaurants are included (flagged by `isActive`).
 */
export function searchRestaurants(
  options: readonly RestaurantOption[],
  query: string,
  {
    currency,
    limit = DEFAULT_SUGGESTION_LIMIT,
    lang = 'en'
  }: RestaurantSearchOptions = {}
): RestaurantOption[] {
  const needle = normalizeArabic(query)
  if (!needle) return []
  return options
    .filter((o) => (currency ? sameCurrency(o, currency) : true))
    .filter((o) => matches(o, needle))
    .sort(comparator(lang))
    .slice(0, Math.max(0, limit))
}

/** The filter list: a blank text keeps every restaurant, no cap. */
export function filterRestaurants(
  options: readonly RestaurantOption[],
  text: string,
  lang = 'en'
): RestaurantOption[] {
  const needle = normalizeArabic(text)
  const rows = needle ? options.filter((o) => matches(o, needle)) : [...options]
  return rows.sort(comparator(lang))
}
