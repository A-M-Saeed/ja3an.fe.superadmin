import { removeLegacyStorageKeys } from '@core/storage/legacy-storage'
import {
  ApplicationConfig,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection
} from '@angular/core'
import { provideHttpClient, withInterceptors } from '@angular/common/http'
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async'
import {
  provideRouter,
  withComponentInputBinding,
  withViewTransitions
} from '@angular/router'
import { ConfirmationService, MessageService } from 'primeng/api'
import { providePrimeNG } from 'primeng/config'
import { provideAuth } from '@core/auth/provide-auth'
import { authInterceptor } from '@core/http/interceptors/auth.interceptor'
import { errorInterceptor } from '@core/http/interceptors/error.interceptor'
import { loadingInterceptor } from '@core/http/interceptors/loading.interceptor'
import { retryInterceptor } from '@core/http/interceptors/retry.interceptor'
import { successInterceptor } from '@core/http/interceptors/success.interceptor'
import { installMockDevTools } from '@core/mocks/mock-registry'
import { Ja3anPreset } from '@core/theme/ja3an-preset'
import { provideAppLocale } from '@core/transloco/provide-app-locale'
import { provideTranslocoConfig } from '@core/transloco/transloco.provider'
import { routes } from './app.routes'

/** Order matters: loading, error, retry, auth, success (research R3). */
export const httpInterceptors = [
  loadingInterceptor,
  errorInterceptor,
  retryInterceptor,
  authInterceptor,
  successInterceptor
]

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withViewTransitions()),
    provideHttpClient(withInterceptors(httpInterceptors)),
    provideAnimationsAsync(),
    providePrimeNG({
      // Light only for now; no OS-driven dark mode.
      theme: { preset: Ja3anPreset, options: { darkModeSelector: false } },
      zIndex: { modal: 1100, overlay: 10600, menu: 10600, tooltip: 10700 },
      // The portal shows dates as dd/MM/yyyy, not PrimeNG's US default.
      translation: { dateFormat: 'dd/mm/yy' }
    }),
    provideTranslocoConfig(),
    provideAppLocale(),
    provideAuth(),
    // A no-op in the dev and production builds (mock registry replacement).
    provideAppInitializer(() => removeLegacyStorageKeys()),
    provideAppInitializer(() => installMockDevTools()),
    MessageService,
    ConfirmationService
  ]
}
