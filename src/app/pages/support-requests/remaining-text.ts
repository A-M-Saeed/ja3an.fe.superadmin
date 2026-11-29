import type { TranslocoService } from '@jsverse/transloco'
import { HOUR_MS } from './grant-rules'
import type { GrantStatus } from './support-requests-api.types'

const MINUTE_MS = 60_000
const DAY_MS = 24 * HOUR_MS

export interface RemainingParts {
  unit: 'days' | 'hours' | 'minutes' | 'lessThanMinute'
  count: number
}

/** Largest whole unit left: days, then hours, then minutes. */
export function remainingParts(ms: number): RemainingParts {
  if (ms >= DAY_MS) return { unit: 'days', count: Math.floor(ms / DAY_MS) }
  if (ms >= HOUR_MS) return { unit: 'hours', count: Math.floor(ms / HOUR_MS) }
  if (ms >= MINUTE_MS) {
    return { unit: 'minutes', count: Math.floor(ms / MINUTE_MS) }
  }
  return { unit: 'lessThanMinute', count: 0 }
}

/** Plural category present in the SUPPORT.remaining.* keys. */
export function remainingForm(count: number, lang: string): string {
  const form = new Intl.PluralRules(lang).select(count)
  return form === 'one' || form === 'two' || form === 'few' ? form : 'other'
}

/**
 * The localized "time left" wording ("3 days left", "Expired", "Done"), or an
 * empty string while the language file is not loaded yet.
 */
export function remainingLabel(
  transloco: TranslocoService,
  status: GrantStatus,
  ms: number,
  lang: string
): string {
  const dict = transloco.getTranslation(transloco.getActiveLang())
  if (!dict || Object.keys(dict).length === 0) return ''
  if (status === 'Done') return transloco.translate('SUPPORT.remaining.done')
  if (status === 'Expired') {
    return transloco.translate('SUPPORT.remaining.expired')
  }
  const { unit, count } = remainingParts(ms)
  if (unit === 'lessThanMinute') {
    return transloco.translate('SUPPORT.remaining.lessThanMinute')
  }
  return transloco.translate(
    `SUPPORT.remaining.${unit}.${remainingForm(count, lang)}`,
    { count }
  )
}
