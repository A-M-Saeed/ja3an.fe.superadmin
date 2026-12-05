import { Observable } from 'rxjs'
import {
  Basics,
  Branch,
  Device,
  OrderingSettings,
  PaymentTiming,
  Settings,
  WorkDay
} from '../restaurant-details.types'

/**
 * `SuperAdmin/Grants/{grantId}/...` edit endpoints (#8 to #17). Every call
 * carries the grant id and NEVER a restaurant id: the restaurant is derived
 * from the grant on the server.
 */

/** Returned by every edit endpoint: the updated section plus the grant expiry. */
export interface EditResponse<T> {
  /** Same shape as the matching part of `RestaurantDetails`. */
  section: T
  /** Instant with an explicit offset. */
  expiresAt: string
}

/** The six social links, NESTED in the Basics request. */
export interface SocialLinksRequest {
  facebook: string | null
  instagram: string | null
  x: string | null
  youtube: string | null
  snapchat: string | null
  tiktok: string | null
}

/**
 * Full replace of the editable basics. `domain`, `subdomain`, `businessType`
 * and `logoUrl` are never part of it (a read-only member is a 400).
 */
export interface BasicsRequest {
  nameAr: string | null
  nameEn: string | null
  descriptionAr: string | null
  descriptionEn: string | null
  callCenterNumber: string | null
  /** Lookup code. */
  cuisine: string | null
  /** Lookup code (`$` .. `$$$$`). */
  priceRange: string | null
  socialLinks: SocialLinksRequest
}

export interface OrderingSettingsRequest {
  offersDelivery: boolean
  offersPickup: boolean
  paymentTiming: PaymentTiming
  /**
   * Whole number 5..240, required on EVERY save (also for `PayLater`); never
   * null or missing (the backend answers 400 `payFirstHoldMinutes`).
   */
  payFirstHoldMinutes: number
  /** True only when both channels are off and the user confirmed. */
  confirmMenuOnly: boolean
}

/**
 * The tax rate is never sent. `currency` is omitted (never `''`) when no
 * currency is chosen: the stored value stays unchanged.
 */
export interface SettingsRequest {
  currency?: string
  enableTax: boolean
  enableOnlinePayment: boolean
  enableCashOnDelivery: boolean
  restaurantUnderConstruction: boolean
}

/** Response section of the logo call. */
export interface LogoSection {
  logoUrl: string
}

/** City, governorate, country, main and disabled are never sent. */
export interface BranchInfoRequest {
  nameAr: string
  name: string
  addressAr: string | null
  address: string | null
  phoneNumber: string | null
  alternativePhoneNumber: string | null
  /**
   * `isOnlineOrderingDisabled`, `isPickupDisabled` and `isDeliveryDisabled`
   * are no longer sent (the backend ignores them); reads still return them.
   */
  isBusy: boolean
}

export interface WorkDayRequest {
  day: WorkDay['day']
  is24Hours: boolean
  /** `HH:mm`, or null. */
  from: string | null
  to: string | null
}

/** Always exactly 7 rows, SAT..FRI. */
export interface WorkingHoursRequest {
  days: WorkDayRequest[]
}

/** Re-sends the branch's current addresses (the backend overwrites them). */
export interface LocationRequest {
  latitude: number
  longitude: number
  address: string | null
  addressAr: string | null
}

export interface DeliveryRequest {
  enableDeliveryAmountService: boolean
  /** 0 when the fee is off. */
  deliveryServiceAmount: number
  /** Metres (the form converts from km). */
  maximumDeliveryDistance: number
}

export interface DeviceNameRequest {
  name: string
}

export interface GrantEditApi {
  updateBasics(
    grantId: string,
    body: BasicsRequest
  ): Observable<EditResponse<Basics>>
  updateOrderingSettings(
    grantId: string,
    body: OrderingSettingsRequest
  ): Observable<EditResponse<OrderingSettings>>
  updateSettings(
    grantId: string,
    body: SettingsRequest
  ): Observable<EditResponse<Settings>>
  uploadLogo(grantId: string, file: File): Observable<EditResponse<LogoSection>>
  updateBranchInfo(
    grantId: string,
    branchId: string,
    body: BranchInfoRequest
  ): Observable<EditResponse<Branch>>
  updateWorkingHours(
    grantId: string,
    branchId: string,
    body: WorkingHoursRequest
  ): Observable<EditResponse<Branch>>
  updateBranchLocation(
    grantId: string,
    branchId: string,
    body: LocationRequest
  ): Observable<EditResponse<Branch>>
  updateBranchDelivery(
    grantId: string,
    branchId: string,
    body: DeliveryRequest
  ): Observable<EditResponse<Branch>>
  renameDevice(
    grantId: string,
    deviceId: string,
    body: DeviceNameRequest
  ): Observable<EditResponse<Device>>
  deactivateDevice(
    grantId: string,
    deviceId: string
  ): Observable<EditResponse<Device>>
}
