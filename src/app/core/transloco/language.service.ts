import { Injectable, computed, inject, signal } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import { STORAGE_KEYS } from '../storage/storage-keys'

export type AppLang = 'ar' | 'en'

const DEFAULT_LANG: AppLang = 'ar'

function readStoredLang(): AppLang {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.lang)
    return v === 'en' || v === 'ar' ? v : DEFAULT_LANG
  } catch {
    return DEFAULT_LANG
  }
}

/** The single language signal and toggle (research R13). */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService)
  private readonly _lang = signal<AppLang>(readStoredLang())

  readonly lang = this._lang.asReadonly()
  readonly dir = computed(() => (this._lang() === 'ar' ? 'rtl' : 'ltr'))

  constructor() {
    this.apply(this._lang())
  }

  set(lang: AppLang): void {
    if (lang !== 'ar' && lang !== 'en') return
    this._lang.set(lang)
    this.apply(lang)
    try {
      localStorage.setItem(STORAGE_KEYS.lang, lang)
    } catch {
      // storage unavailable: the choice lasts for this page load only
    }
  }

  toggle(): void {
    this.set(this._lang() === 'ar' ? 'en' : 'ar')
  }

  private apply(lang: AppLang): void {
    const html = document.documentElement
    html.lang = lang
    html.dir = lang === 'ar' ? 'rtl' : 'ltr'
    this.transloco.setActiveLang(lang)
  }
}
