import { createSeededRandom } from '../seeded-random'

/**
 * Shared mock restaurant seed (P3 sales, P4 users, P5/P6 restaurants).
 * Mock-only. Deterministic: the same ids and flags on every load.
 *
 * Shape (stable, import it and extend it, never copy it):
 * - `id` / branch `id`: GUIDs; `nameAr` / `nameEn` are really `null` in
 *   some rows (Arabic-only, English-only);
 * - `currency`: EGP (default), absent for a restaurant without a Currency
 *   setting ("Delta Dates"; the backend invents no default, so it is null and
 *   belongs to no currency, see `seedCurrency`), USD ("Dollar Diner", "Liberty Burgers") or
 *   SAR; nothing is ever converted between currencies;
 * - `branches`: the branch list (`branchCount` = its length);
 * - `isPaid`: paid or free plan; `isActive`: false for inactive rows;
 * - `zeroSales`: the restaurant has no sales at all in any period;
 * - `reserved`: `'failing'` (calls naming it fail with 500), `'empty'`
 *   ("Empty Kitchen", no data) or `'legacy'` (legacy values, details are
 *   seeded by the restaurant details mock).
 */
export type SeedCurrency = 'EGP' | 'USD' | 'SAR'
export type SeedReserved = 'failing' | 'empty' | 'legacy'

export interface SeedBranch {
  id: string
  nameAr: string
  nameEn: string
}

export interface SeedRestaurant {
  id: string
  nameAr: string | null
  nameEn: string | null
  isActive: boolean
  /** Absent when the restaurant has no Currency setting (null: no default is invented). */
  currency?: SeedCurrency
  branches: SeedBranch[]
  isPaid: boolean
  zeroSales: boolean
  reserved?: SeedReserved
}

type Flag =
  'inactive' | 'free' | 'zero' | 'noCurrency' | SeedReserved | 'USD' | 'SAR'

/** [nameEn, nameAr, branch count, ...flags]; paid unless `free`. */
type Row = [string | null, string | null, number, ...Flag[]]

const ROWS: Row[] = [
  ['Al Sham Restaurant', 'مطعم الشام', 3],
  ['Cairo Kebab', 'كباب القاهرة', 2],
  ['Nile Pizza', 'بيتزا النيل', 0],
  ['Abu Ali Grill', 'مشويات أبو علي', 4],
  ['Koshary Corner', 'ركن الكشري', 0, 'free'],
  ['Falafel House', 'بيت الفلافل', 1],
  ['Burger Lab', null, 2],
  ['Pasta Point', null, 0, 'free'],
  ['Sushi Zen', null, 1],
  ['Taco Town', null, 0, 'free'],
  [null, 'حلويات الأميرة', 2],
  [null, 'مخبز الإيمان', 0, 'free'],
  [null, 'مطعم ليالي', 1],
  [null, 'مأكولات البحر', 3],
  ['Old Town Diner', 'مطعم المدينة القديمة', 1, 'inactive'],
  ['Closed Cafe', 'مقهى مغلق', 0, 'inactive', 'free'],
  ['Failing Grill', 'مشويات الأعطال', 2, 'failing'],
  ['Empty Kitchen', 'المطبخ الفارغ', 1, 'empty'],
  ['Old Cafe', 'قهوة', 1, 'legacy', 'free'],
  ['New Spot', 'المكان الجديد', 0, 'zero', 'free'],
  ['Quiet Corner', 'الركن الهادئ', 2, 'zero'],
  ['Dollar Diner', 'مطعم الدولار', 2, 'USD'],
  ['Liberty Burgers', 'برجر ليبرتي', 0, 'USD', 'free'],
  ['Riyadh Grill', 'مشويات الرياض', 3, 'SAR'],
  ['Desert Rose', 'وردة الصحراء', 1, 'SAR'],
  ['Jeddah Seafood', 'مأكولات جدة البحرية', 0, 'SAR', 'free'],
  ['Alexandria Fish', 'سمك الإسكندرية', 2],
  ['Luxor Lounge', 'صالة الأقصر', 1, 'free'],
  ['Delta Dates', 'تمور الدلتا', 0, 'noCurrency'],
  ['Giza Gyros', 'جيروس الجيزة', 2],
  ['Heliopolis Hummus', 'حمص مصر الجديدة', 1, 'free'],
  ['Zamalek Zest', 'زست الزمالك', 3],
  ['Maadi Mezze', 'مزة المعادي', 2],
  ['Aswan Shawarma', 'شاورما أسوان', 0, 'free'],
  ['Red Sea Rolls', 'رولز البحر الأحمر', 1],
  ['Sinai Sajj', 'صاج سيناء', 0],
  ['Tanta Tea House', 'بيت شاي طنطا', 1, 'free'],
  ['Mansoura Molokhia', 'ملوخية المنصورة', 2],
  ['Suez Sandwiches', 'سندوتشات السويس', 0, 'free'],
  ['Fayoum Feast', 'وليمة الفيوم', 1]
]

const AREAS: [string, string][] = [
  ['Maadi branch', 'فرع المعادي'],
  ['Nasr City branch', 'فرع مدينة نصر'],
  ['Zamalek branch', 'فرع الزمالك'],
  ['Heliopolis branch', 'فرع مصر الجديدة'],
  ['Dokki branch', 'فرع الدقي'],
  ['Mohandessin branch', 'فرع المهندسين']
]

function build(): SeedRestaurant[] {
  const rng = createSeededRandom(20261129)
  const guid = (): string => {
    const hex = (n: number): string =>
      Array.from({ length: n }, () => rng.int(0, 15).toString(16)).join('')
    return `${hex(8)}-${hex(4)}-4${hex(3)}-${rng.pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`
  }
  return ROWS.map(([nameEn, nameAr, branchCount, ...flags]) => {
    const reserved = flags.find(
      (f): f is SeedReserved =>
        f === 'failing' || f === 'empty' || f === 'legacy'
    )
    const currency: SeedCurrency | undefined = flags.includes('noCurrency')
      ? undefined
      : flags.includes('USD')
        ? 'USD'
        : flags.includes('SAR')
          ? 'SAR'
          : 'EGP'
    const row: SeedRestaurant = {
      id: guid(),
      nameAr,
      nameEn,
      isActive: !flags.includes('inactive'),
      branches: Array.from({ length: branchCount }, (_, i) => ({
        id: guid(),
        nameAr: AREAS[i % AREAS.length][1],
        nameEn: AREAS[i % AREAS.length][0]
      })),
      isPaid: !flags.includes('free'),
      zeroSales: flags.includes('zero') || reserved === 'empty'
    }
    if (currency) row.currency = currency
    if (reserved) row.reserved = reserved
    return row
  })
}

export const RESTAURANTS_SEED: readonly SeedRestaurant[] = build()

/** The restaurant without a Currency setting. */
export const NO_CURRENCY_NAME = 'Delta Dates'

/** The restaurant's currency; null without a Currency setting (no default). */
export function seedCurrency(r: SeedRestaurant): SeedCurrency | null {
  return r.currency ?? null
}

export const FAILING_GRILL_NAME = 'Failing Grill'
export const EMPTY_KITCHEN_NAME = 'Empty Kitchen'

export function findSeedRestaurant(id: string): SeedRestaurant | undefined {
  return RESTAURANTS_SEED.find((r) => r.id === id)
}
