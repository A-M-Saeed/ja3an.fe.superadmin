import {
  Basics,
  Branch,
  CurrentPlan,
  Device,
  DeliveryZone,
  RestaurantDetails,
  WORK_DAY_CODES,
  WorkDay
} from '@pages/restaurants/restaurant-details.types'
import { mockNow } from '../mock-clock'
import { createSeededRandom, SeededRandom } from '../seeded-random'
import {
  RESTAURANTS_SEED,
  SeedRestaurant,
  seedCurrency
} from './restaurants-seed'

/**
 * Mock-only details seed of every restaurant in `RESTAURANTS_SEED` (same ids,
 * same branch ids). Deterministic; instants are relative to `mockNow()`.
 *
 * Use `getRestaurantDetailsSeed(id)`: it returns a fresh deep copy (the mock
 * service may mutate it) or `undefined` for an unknown id (404
 * `Restaurant.NotFound`). "Failing Grill" has a normal record: the mock
 * service is the one that fails the call.
 *
 * Seeded cases:
 * - "Al Sham Restaurant": all six social links, branch 1 with mixed hours
 *   (24-hour TUE, closed FRI, overnight MON), a main zone plus one excluded
 *   area (its name is null), branch 2 with null latitude/longitude and null
 *   city, governorate and country names, a device with no name (the third
 *   one), the "Old KDS" device (inactive, `deactivatedAt` set);
 * - "Abu Ali Grill": its fourth branch is "Outside Box Branch" (coordinates
 *   are inside Egypt; the P6 edit mock rejects a location edit for it);
 * - "Maadi Mezze": cuisine `LEGACY_FUSION`, a code NOT in the Lookups list;
 * - "Old Cafe" (legacy): call-center `19999`, an `http://` social link and a
 *   one-character English name (`C`);
 * - "Closed Cafe": the lapsed plan (`currentPlan.isPaid` false) with null
 *   product names; every other
 *   free restaurant has `currentPlan` null (no subscription);
 * - "Empty Kitchen": no branches (the list mock derives `branchCount` from
 *   these details, so it reports 0 even though the shared seed says 1), no
 *   devices, menu counts 0.
 * `workSchedule` always has 7 rows `SAT..FRI` with string day codes only.
 */

export const LEGACY_CUISINE_CODE = 'LEGACY_FUSION'
export const LEGACY_CUISINE_RESTAURANT = 'Maadi Mezze'
export const MIXED_HOURS_RESTAURANT = 'Al Sham Restaurant'
export const OUTSIDE_BOX_BRANCH_NAME = 'Outside Box Branch'
export const OLD_KDS_NAME = 'Old KDS'
export const LAPSED_RESTAURANT = 'Closed Cafe'
export const LEGACY_CALL_CENTER = '19999'

/** The 21 cuisine codes of the Lookups seed (all valid, none unknown). */
const CUISINE_CODES = [
  'EGYPTIAN',
  'AMERICAN',
  'ITALIAN',
  'FRENCH',
  'LEBANESE',
  'SYRIAN',
  'PALESTINIAN',
  'JORDANIAN',
  'IRAQI',
  'YEMENI_HADRAMI',
  'SAUDI',
  'TURKISH',
  'GREEK',
  'MOROCCAN',
  'SUDANESE',
  'CHINESE',
  'JAPANESE',
  'KOREAN',
  'INDIAN',
  'THAI',
  'MEXICAN'
]
const PRICE_RANGES = ['$', '$$', '$$$', '$$$$']
const BUSINESS_TYPES = ['Restaurant', 'CloudKitchen', 'Individual', 'Cafe']

/** [cityEn, cityAr, lat, lng] per branch index (same order as the shared seed). */
const AREAS: [string, string, number, number][] = [
  ['Maadi', 'المعادي', 29.9602, 31.2569],
  ['Nasr City', 'مدينة نصر', 30.0511, 31.3656],
  ['Zamalek', 'الزمالك', 30.0626, 31.2197],
  ['Heliopolis', 'مصر الجديدة', 30.0914, 31.3225],
  ['Dokki', 'الدقي', 30.0384, 31.2118],
  ['Mohandessin', 'المهندسين', 30.0561, 31.2]
]

const DEVICE_MODELS: [string, string, string, string][] = [
  ['SM-T505', 'Android', '13', '2.4.1'],
  ['Lenovo M10', 'Android', '12', '2.4.0'],
  ['Windows PC', 'Windows', '11', '2.3.8']
]

