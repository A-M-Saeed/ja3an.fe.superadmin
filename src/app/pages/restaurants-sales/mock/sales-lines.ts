import { normalizeArabic } from '@core/restaurant-options/arabic-normalize'

/**
 * Mock-only line selection (FE-T141, data-model.md "Sales line selection").
 * The real server decides the drawn lines; the page renders `series` as
 * received. Pure, no Angular imports.
 */
export const MAX_DRAWN_RESTAURANTS = 4

/** What the selection rule needs to know about one restaurant. */
export interface SalesCandidate {
  id: string
  nameAr?: string | null
  nameEn?: string | null
  /** Sales over the whole period (scoped to the picked branches). */
  totalSales: number
  /** Net sales over the whole period; may be negative. */
  totalNetSales: number
}

export interface SalesLineSelection<T extends SalesCandidate> {
  /** Restaurants that get their own line, in drawing order. */
  drawn: T[]
  /** Restaurants behind the average line (zero-sales ones excluded). */
  averaged: T[]
}

const nameKey = (c: SalesCandidate): string =>
  normalizeArabic(c.nameEn || c.nameAr || '')

/** Net sales descending, then name ascending, then id ascending. */
export function compareByNetSales(
  a: SalesCandidate,
  b: SalesCandidate
): number {
  if (a.totalNetSales !== b.totalNetSales) {
    return b.totalNetSales - a.totalNetSales
  }
  const ka = nameKey(a)
  const kb = nameKey(b)
  if (ka !== kb) return ka < kb ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Picks the lines. `candidates` is the WHOLE selection (all restaurants of
 * the currency when `selectedCount` is 0; the selected ones otherwise).
 *
 * - 0 selected: top 4 by net sales among restaurants WITH sales, average of
 *   the other restaurants with sales; zero-sales ones appear nowhere;
 * - 1 selected: that restaurant, even with zero sales, no average;
 * - 2 to 4 selected: one line each (zero-sales included), no average;
 * - more than 4 selected: top 4 of the selection by net sales, average of
 *   the remaining selected restaurants that have sales.
 */
export function selectSalesLines<T extends SalesCandidate>(
  candidates: readonly T[],
  selectedCount: number
): SalesLineSelection<T> {
  const ranked = [...candidates].sort(compareByNetSales)
  if (selectedCount >= 1 && selectedCount <= MAX_DRAWN_RESTAURANTS) {
    return { drawn: ranked, averaged: [] }
  }
  const pool =
    selectedCount === 0 ? ranked.filter((c) => c.totalSales > 0) : ranked
  const drawn = pool.slice(0, MAX_DRAWN_RESTAURANTS)
  const averaged = pool
    .slice(MAX_DRAWN_RESTAURANTS)
    .filter((c) => c.totalSales > 0)
  return { drawn, averaged }
}
