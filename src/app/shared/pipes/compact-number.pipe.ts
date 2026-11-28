import { Pipe, PipeTransform } from '@angular/core'

const FORMAT = new Intl.NumberFormat('en-US-u-nu-latn', {
  maximumFractionDigits: 2,
  numberingSystem: 'latn'
})
const SHORT = new Intl.NumberFormat('en-US-u-nu-latn', {
  maximumFractionDigits: 1,
  numberingSystem: 'latn'
})

/**
 * Thousands separators, optionally abbreviated to K / M for chart axes and
 * tiles. Latin digits in both languages, so it does not depend on the language.
 */
@Pipe({ name: 'compactNumber' })
export class CompactNumberPipe implements PipeTransform {
  transform(value: number | null | undefined, abbreviate = false): string {
    if (value == null || !Number.isFinite(value)) return ''
    if (abbreviate) {
      const abs = Math.abs(value)
      if (abs >= 1_000_000) return `${SHORT.format(value / 1_000_000)}M`
      if (abs >= 1_000) return `${SHORT.format(value / 1_000)}K`
    }
    return FORMAT.format(value)
  }
}
