import type { RestaurantOption } from './restaurant-options-api.types'
import { filterRestaurants, searchRestaurants } from './restaurant-search'

const opt = (
  id: string,
  nameEn: string | null,
  nameAr: string | null,
  extra: Partial<RestaurantOption> = {}
): RestaurantOption => ({
  id,
  nameEn,
  nameAr,
  isActive: true,
  currency: 'EGP',
  branchCount: 0,
  ...extra
})

const LIST: RestaurantOption[] = [
  opt('3', 'Cairo Kebab', 'كباب القاهرة'),
  opt('1', 'Al Sham', 'مطعم الشام'),
  opt('2', null, 'أبو علي'),
  opt('4', 'Old Diner', null, { isActive: false }),
  opt('5', 'Dollar Diner', 'مطعم الدولار', { currency: 'USD' }),
  opt('6', 'Riyadh Grill', 'مشويات الرياض', { currency: 'sar' })
]

describe('searchRestaurants', () => {
  it('matches English names case-insensitively (contains)', () => {
    expect(searchRestaurants(LIST, 'KEB').map((o) => o.id)).toEqual(['3'])
  })

  it('matches Arabic names through normalisation (alef variants)', () => {
    expect(searchRestaurants(LIST, 'ابو').map((o) => o.id)).toEqual(['2'])
    expect(searchRestaurants(LIST, 'أبو').map((o) => o.id)).toEqual(['2'])
  })

  it('returns nothing for no match and for a blank query', () => {
    expect(searchRestaurants(LIST, 'zzz')).toEqual([])
    expect(searchRestaurants(LIST, '')).toEqual([])
    expect(searchRestaurants(LIST, '   ')).toEqual([])
  })

  it('trims the query and searches from 1 character', () => {
    expect(searchRestaurants(LIST, '  sham  ').map((o) => o.id)).toEqual(['1'])
    expect(searchRestaurants(LIST, 'k').length).toBeGreaterThan(0)
  })

  it('includes inactive restaurants, flagged by isActive', () => {
    const r = searchRestaurants(LIST, 'old')
    expect(r).toHaveLength(1)
    expect(r[0].isActive).toBe(false)
  })

  it('restricts to the currency when given (compared upper-case)', () => {
    expect(
      searchRestaurants(LIST, 'diner', { currency: 'USD' }).map((o) => o.id)
    ).toEqual(['5'])
    expect(
      searchRestaurants(LIST, 'grill', { currency: 'SAR' }).map((o) => o.id)
    ).toEqual(['6'])
    expect(searchRestaurants(LIST, 'diner').map((o) => o.id)).toEqual([
      '5',
      '4'
    ])
  })

  it('caps at 10 suggestions by default and honours limit', () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      opt(String(100 + i), `Burger ${i}`, null)
    )
    expect(searchRestaurants(many, 'burger')).toHaveLength(10)
    expect(searchRestaurants(many, 'burger', { limit: 3 })).toHaveLength(3)
  })

  it('orders by name then id, deterministically', () => {
    const same = [opt('b', 'Twin', null), opt('a', 'Twin', null)]
    expect(searchRestaurants(same, 'twin').map((o) => o.id)).toEqual(['a', 'b'])
    expect(searchRestaurants(LIST, 'r').map((o) => o.id)).toEqual(
      searchRestaurants([...LIST].reverse(), 'r').map((o) => o.id)
    )
  })
})

describe('filterRestaurants', () => {
  it('keeps every restaurant for a blank text, sorted', () => {
    expect(filterRestaurants(LIST, '  ')).toHaveLength(LIST.length)
  })

  it('filters by contains-match on either name without a cap', () => {
    expect(filterRestaurants(LIST, 'مطعم').map((o) => o.id)).toEqual(['1', '5'])
  })
})

describe('language aware order', () => {
  const rows = [
    opt('1', 'Zed', 'أ'),
    opt('2', 'Abe', 'ب'),
    opt('3', 'Mid', null),
    opt('4', null, 'ج'),
    opt('0', 'Abe', 'ب')
  ]

  it('sorts by the English name in en, missing names last, then id', () => {
    expect(filterRestaurants(rows, '', 'en').map((o) => o.id)).toEqual([
      '0',
      '2',
      '3',
      '1',
      '4'
    ])
  })

  it('sorts by the Arabic name in ar, missing names last, then id', () => {
    expect(filterRestaurants(rows, '', 'ar').map((o) => o.id)).toEqual([
      '1',
      '0',
      '2',
      '4',
      '3'
    ])
  })

  it('orders suggestions by the active display name', () => {
    expect(
      searchRestaurants(rows, 'ب', { lang: 'ar' }).map((o) => o.id)
    ).toEqual(['0', '2'])
  })
})
