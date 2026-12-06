import { formatCairoDate, parseInstant } from '../http/api-formats'

const DAY_MS = 86_400_000

/** "Today" in Africa/Cairo (`yyyy-MM-dd`); the viewer clock zone is never used. */
export function todayInCairo(now: Date | number = new Date()): string {
  return formatCairoDate(now)
}

function toUtcMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Adds days to a `yyyy-MM-dd` string using UTC arithmetic. */
export function addDays(day: string, n: number): string {
  return new Date(toUtcMs(day) + n * DAY_MS).toISOString().slice(0, 10)
}

/** Cairo date (`yyyy-MM-dd`) of an instant. */
export function cairoDateOf(instant: Date | string | number): string {
  return formatCairoDate(instant)
}

/** Cairo time of day (`HH:mm`, 24 h) of an instant. */
export function cairoTimeOf(instant: Date | string | number): string {
  const date =
    typeof instant === 'string' ? parseInstant(instant) : new Date(instant)
  if (!date || Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('hour')}:${get('minute')}`
}

/** Whole days from `b` to `a` (`a - b`), both `yyyy-MM-dd`. */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / DAY_MS)
}
