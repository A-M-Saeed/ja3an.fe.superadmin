import {
  ApplicationConfig,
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
import { MessageService } from 'primeng/api'
import { providePrimeNG } from 'primeng/config'
import { Ja3anPreset } from '@core/theme/ja3an-preset'
import { provideTranslocoConfig } from '@core/transloco/transloco.provider'
import { routes } from './app.routes'

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withViewTransitions()),
    provideHttpClient(withInterceptors([])),
    provideAnimationsAsync(),
    providePrimeNG({
      // Light only for now; no OS-driven dark mode.
      theme: { preset: Ja3anPreset, options: { darkModeSelector: false } },
      zIndex: { modal: 1100, overlay: 10600, menu: 10600, tooltip: 10700 },
      // The portal shows dates as dd/MM/yyyy, not PrimeNG's US default.
      translation: { dateFormat: 'dd/mm/yy' }
    }),
    provideTranslocoConfig(),
    MessageService
  ]
}
