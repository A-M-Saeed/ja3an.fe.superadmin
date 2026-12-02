import {
  Basics,
  Branch,
  OrderingSettings,
  Settings,
  WORK_DAY_CODES,
  WorkDay
} from '../restaurant-details.types'
import {
  BasicsRequest,
  BranchInfoRequest,
  DeliveryRequest,
  DeviceNameRequest,
  LocationRequest,
  OrderingSettingsRequest,
  SettingsRequest,
  WorkDayRequest,
  WorkingHoursRequest
} from './grant-edit-api.types'

/** The editable part of `Basics` (flat, as the forms and the read shape have it). */
export type BasicsForm = Pick<
  Basics,
  | 'nameAr'
  | 'nameEn'
  | 'descriptionAr'
  | 'descriptionEn'
  | 'callCenterNumber'
  | 'cuisine'
  | 'priceRange'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'youtube'
  | 'snapchat'
  | 'tiktok'
>

/** Trimmed; `undefined`, empty and whitespace-only become `null` (clears the field). */
const orNull = (v: string | null | undefined): string | null => {
  const t = v?.trim()
  return t ? t : null
}

/**
 * Full replace of the basics: all fields are sent, the six links are NESTED
 * under `socialLinks`, cuisine and price range are codes. `domain`,
 * `subdomain`, `businessType` and `logoUrl` are never part of the body.
 */
export function toBasicsRequest(form: BasicsForm): BasicsRequest {
  return {
    nameAr: orNull(form.nameAr),
    nameEn: orNull(form.nameEn),
    descriptionAr: orNull(form.descriptionAr),
    descriptionEn: orNull(form.descriptionEn),
    callCenterNumber: orNull(form.callCenterNumber),
    cuisine: orNull(form.cuisine),
    priceRange: orNull(form.priceRange),
    socialLinks: {
      facebook: orNull(form.facebook),
      instagram: orNull(form.instagram),
      x: orNull(form.x),
      youtube: orNull(form.youtube),
      snapchat: orNull(form.snapchat),
      tiktok: orNull(form.tiktok)
    }
  }
}

/**
 * `confirmMenuOnly` is true only while both channels are off (and confirmed);
 * with at least one channel on it is always false.
 */
export function toOrderingSettingsRequest(
  form: Omit<OrderingSettings, 'payFirstHoldMinutes'> & {
    payFirstHoldMinutes: number | null
  },
  confirmMenuOnly = false
): OrderingSettingsRequest {
  const bothOff = !form.offersDelivery && !form.offersPickup
  return {
    offersDelivery: form.offersDelivery,
    offersPickup: form.offersPickup,
    paymentTiming: form.paymentTiming,
    payFirstHoldMinutes: form.payFirstHoldMinutes,
    confirmMenuOnly: bothOff && confirmMenuOnly
  }
}

/** The tax rate is never sent. */
export function toSettingsRequest(form: Settings): SettingsRequest {
  return {
    // No currency chosen: the key is omitted (never ''), the stored one stays.
    ...(form.currency ? { currency: form.currency } : {}),
    enableTax: form.enableTax,
    enableOnlinePayment: form.enableOnlinePayment,
    enableCashOnDelivery: form.enableCashOnDelivery,
    restaurantUnderConstruction: form.restaurantUnderConstruction
  }
}

/** The four flags are always sent; read-only members never are. */
export function toBranchInfoRequest(
  form: Pick<
    Branch,
    | 'nameAr'
    | 'name'
    | 'addressAr'
    | 'address'
    | 'phoneNumber'
    | 'alternativePhoneNumber'
    | 'isOnlineOrderingDisabled'
    | 'isPickupDisabled'
    | 'isDeliveryDisabled'
    | 'isBusy'
  >
): BranchInfoRequest {
  return {
    nameAr: form.nameAr,
    name: form.name,
    addressAr: orNull(form.addressAr),
    address: orNull(form.address),
    phoneNumber: orNull(form.phoneNumber),
    alternativePhoneNumber: orNull(form.alternativePhoneNumber),
    isOnlineOrderingDisabled: form.isOnlineOrderingDisabled,
    isPickupDisabled: form.isPickupDisabled,
    isDeliveryDisabled: form.isDeliveryDisabled,
    isBusy: form.isBusy
  }
}

/**
 * Always all 7 days in SAT..FRI order. A 24-hour or closed row sends null
 * times; a missing day is sent as closed.
 */
export function toWorkingHoursRequest(
  schedule: readonly WorkDay[]
): WorkingHoursRequest {
  const days: WorkDayRequest[] = WORK_DAY_CODES.map((code) => {
    const row = schedule.find((d) => d.day === code)
    if (!row) return { day: code, is24Hours: false, from: null, to: null }
    return {
      day: code,
      is24Hours: row.is24Hours,
      from: row.is24Hours ? null : orNull(row.from),
      to: row.is24Hours ? null : orNull(row.to)
    }
  })
  return { days }
}

/** Re-sends the branch's current addresses together with the new point. */
export function toLocationRequest(
  latitude: number,
  longitude: number,
  current: Pick<Branch, 'address' | 'addressAr'>
): LocationRequest {
  return {
    latitude,
    longitude,
    address: orNull(current.address),
    addressAr: orNull(current.addressAr)
  }
}

/**
 * Takes METRES (the form converts km to metres). The amount is 0 when the
 * fee is off.
 */
export function toDeliveryRequest(
  enableDeliveryAmountService: boolean,
  deliveryServiceAmount: number,
  maximumDeliveryDistanceMetres: number
): DeliveryRequest {
  return {
    enableDeliveryAmountService,
    deliveryServiceAmount: enableDeliveryAmountService
      ? deliveryServiceAmount
      : 0,
    maximumDeliveryDistance: maximumDeliveryDistanceMetres
  }
}

/** The name is trimmed. */
export function toDeviceNameRequest(name: string): DeviceNameRequest {
  return { name: name.trim() }
}
