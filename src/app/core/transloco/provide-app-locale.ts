import {
  EnvironmentProviders,
  effect,
  inject,
  provideEnvironmentInitializer
} from '@angular/core'
import { PrimeNG } from 'primeng/config'
import { LanguageService } from './language.service'
import { applyPrimeLocale } from './primeng-locale'

/**
 * Applies the PrimeNG locale at startup and again on every language change
 * (FR-011, FR-064). The locale objects keep `dateFormat` `dd/mm/yy`.
 */
export function provideAppLocale(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const primeng = inject(PrimeNG)
    const language = inject(LanguageService)
    effect(() => applyPrimeLocale(primeng, language.lang()))
  })
}
