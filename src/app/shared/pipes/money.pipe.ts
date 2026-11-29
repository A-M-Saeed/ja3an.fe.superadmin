import { Pipe, PipeTransform, inject } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { isValidCurrency, normalizeCurrency } from '../models/currency'

/** Latin digits in both languages (R14): `numberingSystem: 'latn'`. */
const FORMAT = new Intl.NumberFormat('en-US-u-nu-latn', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  numberingSystem: 'latn'
})

/**
 * `1,234.50 EGP`: 2 decimals, the currency given by the caller (never
 * hardcoded), its label from `COMMON.currency.<code>` or the raw code.
 * Returns a string; the component wraps it in `<bdi dir="ltr">`.
 */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService)
  // Read in transform so the template re-runs on a language change or load.
  private readonly tick = injectTranslationTick()

  transform(
    value: number | null | undefined,
    currency?: string | null
  ): string {
    if (value == null || !Number.isFinite(value)) return ''
    this.tick()
    const amount = FORMAT.format(value)
    const code = normalizeCurrency(currency)
    if (!code) return amount
    let label = code
    if (isValidCurrency(code)) {
      label =
        translateIfLoaded(this.transloco, `COMMON.currency.${code}`) ?? code
    }
    return `${amount} ${label}`
  }
}
