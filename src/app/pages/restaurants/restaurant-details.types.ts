/**
 * `GET SuperAdmin/Restaurants/{id}/Details`: a whitelist DTO. There is no
 * gallery, plan limit, dine-in, accepting-orders or scheduled-orders flag, and
 * never a credential, KYC, token, token hash, IP, MAC, `networkInfo`, script
 * content, raw payload, PIN or customer data.
 */
export interface RestaurantDetails {
  id: string
  isActive: boolean
  basics: Basics
  settings: Settings
  branches: Branch[]
  /** Null when the restaurant has no subscription (shown as Free). */
  currentPlan?: CurrentPlan | null
  menuCounts: MenuCounts
  devices: Device[]
}

export type PaymentTiming = 'PayLater' | 'PayFirst'

export interface OrderingSettings {
  offersDelivery: boolean
  offersPickup: boolean
  paymentTiming: PaymentTiming
  /** 5..240, default 30. */
  payFirstHoldMinutes: number
}

export interface Basics {
  nameAr?: string | null
  nameEn?: string | null
  descriptionAr?: string | null
  descriptionEn?: string | null
  /** Opaque absolute URL, never modified. One logo, no gallery. */
  logoUrl?: string | null
  /** As stored: may be a legacy value such as `19999`. */
  callCenterNumber?: string | null
  /** The six named social links (no WhatsApp, no Website). */
  facebook?: string | null
  instagram?: string | null
  x?: string | null
  youtube?: string | null
  snapchat?: string | null
  tiktok?: string | null
  /** Lookup code (labelled from Lookups; the raw code when unknown). */
  cuisine?: string | null
  /** `$`, `$$`, `$$$` or `$$$$`. */
  priceRange?: string | null
  /** `Restaurant`, `CloudKitchen`, `Individual` or `Cafe`; never editable. */
  businessType?: string | null
  /** Read-only, always. */
  domain?: string | null
  subdomain?: string | null
  orderingSettings: OrderingSettings
}

export interface Settings {
  /** Free string; null when the restaurant has none (no default). */
  currency: string | null
  enableTax: boolean
  /** Always 14, read-only. */
  taxRatePercent: number
  enableOnlinePayment: boolean
  enableCashOnDelivery: boolean
  restaurantUnderConstruction: boolean
}

export const WORK_DAY_CODES = [
  'SAT',
  'SUN',
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI'
] as const
export type WorkDayCode = (typeof WORK_DAY_CODES)[number]

/**
 * One day of `Branch.workSchedule`. The wire carries the string day code
 * only, never a GUID or a numeric day id (the backend maps them).
 * Closed = `from` and `to` null with `is24Hours` false; `is24Hours` true =
 * open all day (times null); overnight = `from` later than `to`.
 */
export interface WorkDay {
  day: WorkDayCode
  /** `HH:mm`, 24-hour, branch-local. */
  from?: string | null
  to?: string | null
  is24Hours: boolean
}

export interface BranchDelivery {
  enableDeliveryAmountService: boolean
  /** Restaurant currency; 0 when the fee is off. */
  deliveryServiceAmount: number
  /** Metres (open question; the portal shows kilometres). */
  maximumDeliveryDistance: number
}

export interface ZoneCoordinate {
  latitude: number
  longitude: number
}

/** View-only polygon; excluded areas are holes of the main zone. */
export interface DeliveryZone {
  id: string
  /** May be null: render a dash. */
  name: string | null
  isExcluded: boolean
  /** 3 or more vertices, closed implicitly. */
  coordinates: ZoneCoordinate[]
}

export interface Branch {
  id: string
  /** The name fields and the geography names may be null: render a dash. */
  nameAr: string | null
  name: string | null
  address?: string | null
  addressAr?: string | null
  phoneNumber?: string | null
  alternativePhoneNumber?: string | null
  cityName: string | null
  cityNameAr: string | null
  /** The contract's spelling. */
  governerateName: string | null
  governerateNameAr: string | null
  countryName: string | null
  countryNameAr: string | null
  isMain: boolean
  isDisabled: boolean
  isOnlineOrderingDisabled: boolean
  isPickupDisabled: boolean
  isDeliveryDisabled: boolean
  isBusy: boolean
  /** Null when never set. */
  latitude?: number | null
  longitude?: number | null
  /** Always 7 rows in the order SAT, SUN, MON, TUE, WED, THU, FRI. */
  workSchedule: WorkDay[]
  delivery: BranchDelivery
  deliveryZones: DeliveryZone[]
}

export interface CurrentPlan {
  /** May be null: render a dash. */
  productNameAr: string | null
  productNameEn: string | null
  isPaid: boolean
}

export interface MenuCounts {
  items: number
  categories: number
}

export type DeviceAppType = 'Pos' | 'Kds'
export type DeviceType = 'Mobile' | 'Pc'

export interface Device {
  id: string
  /** May be null (a device with no name): render a dash. */
  name: string | null
  appType: DeviceAppType
  deviceType: DeviceType
  model?: string | null
  os?: string | null
  osVersion?: string | null
  appVersion?: string | null
  /** Instants with an offset. */
  lastSeenAt?: string | null
  /** Derived server-side (an active session exists), not a column. */
  isActive: boolean
  activatedAt?: string | null
  deactivatedAt?: string | null
}
