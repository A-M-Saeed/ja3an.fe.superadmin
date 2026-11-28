import {
  EnvironmentProviders,
  Provider,
  inject,
  isDevMode,
  provideAppInitializer
} from '@angular/core'
import { TranslocoService, provideTransloco } from '@jsverse/transloco'
import { firstValueFrom } from 'rxjs'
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
  // Load the default language before the app starts, so content never flashes empty.
  provideAppInitializer(() => {
    const transloco = inject(TranslocoService)
    const lang = transloco.getDefaultLang()
    transloco.setActiveLang(lang)
    return firstValueFrom(transloco.load(lang))
  })
]
