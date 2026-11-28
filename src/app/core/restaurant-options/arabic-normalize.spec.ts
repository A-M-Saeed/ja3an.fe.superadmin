import { normalizeArabic } from './arabic-normalize'

// Vectors derived from the algorithm in contracts/superadmin-dashboards-api.md
// (the server helper must produce the same outputs).
const VECTORS: [string, string, string][] = [
  ['alef hamza above', 'أحمد', 'احمد'],
  ['alef hamza below', 'إبراهيم', 'ابراهيم'],
  ['alef madda', 'آمن', 'امن'],
  ['alef maqsura to ya', 'مصطفى', 'مصطفي'],
  ['ta marbuta to ha', 'مطعمة', 'مطعمه'],
  ['tashkeel', 'مُحَمَّد', 'محمد'],
  ['tatweel', 'مـــحمد', 'محمد'],
  ['whitespace', '  مطعم   النيل  ', 'مطعم النيل'],
  ['latin lowercase', '  Nile   CAFE ', 'nile cafe'],
  ['mixed', 'Cafة ألنيل', 'cafه النيل']
]

describe('normalizeArabic', () => {
  it.each(VECTORS)('%s', (_name, input, expected) => {
    expect(normalizeArabic(input)).toBe(expected)
  })

  it('is idempotent', () => {
    for (const [, input] of VECTORS) {
      const once = normalizeArabic(input)
      expect(normalizeArabic(once)).toBe(once)
    }
  })

  it('returns an empty string for blank input', () => {
    expect(normalizeArabic('   ')).toBe('')
  })
})
