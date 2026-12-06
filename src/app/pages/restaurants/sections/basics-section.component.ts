import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { LookupsStore } from '@core/lookups/lookups.store'
import type { Basics } from '../restaurant-details.types'
import { localizedName } from '../restaurants.mappers'

const SOCIALS = [
  'facebook',
  'instagram',
  'x',
  'youtube',
  'snapchat',
  'tiktok'
] as const

/**
 * Basics of the restaurant. `mode="view"` is read-only; `mode="edit"` keeps
 * every read-only value visible and adds the projected `[sectionEdit]` forms
 * (the P6 forms) below them. Online
 * payment, cash on delivery and under construction are in Settings only.
 * Cuisine, price range and business type go through `LookupsStore.label`.
 */
@Component({
  selector: 'app-basics-section',
  imports: [TranslocoDirective],
  templateUrl: './basics-section.component.html',
  styleUrls: ['./section-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BasicsSectionComponent {
  private readonly lookups = inject(LookupsStore)
  private readonly transloco = inject(TranslocoService)
  private readonly tick = injectTranslationTick()
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly basics = input<Basics | null>(null)
  readonly mode = input<'view' | 'edit'>('view')
  /** Emits when the logo image fails to load. */
  readonly logoError = output<void>()

  private readonly failedLogo = signal<string | null>(null)

  protected readonly socials = computed(() => {
    const b = this.basics()
    return SOCIALS.map((key) => {
      const value = b?.[key]?.trim() || ''
      return { key, value, isLink: /^https?:\/\//i.test(value) }
    })
  })
  protected readonly name = computed(() => {
    const b = this.basics()
    return localizedName(b?.nameAr, b?.nameEn, this.lang())
  })
  protected readonly logo = computed(() => {
    const url = this.basics()?.logoUrl || null
    return url && url !== this.failedLogo() ? url : null
  })
  /** Lookups lists failed to load: labels fall back to raw codes. */
  protected readonly lookupsFailed = computed(
    () => this.lookups.status() === 'error'
  )
  protected readonly paymentTiming = computed(() => {
    this.tick()
    const code = this.basics()?.orderingSettings.paymentTiming ?? ''
    return (
      translateIfLoaded(
        this.transloco,
        `RESTAURANTS.ordering.paymentTiming.${code}`
      ) ?? code
    )
  })
  protected readonly cuisine = computed(() =>
    this.lookups.label('cuisines', this.basics()?.cuisine)
  )
  protected readonly priceRange = computed(() =>
    this.lookups.label('priceRanges', this.basics()?.priceRange)
  )
  protected readonly businessType = computed(() =>
    this.lookups.label('businessTypes', this.basics()?.businessType)
  )

  protected retryLookups(): void {
    this.lookups.retry()
  }

  protected onLogoError(): void {
    this.failedLogo.set(this.basics()?.logoUrl || null)
    this.logoError.emit()
  }
}
