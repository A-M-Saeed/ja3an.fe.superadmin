/**
 * Arabic search normaliser, the same algorithm as the backend helper
 * (data-model.md SalesSelection): remove tashkeel and tatweel, fold alef
 * variants to alef, alef maqsura to ya, ta marbuta to ha, collapse
 * whitespace, case-fold Latin.
 */
const TASHKEEL = /[ً-ٰٟۖ-ۭ]/g
const TATWEEL = /ـ/g
const ALEF_VARIANTS = /[أإآ]/g

export function normalizeArabic(text: string): string {
  return text
    .replace(TASHKEEL, '')
    .replace(TATWEEL, '')
    .replace(ALEF_VARIANTS, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}
