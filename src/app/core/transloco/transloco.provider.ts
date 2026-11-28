import {
  EnvironmentProviders,
  Provider,
  inject,
  isDevMode,
  provideAppInitializer
} from '@angular/core'
import { TranslocoService, provideTransloco } from '@jsverse/transloco'
import { firstValueFrom } from 'rxjs'
import { LanguageService } from './language.service'
import { TranslocoHttpLoader } from './transloco-http-loader'

export const provideTranslocoConfig = (): (
  Provider | EnvironmentProviders
)[] => [
  provideTransloco({
    config: {
      availableLangs: ['ar', 'en'],
      defaultLang: 'ar',
      fallbackLang: 'ar',
      reRenderOnLangChange: true,
      prodMode: !isDevMode()
    },
    loader: TranslocoHttpLoader
  }),
  // Load the remembered language (Arabic on a first visit) before the app starts, so
  // content never flashes empty and a stored English choice is not overridden.
  provideAppInitializer(() => {
    const transloco = inject(TranslocoService)
    const lang = inject(LanguageService).lang()
    transloco.setActiveLang(lang)
    return firstValueFrom(transloco.load(lang))
  })
]