const two = (n: number): string => String(n).padStart(2, '0')

/** Cairo-local instant string (`+02:00`) `daysAgo` days before the mock day. */
function instantDaysAgo(daysAgo: number, hour = 9, minute = 0): string {
  const base = new Date(mockNow() + 2 * 3_600_000)
  base.setUTCDate(base.getUTCDate() - daysAgo)
  const day = base.toISOString().slice(0, 10)
  return `${day}T${two(hour)}:${two(minute)}:00+02:00`
}

function recentInstant(minutesAgo: number): string {
  return new Date(mockNow() - minutesAgo * 60_000 + 2 * 3_600_000)
    .toISOString()
    .replace(/Z$/, '+02:00')
}

function guid(rng: SeededRandom): string {
  const hex = (n: number): string =>
    Array.from({ length: n }, () => rng.int(0, 15).toString(16)).join('')
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${rng.pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`
}

function standardWeek(from: string, to: string, fridayFrom: string): WorkDay[] {
  return WORK_DAY_CODES.map((day) => ({
    day,
    from: day === 'FRI' ? fridayFrom : from,
    to,
    is24Hours: false
  }))
}

/** Seven rows with one 24-hour day, one closed day and one overnight day. */
function mixedWeek(): WorkDay[] {
  return [
    { day: 'SAT', from: '10:00', to: '23:00', is24Hours: false },
    { day: 'SUN', from: '10:00', to: '23:00', is24Hours: false },
    { day: 'MON', from: '10:00', to: '02:00', is24Hours: false },
    { day: 'TUE', from: null, to: null, is24Hours: true },
    { day: 'WED', from: '10:00', to: '23:00', is24Hours: false },
    { day: 'THU', from: '10:00', to: '23:00', is24Hours: false },
    { day: 'FRI', from: null, to: null, is24Hours: false }
  ]
}

function around(
  lat: number,
  lng: number,
  dLat: number,
  dLng: number
): { latitude: number; longitude: number }[] {
  const r = (n: number): number => Math.round(n * 1e5) / 1e5
  return [
    { latitude: r(lat + dLat), longitude: r(lng - dLng) },
    { latitude: r(lat + dLat), longitude: r(lng + dLng) },
    { latitude: r(lat - dLat), longitude: r(lng + dLng) },
    { latitude: r(lat - dLat), longitude: r(lng - dLng) }
  ]
}

function zonesFor(
  rng: SeededRandom,
  name: string,
  lat: number,
  lng: number,
  withExcluded: boolean,
  /** The excluded area has no name (the name may be null). */
  unnamedExcluded = false
): DeliveryZone[] {
  const zones: DeliveryZone[] = [
    {
      id: guid(rng),
      name: `${name} main zone`,
      isExcluded: false,
      coordinates: around(lat, lng, 0.02, 0.025)
    }
  ]
  if (withExcluded) {
    zones.push({
      id: guid(rng),
      name: unnamedExcluded ? null : `${name} excluded area`,
      isExcluded: true,
      coordinates: around(lat + 0.005, lng + 0.005, 0.004, 0.005)
    })
  }
  return zones
}

function buildBranches(
  rng: SeededRandom,
  r: SeedRestaurant,
  restaurantIndex: number
): Branch[] {
  if (r.reserved === 'empty') return []
  const mixed = r.nameEn === MIXED_HOURS_RESTAURANT
  const outsideBox = r.nameEn === 'Abu Ali Grill'
  return r.branches.map((b, i) => {
    const [cityEn, cityAr, baseLat, baseLng] = AREAS[i % AREAS.length]
    const noLocation = mixed && i === 1
    const isOutside = outsideBox && i === 3
    const latitude = noLocation
      ? null
      : Math.round((baseLat + rng.float(-0.004, 0.004)) * 1e4) / 1e4
    const longitude = noLocation
      ? null
      : Math.round((baseLng + rng.float(-0.004, 0.004)) * 1e4) / 1e4
    const feeOn = mixed && i === 0 ? true : rng.next() < 0.6
    const workSchedule =
      mixed && i === 0
        ? mixedWeek()
        : standardWeek(
            rng.pick(['09:00', '10:00', '11:00']),
            rng.pick(['22:00', '23:00', '23:30']),
            '13:00'
          )
    const zones =
      latitude != null && longitude != null && i < 2
        ? zonesFor(rng, cityEn, latitude, longitude, mixed && i === 0, mixed)
        : []
    const streetNo = rng.int(1, 80)
    const road = rng.int(1, 20)
    // Keep the generator draw count unchanged so later seed values stay put.
    rng.int(1, 80)
    rng.int(1, 20)
    return {
      id: b.id,
      nameAr: isOutside ? 'فرع خارج الحدود' : b.nameAr,
      name: isOutside ? OUTSIDE_BOX_BRANCH_NAME : b.nameEn,
      address: `${streetNo} Road ${road}, ${cityEn}, Cairo`,
      addressAr: `${streetNo} شارع ${road}، ${cityAr}، القاهرة`,
      phoneNumber: `+20100${rng.int(1000000, 9999999)}`,
      alternativePhoneNumber:
        rng.next() < 0.3 ? `+20111${rng.int(1000000, 9999999)}` : null,
      cityName: noLocation ? null : cityEn,
      cityNameAr: noLocation ? null : cityAr,
      governerateName: noLocation ? null : 'Cairo',
      governerateNameAr: noLocation ? null : 'القاهرة',
      countryName: noLocation ? null : 'Egypt',
      countryNameAr: noLocation ? null : 'مصر',
      isMain: i === 0,
      isDisabled: false,
      isOnlineOrderingDisabled: restaurantIndex % 7 === 3 && i === 0,
      isPickupDisabled: restaurantIndex % 5 === 2 && i === 1,
      isDeliveryDisabled: restaurantIndex % 4 === 1 && i === 0,
      isBusy: restaurantIndex % 6 === 0 && i === 1,
      latitude,
      longitude,
      workSchedule,
      delivery: {
        enableDeliveryAmountService: feeOn,
        deliveryServiceAmount: feeOn ? rng.pick([10, 15, 20, 25, 30]) : 0,
        maximumDeliveryDistance:
          mixed && i === 0 ? 8000 : rng.pick([5000, 8000, 12000, 20000])
      },
      deliveryZones: zones
    }
  })
}

function buildDevices(
  rng: SeededRandom,
  r: SeedRestaurant,
  withOldKds: boolean
): Device[] {
  if (r.reserved === 'empty' || r.branches.length === 0) return []
  const devices: Device[] = []
  const count = Math.min(3, 1 + r.branches.length)
  for (let i = 0; i < count; i++) {
    const [model, os, osVersion, appVersion] = DEVICE_MODELS[i]
    const isPc = i === 2
    devices.push({
      id: guid(rng),
      name:
        i === 0
          ? 'Cashier 1'
          : i === 1
            ? 'Kitchen Display'
            : withOldKds
              ? null
              : 'Back Office PC',
      appType: i === 1 ? 'Kds' : 'Pos',
      deviceType: isPc ? 'Pc' : 'Mobile',
      model,
      os,
      osVersion,
      appVersion,
      lastSeenAt: recentInstant(rng.int(2, 600)),
      isActive: true,
      activatedAt: instantDaysAgo(rng.int(30, 300)),
      deactivatedAt: null
    })
  }
  if (withOldKds) {
    devices.push({
      id: guid(rng),
      name: OLD_KDS_NAME,
      appType: 'Kds',
      deviceType: 'Pc',
      model: 'Windows PC',
      os: 'Windows',
      osVersion: '10',
      appVersion: '2.1.0',
      lastSeenAt: instantDaysAgo(30, 17, 20),
      isActive: false,
      activatedAt: instantDaysAgo(200),
      deactivatedAt: instantDaysAgo(30, 17, 25)
    })
  }
  return devices
}

function slug(r: SeedRestaurant, index: number): string {
  const base = (r.nameEn ?? `restaurant${index}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
  return base || `restaurant${index}`
}

const LOGO_COLOURS = ['#52194f', '#ef6c33', '#1f7a5c', '#2a5db0', '#8a2b4d']

/** Deterministic local logo (initial on a colour) so mock mode never hits the network. */
export function mockLogoDataUri(name: string, index: number): string {
  const initial = (Array.from(name.trim())[0] ?? '?').toUpperCase()
  const colour = LOGO_COLOURS[index % LOGO_COLOURS.length]
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">` +
    `<rect width="96" height="96" rx="16" fill="${colour}"/>` +
    `<text x="48" y="48" text-anchor="middle" dominant-baseline="central" font-family="Arial,sans-serif" font-size="48" fill="#ffffff">${initial.replace(/[<>&"']/g, '?')}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function buildBasics(
  rng: SeededRandom,
  r: SeedRestaurant,
  index: number
): Basics {
  const s = slug(r, index)
  const legacy = r.reserved === 'legacy'
  const full = index % 2 === 0
  const hasLogo = index % 4 !== 3
  const payFirst = index % 5 === 1
  const cuisine =
    r.nameEn === LEGACY_CUISINE_RESTAURANT
      ? LEGACY_CUISINE_CODE
      : CUISINE_CODES[index % CUISINE_CODES.length]
  return {
    nameAr: r.nameAr,
    nameEn: legacy ? 'C' : r.nameEn,
    descriptionAr: r.nameAr ? `أشهى الأطباق من ${r.nameAr}` : null,
    descriptionEn: r.nameEn ? `Fresh dishes from ${r.nameEn}` : null,
    logoUrl: hasLogo
      ? mockLogoDataUri(r.nameEn || r.nameAr || '', index)
      : null,
    callCenterNumber: legacy
      ? LEGACY_CALL_CENTER
      : index % 3 === 2
        ? null
        : `2023${rng.int(1000000, 9999999)}`,
    facebook: legacy ? `http://facebook.com/${s}` : `https://facebook.com/${s}`,
    instagram:
      full || r.nameEn === MIXED_HOURS_RESTAURANT
        ? `https://instagram.com/${s}`
        : null,
    x: full ? `https://x.com/${s}` : null,
    youtube: full ? `https://youtube.com/@${s}` : null,
    snapchat: full ? `https://snapchat.com/add/${s}` : null,
    tiktok: full ? `https://tiktok.com/@${s}` : null,
    cuisine,
    priceRange: PRICE_RANGES[index % PRICE_RANGES.length],
    businessType: BUSINESS_TYPES[index % BUSINESS_TYPES.length],
    domain: index % 3 === 1 ? null : `${s}.com`,
    subdomain: index % 3 === 1 ? null : s,
    orderingSettings: {
      offersDelivery: index % 6 !== 5,
      offersPickup: index % 7 !== 6,
      paymentTiming: payFirst ? 'PayFirst' : 'PayLater',
      payFirstHoldMinutes: payFirst ? 45 : 30
    }
  }
}

