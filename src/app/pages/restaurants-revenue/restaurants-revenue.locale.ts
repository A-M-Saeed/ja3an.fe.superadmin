import { Injectable, computed, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import { resolveErrorKey } from '@shared/components/error-key'
import { currencyLabelOf } from '@shared/components/chart-env'
import { injectTranslationTick } from '@core/transloco/translation-ready'
import {
  DashLang,
  DurationUnits,
  formatDuration
} from './restaurants-revenue.labels'
import { RestaurantsRevenueStore } from './restaurants-revenue.store'

/**
 * Language-dependent bits the dashboard cards share: the active language and
 * direction, the currency word, and the "previous period" phrases. Provided
 * by the page next to the store.
 */
@Injectable()
export class RestaurantsRevenueLocale {
  private readonly transloco = inject(TranslocoService)
  private readonly store = inject(RestaurantsRevenueStore)
  private readonly tick = injectTranslationTick()

  private readonly activeLang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly lang = computed<DashLang>(() =>
    this.activeLang() === 'en' ? 'en' : 'ar'
  )
  readonly rtl = computed(() => this.lang() === 'ar')

  /** The currency word of the selected currency ("EGP" / "جنيه"). */
  readonly currency = computed(() => {
    this.tick()
    return currencyLabelOf(this.transloco, this.store.currency()) ?? ''
  })

  readonly durationUnits = computed<DurationUnits>(() => ({
    h: this.t('RESTAURANTS_REVENUE.units.h'),
    m: this.t('RESTAURANTS_REVENUE.units.m'),
    s: this.t('RESTAURANTS_REVENUE.units.s')
  }))

  /** "the day before" / "the previous 30 days", for "vs ..." captions. */
  readonly previousPhrase = computed(() =>
    this.store.rangeDays() === 1
      ? this.t('RESTAURANTS_REVENUE.previousPhrase.yesterday')
      : this.t('RESTAURANTS_REVENUE.previousPhrase.days', {
          count: this.store.rangeDays()
        })
  )

  /** "last 30 days" / "today", for card subtitles. */
  readonly periodPhrase = computed(() => {
    const days = this.store.rangeDays()
    const preset = this.store.period().preset
    if (preset === 'today')
      return this.t('RESTAURANTS_REVENUE.periodPhrase.today')
    if (preset === 'month') {
      return this.t('RESTAURANTS_REVENUE.periodPhrase.thisMonth')
    }
    return days === 1
      ? this.t('RESTAURANTS_REVENUE.periodPhrase.oneDay')
      : this.t('RESTAURANTS_REVENUE.periodPhrase.days', { count: days })
  })

  /** Translates `key` and recomputes when the language or a file changes. */
  t(key: string, params?: Record<string, unknown>): string {
    this.activeLang()
    this.tick()
    return this.transloco.translate(key, params)
  }

  /** The user-facing text of a card error code (never a raw code). */
  errorText(code: string | null): string {
    return this.t(resolveErrorKey(this.transloco, code))
  }

  duration(seconds: number | null): string {
    return seconds === null
      ? '—'
      : formatDuration(seconds, this.durationUnits())
  }
}
