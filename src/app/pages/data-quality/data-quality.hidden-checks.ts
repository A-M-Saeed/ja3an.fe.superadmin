import type { DataQualityCode } from './data-quality-api.types'

/**
 * Checks the backend still returns but the page never shows, counts or opens
 * (their Items endpoint is never called). The one place to change what the
 * page shows.
 *
 * - `taxRateNot14`, `nonEgpOrEmptyCurrency`: REMOVED from the page for good.
 * - `taxMismatch`: TEMPORARILY HIDDEN until the product owner confirms it.
 *   To show it again delete the `'taxMismatch'` line below (its texts are
 *   kept in `DATA_QUALITY.checks.taxMismatch`).
 *
 * A code that is not in `DATA_QUALITY_CODES` (a newer backend) is ignored by
 * the mapper too.
 */
export const HIDDEN_CHECK_CODES: readonly DataQualityCode[] = [
  'taxMismatch',
  'taxRateNot14',
  'nonEgpOrEmptyCurrency'
]