function buildPlan(r: SeedRestaurant, index: number): CurrentPlan | null {
  if (r.isPaid) {
    return index % 3 === 0
      ? {
          productNameAr: 'جعان كونكت',
          productNameEn: 'Ja3an Connect',
          isPaid: true
        }
      : { productNameAr: 'جعان', productNameEn: 'Ja3an', isPaid: true }
  }
  if (r.nameEn === LAPSED_RESTAURANT) {
    return { productNameAr: null, productNameEn: null, isPaid: false }
  }
  return null
}

function build(r: SeedRestaurant, index: number): RestaurantDetails {
  const rng = createSeededRandom(777_000 + index * 7919)
  const empty = r.reserved === 'empty'
  return {
    id: r.id,
    isActive: r.isActive,
    basics: buildBasics(rng, r, index),
    settings: {
      currency: seedCurrency(r),
      enableTax: index % 4 !== 3,
      taxRatePercent: 14,
      enableOnlinePayment: index % 3 !== 2,
      enableCashOnDelivery: index % 5 !== 4,
      restaurantUnderConstruction: index % 11 === 10
    },
    branches: buildBranches(rng, r, index),
    currentPlan: buildPlan(r, index),
    menuCounts: empty
      ? { items: 0, categories: 0 }
      : { items: rng.int(12, 140), categories: rng.int(3, 14) },
    devices: buildDevices(rng, r, r.nameEn === MIXED_HOURS_RESTAURANT)
  }
}

/** A fresh details record for a seeded restaurant id, or `undefined`. */
export function getRestaurantDetailsSeed(
  id: string
): RestaurantDetails | undefined {
  const index = RESTAURANTS_SEED.findIndex((r) => r.id === id)
  return index < 0 ? undefined : build(RESTAURANTS_SEED[index], index)
}

/** Fresh details records for every seeded restaurant, in seed order. */
export function getAllRestaurantDetailsSeeds(): RestaurantDetails[] {
  return RESTAURANTS_SEED.map((r, i) => build(r, i))
}
