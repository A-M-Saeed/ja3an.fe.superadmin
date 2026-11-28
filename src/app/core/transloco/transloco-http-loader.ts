import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Translation, TranslocoLoader } from '@jsverse/transloco'
import { Observable } from 'rxjs'
import { APP_VERSION } from '@environment/app-version'

@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient)

  /** The file name never changes, so the build version busts stale caches. */
  getTranslation(lang: string): Observable<Translation> {
    return this.http.get<Translation>(
      `./assets/i18n/${lang}.json?v=${APP_VERSION}`
    )
  }
}
