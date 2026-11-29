import { Signal, computed, inject } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { LanguageService } from '@core/transloco/language.service'
import { isValidCurrency, normalizeCurrency } from '@shared/models/currency'
import { ChartEnv, prefersReducedMotion, readPalette } from './chart-common'

export interface ChartHostEnv extends ChartEnv {
  lang: 'ar' | 'en'
  rtl: boolean
}

/** Language, direction, palette and motion for a chart component. */
export function injectChartEnv(): Signal<ChartHostEnv> {
  const language = inject(LanguageService)
  const tick = injectTranslationTick()
  return computed(() => {
    const lang = language.lang()
    // Recompute when a language file arrives (currency labels, palette).
    tick()
    return {
      lang,
      rtl: language.dir() === 'rtl',
      // Re-read with the language so a theme change is picked up too.
      palette: readPalette(),
      reducedMotion: prefersReducedMotion()
    }
  })
}

/** `COMMON.currency.<code>` text (current language) or the code itself. */
export function currencyLabelOf(
  transloco: TranslocoService,
  currency: string | null | undefined
): string | null {
  const code = normalizeCurrency(currency)
  if (!code) return null
  if (isValidCurrency(code)) {
    return translateIfLoaded(transloco, `COMMON.currency.${code}`) ?? code
  }
  return code
}
