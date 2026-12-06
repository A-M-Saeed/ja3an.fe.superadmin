import { Pipe, PipeTransform, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import { parseInstant } from '@core/http/api-formats'
import { cairoTimeOf } from '@core/time/cairo-time'

export interface AppDateOptions {
  /** Append the 24 h Cairo time (instants only). */
  time?: boolean
  /** `d MMMM yyyy` with the month name in the current language. */
  long?: boolean
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Formats an instant or a Cairo `yyyy-MM-dd` as `dd/MM/yyyy` with optional
 * 24 h time, in Africa/Cairo, Latin digits. Month names follow the current
 * language only for the long format.
 */
@Pipe({ name: 'appDate', pure: false })
export class AppDatePipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService)
  // Read in transform so the template re-runs on a language change.
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  transform(
    value: string | Date | number | null | undefined,
    options: AppDateOptions = {}
  ): string {
    if (value == null || value === '') return ''
    const lang = this.lang()

    let date: Date | null
    let timeZone = 'Africa/Cairo'
    let withTime = options.time === true
    const only = typeof value === 'string' ? DATE_ONLY.exec(value) : null
    if (only) {
      // A Cairo business date: no zone conversion, no time.
      date = new Date(Date.UTC(+only[1], +only[2] - 1, +only[3], 12))
      timeZone = 'UTC'
      withTime = false
    } else {
      date = typeof value === 'string' ? parseInstant(value) : new Date(value)
    }
    if (!date || Number.isNaN(date.getTime())) return ''

    const day = this.part(date, timeZone, { day: '2-digit' })
    const time = withTime ? ` ${cairoTimeOf(date)}` : ''
    if (options.long) {
      const locale = `${lang === 'ar' ? 'ar' : 'en'}-u-ca-gregory-nu-latn`
      const text = formatter(locale, timeZone, {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date)
      return text + time
    }
    const month = this.part(date, timeZone, { month: '2-digit' })
    const year = this.part(date, timeZone, { year: 'numeric' })
    return `${day}/${month}/${year}${time}`
  }

  private part(
    date: Date,
    timeZone: string,
    opts: Intl.DateTimeFormatOptions
  ): string {
    return formatter('en-US-u-nu-latn', timeZone, opts).format(date)
  }
}

/** Intl formatters are slow to build and the pipe is impure: build each once. */
const FORMATTERS = new Map<string, Intl.DateTimeFormat>()
function formatter(
  locale: string,
  timeZone: string,
  opts: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}|${JSON.stringify(opts)}`
  let f = FORMATTERS.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale, {
      timeZone,
      numberingSystem: 'latn',
      ...opts
    })
    FORMATTERS.set(key, f)
  }
  return f
}
