/** The names of a restaurant or branch; either can be missing. */
export interface NamedItem {
  nameAr?: string | null
  nameEn?: string | null
}

/**
 * Display name in the active language, falling back to the other language and
 * then to `fallback` (never an empty string when a fallback is given).
 */
export function displayName(
  item: NamedItem,
  lang: string,
  fallback = ''
): string {
  const ar = item.nameAr?.trim() || ''
  const en = item.nameEn?.trim() || ''
  return (lang === 'ar' ? ar || en : en || ar) || fallback
}
