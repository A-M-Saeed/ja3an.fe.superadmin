import { Observable } from 'rxjs'

/** One lookup row: `code` is the key sent and received (a string, never an id). */
export interface LookupItem {
  code: string
  nameAr: string
  nameEn: string
}

/** `SuperAdmin/Lookups`: read-only reference data (data-model.md Lookups). */
export interface Lookups {
  /** Sorted by `nameEn` ascending. */
  cuisines: LookupItem[]
  /** Cheapest first: `$`, `$$`, `$$$`, `$$$$`. */
  priceRanges: LookupItem[]
  /** Seed order; labelling only (never editable). */
  businessTypes: LookupItem[]
}

/**
 * Lookups domain. The ETag / 304 handling lives inside the implementations:
 * a repeat `getLookups()` resolves to the cached lists and the interface
 * exposes no "use cache" marker.
 */
export interface LookupsApi {
  getLookups(): Observable<Lookups>
}
