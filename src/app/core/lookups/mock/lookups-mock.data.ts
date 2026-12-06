import { LookupItem, Lookups } from '../lookups-api.types'

const item = (code: string, nameEn: string, nameAr: string): LookupItem => ({
  code,
  nameEn,
  nameAr
})

/** The 21 seeded cuisines, in SEED order (data-model.md Lookups seed values). */
export const CUISINES_SEED: readonly LookupItem[] = [
  item('EGYPTIAN', 'Egyptian', 'مصري'),
  item('AMERICAN', 'American', 'أمريكي'),
  item('ITALIAN', 'Italian', 'إيطالي'),
  item('FRENCH', 'French', 'فرنسي'),
  item('LEBANESE', 'Lebanese', 'لبناني'),
  item('SYRIAN', 'Syrian', 'سوري'),
  item('PALESTINIAN', 'Palestinian', 'فلسطيني'),
  item('JORDANIAN', 'Jordanian', 'أردني'),
  item('IRAQI', 'Iraqi', 'عراقي'),
  item('YEMENI_HADRAMI', 'Yemeni / Hadrami', 'يمني / حضرمي'),
  item('SAUDI', 'Saudi', 'سعودي'),
  item('TURKISH', 'Turkish', 'تركي'),
  item('GREEK', 'Greek', 'يوناني'),
  item('MOROCCAN', 'Moroccan', 'مغربي'),
  item('SUDANESE', 'Sudanese', 'سوداني'),
  item('CHINESE', 'Chinese', 'صيني'),
  item('JAPANESE', 'Japanese', 'ياباني'),
  item('KOREAN', 'Korean', 'كوري'),
  item('INDIAN', 'Indian', 'هندي'),
  item('THAI', 'Thai', 'تايلاندي'),
  item('MEXICAN', 'Mexican', 'مكسيكي')
]

/** The 4 price ranges, cheapest first. Codes are strings, never 1..4. */
export const PRICE_RANGES_SEED: readonly LookupItem[] = [
  item('$', 'Cheap', 'رخيص'),
  item('$$', 'Moderate', 'متوسط'),
  item('$$$', 'Expensive', 'غالي'),
  item('$$$$', 'Luxury', 'فاخر')
]

/** The 4 business types, in seed order (read-only in the portal). */
export const BUSINESS_TYPES_SEED: readonly LookupItem[] = [
  item('Restaurant', 'Restaurant', 'مطعم'),
  item('CloudKitchen', 'Cloud Kitchen', 'مطبخ سحابي'),
  item('Individual', 'Individual', 'فردي'),
  item('Cafe', 'Cafe', 'مقهى')
]

/** The response body of `SuperAdmin/Lookups`: ordering rules applied. */
export function buildLookupsBody(): Lookups {
  return {
    cuisines: [...CUISINES_SEED]
      .sort((a, b) => (a.nameEn < b.nameEn ? -1 : a.nameEn > b.nameEn ? 1 : 0))
      .map((c) => ({ ...c })),
    priceRanges: PRICE_RANGES_SEED.map((p) => ({ ...p })),
    businessTypes: BUSINESS_TYPES_SEED.map((b) => ({ ...b }))
  }
}
