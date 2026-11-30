import { setupZonelessTestEnv } from 'jest-preset-angular/setup-env/zoneless'

import { NgModule } from '@angular/core'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { ConfirmationService, MessageService } from 'primeng/api'

setupZonelessTestEnv({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true
})

/**
 * The app provides these at the root (app.config.ts), so any component or
 * service may inject them. Every test gets the same defaults: HTTP goes to the
 * testing backend (no real requests), translations are empty, routing is empty.
 *
 * They live in an imported module, the lowest-priority source: a spec's own
 * `providers` and its later `imports` (e.g. TranslocoTestingModule with real
 * strings) override them.
 */
@NgModule({
  imports: [
    TranslocoTestingModule.forRoot({
      langs: { en: {}, ar: {} },
      translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
    })
  ],
  providers: [
    provideHttpClient(),
    provideHttpClientTesting(),
    provideRouter([]),
    MessageService,
    ConfirmationService
  ]
})
class AppRootTestingModule {}

beforeEach(() => {
  TestBed.configureTestingModule({ imports: [AppRootTestingModule] })
})
