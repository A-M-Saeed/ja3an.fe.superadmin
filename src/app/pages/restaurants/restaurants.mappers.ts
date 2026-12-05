import { displayName } from '@core/restaurant-options/restaurant-name'
import {
  Branch,
  BranchDelivery,
  CurrentPlan,
  Device,
  WORK_DAY_CODES,
  WorkDay,
  WorkDayCode
} from './restaurant-details.types'

/** `closed` and the 24-hour row carry no times; `overnight` closes next day. */
export type WorkingHoursKind =
  'hours' | 'overnight' | 'twentyFourHours' | 'closed'

export interface WorkingHoursRow {
  day: WorkDayCode
  kind: WorkingHoursKind
  /** `HH:mm`; null for `twentyFourHours` and `closed`. */
  from: string | null
  to: string | null
}

/**
 * State of one working-hours row: `is24Hours` wins, a missing time means
 * closed, `from` later than `to` is overnight (equal times are plain hours).
 * `HH:mm` strings compare correctly as text.
 */
export function toWorkingHoursRow(day: WorkDay): WorkingHoursRow {
  if (day.is24Hours) {
    return { day: day.day, kind: 'twentyFourHours', from: null, to: null }
  }
  const from = day.from || null
  const to = day.to || null
  if (!from || !to)
    return { day: day.day, kind: 'closed', from: null, to: null }
  return { day: day.day, kind: from > to ? 'overnight' : 'hours', from, to }
}

/** Seven rows `SAT..FRI`; an absent day is closed (defensive). */
export function toWorkingHoursRows(
  schedule: readonly WorkDay[] | null | undefined
): WorkingHoursRow[] {
  return WORK_DAY_CODES.map((code) => {
    const found = schedule?.find((d) => d.day === code)
    return found
      ? toWorkingHoursRow(found)
      : { day: code, kind: 'closed', from: null, to: null }
  })
}

/** Name in the active language, falling back to the other, then `fallback`. */
export function localizedName(
  ar: string | null | undefined,
  en: string | null | undefined,
  lang: string,
  fallback = ''
): string {
  return displayName({ nameAr: ar, nameEn: en }, lang, fallback)
}

/** Shown in place of a name or place that is null (or blank). */
export const NAME_DASH = '—'

/** Like `localizedName`, with a dash when neither language has a value. */
export function localizedNameOrDash(
  ar: string | null | undefined,
  en: string | null | undefined,
  lang: string
): string {
  return localizedName(ar, en, lang) || NAME_DASH
}

export function branchDisplayName(
  branch: Pick<Branch, 'nameAr' | 'name'>,
  lang: string,
  fallback = ''
): string {
  return localizedName(branch.nameAr, branch.name, lang, fallback)
}

/** The fee shown for a branch: 0 when the fee is off, whatever is stored. */
export function deliveryFeeShown(
  delivery: Pick<
    BranchDelivery,
    'enableDeliveryAmountService' | 'deliveryServiceAmount'
  >
): number {
  return delivery.enableDeliveryAmountService
    ? delivery.deliveryServiceAmount
    : 0
}

export type DeviceActiveState = 'active' | 'inactive'

/** Straight from the server-derived `isActive` (never from `deactivatedAt`). */
export function deviceActiveState(
  device: Pick<Device, 'isActive'>
): DeviceActiveState {
  return device.isActive ? 'active' : 'inactive'
}

export type PlanState = 'paid' | 'free'

/** No plan is shown as free (and without a plan name). */
export function planState(
  plan: Pick<CurrentPlan, 'isPaid'> | null | undefined
): PlanState {
  return plan?.isPaid ? 'paid' : 'free'
}
