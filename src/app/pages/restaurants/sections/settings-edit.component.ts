import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { SelectModule } from 'primeng/select'
import { ToggleSwitchModule } from 'primeng/toggleswitch'
import { trackFormChanges } from '@shared/unsaved-changes/track-form-changes'
import { EditStore } from '../edit/edit.store'
import { toSettingsRequest } from '../edit/grant-edit-api.mappers'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import type { Settings } from '../restaurant-details.types'
import { FormSaveBarComponent } from './form-save-bar.component'

/** `data-model.md Validation rules > Settings`. */
export const SETTINGS_CURRENCIES: readonly string[] = ['EGP', 'USD', 'SAR']

type SettingsValue = Omit<Settings, 'taxRatePercent'>

/** The i18n key of the online-payment block, or null. */
export function validateSettings(
  value: SettingsValue,
  baseline: SettingsValue,
  paymentTiming: string | null | undefined
): string | null {
  return !value.enableOnlinePayment &&
    baseline.enableOnlinePayment &&
    paymentTiming === 'PayFirst'
    ? 'RESTAURANTS.edit.settings.payFirstBlocksOnlineOff'
    : null
}

/**
 * Settings form (FE-T259, the only edit placement of these fields): currency,
 * tax on/off (the 14% rate is read-only text and never sent), online payment,
 * cash on delivery and restaurant under construction. Online payment cannot
 * be turned off while the payment timing is `PayFirst`.
 */
@Component({
  selector: 'app-settings-edit',
  imports: [
    ReactiveFormsModule,
    FormSaveBarComponent,
    SelectModule,
    ToggleSwitchModule,
    TranslocoDirective
  ],
  templateUrl: './settings-edit.component.html',
  styleUrls: ['./section-edit-form.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SettingsEditComponent {
  private readonly edit = inject(EditStore)
  private readonly details = inject(RestaurantDetailsStore)
  private readonly transloco = inject(TranslocoService)

  private baseline: SettingsValue = this.read()

  protected readonly form = new FormGroup({
    currency: new FormControl(this.baseline.currency, { nonNullable: true }),
    enableTax: new FormControl(this.baseline.enableTax, {
      nonNullable: true
    }),
    enableOnlinePayment: new FormControl(this.baseline.enableOnlinePayment, {
      nonNullable: true
    }),
    enableCashOnDelivery: new FormControl(this.baseline.enableCashOnDelivery, {
      nonNullable: true
    }),
    restaurantUnderConstruction: new FormControl(
      this.baseline.restaurantUnderConstruction,
      { nonNullable: true }
    )
  })
  private readonly tracker = trackFormChanges(this.form)
  private readonly value = signal<SettingsValue>(this.form.getRawValue())
  private readonly base = signal<SettingsValue>(this.baseline)

  protected readonly changed = this.tracker.changed
  protected readonly state = this.edit.sectionState('settings')
  /** A stored currency outside EGP, USD, SAR stays selectable unchanged. */
  protected readonly currencies = computed(() => {
    const stored = this.base().currency
    return stored && !SETTINGS_CURRENCIES.includes(stored)
      ? [...SETTINGS_CURRENCIES, stored]
      : [...SETTINGS_CURRENCIES]
  })
  protected readonly onlinePaymentError = computed(() =>
    validateSettings(
      this.value(),
      this.base(),
      this.details.basics()?.orderingSettings.paymentTiming
    )
  )
  private readonly serverErrors = {
    currency: this.edit.fieldError('settings', 'currency'),
    enableOnlinePayment: this.edit.fieldError('settings', 'enableOnlinePayment')
  }
  protected readonly canSave = computed(
    () => this.changed() && this.onlinePaymentError() === null
  )

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.value.set(this.form.getRawValue()))
    effect(() => {
      if (this.changed()) {
        untracked(() =>
          this.edit.markDirty('settings', {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.settings'
            ),
            getText: () => this.typedText()
          })
        )
      } else {
        untracked(() => this.edit.markPristine('settings'))
      }
    })
  }

  protected serverError(
    field: 'currency' | 'enableOnlinePayment'
  ): string | null {
    return this.serverErrors[field]()
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return
    const sent = this.form.getRawValue()
    const sentText = this.tracker.current()
    const ok = await this.edit.save('settings', 'settings', (api, g) =>
      api.updateSettings(
        g,
        // The tax rate is never sent (`toSettingsRequest` drops it).
        toSettingsRequest({ ...sent, taxRatePercent: 14 })
      )
    )
    if (!ok) return
    this.baseline = sent
    this.base.set(sent)
    if (this.tracker.current() === sentText) this.tracker.markClean()
  }

  protected reset(): void {
    this.form.reset(this.baseline)
    this.tracker.markClean()
    this.edit.markPristine('settings')
  }

  private read(): SettingsValue {
    const s = this.details.settings()
    return {
      currency: s?.currency ?? 'EGP',
      enableTax: s?.enableTax ?? false,
      enableOnlinePayment: s?.enableOnlinePayment ?? false,
      enableCashOnDelivery: s?.enableCashOnDelivery ?? false,
      restaurantUnderConstruction: s?.restaurantUnderConstruction ?? false
    }
  }

  private typedText(): string {
    const v = this.form.getRawValue()
    return (Object.keys(v) as (keyof SettingsValue)[])
      .filter((k) => v[k] !== this.baseline[k])
      .map((k) => `${k}: ${v[k]}`)
      .join('\n')
  }
}
