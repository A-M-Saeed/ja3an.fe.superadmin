import { durationParts } from './restaurants-revenue.definitions'

/**
 * Dates, hours and durations as the dashboard writes them, in English or
 * Arabic, always with Latin digits. Inputs are Cairo-local strings, so no time
 * zone conversion happens here.
 */
export type DashLang = 'en' | 'ar'

function locale(lang: DashLang): string {
  return lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'
}

function utc(day: string, hour = 0, minute = 0): Date {
  return new Date(
    `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`
  )
}

/** "19 Oct" / "19 أكتوبر". */
export function shortDate(day: string, lang: DashLang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  }).format(utc(day.slice(0, 10)))
}

/** "Fri, 13 Nov" / "الجمعة، 13 نوفمبر". */
export function longDate(day: string, lang: DashLang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  }).format(utc(day.slice(0, 10)))
}

/** "9 PM" / "9 م" for an hour of day 0-23. */
export function hourLabel(hour: number, lang: DashLang): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    hour: 'numeric',
    hour12: true,
    timeZone: 'UTC'
  }).format(utc('2026-01-01', hour))
}

/**
 * "1:25 PM" from an ISO time with offset ("2026-11-17T13:25:00+02:00"), read
 * as written (Cairo local), not converted to the browser's zone.
 */
export function timeOfDay(iso: string, lang: DashLang): string {
  const match = /T(\d{2}):(\d{2})/.exec(iso)
  if (!match) return ''
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC'
  }).format(utc('2026-01-01', Number(match[1]), Number(match[2])))
}

/** Short weekday, 0 = Sunday: "Mon" / "الاثنين". */
export function weekdayShort(weekday: number, lang: DashLang): string {
  // 2026-11-15 is a Sunday.
  const day = 15 + weekday
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: 'short',
    timeZone: 'UTC'
  }).format(utc(`2026-11-${String(day).padStart(2, '0')}`))
}

export interface DurationUnits {
  h: string
  m: string
  s: string
}

/** "2m 40s", "18m", "1h 05m" (units translated by the caller). */
export function formatDuration(seconds: number, units: DurationUnits): string {
  const { hours, minutes, seconds: secs } = durationParts(seconds)
  if (hours > 0) {
    return `${hours}${units.h} ${String(minutes).padStart(2, '0')}${units.m}`
  }
  if (secs > 0 && minutes > 0) {
    return `${minutes}${units.m} ${String(secs).padStart(2, '0')}${units.s}`
  }
  if (minutes > 0) return `${minutes}${units.m}`
  return `${secs}${units.s}`
}
