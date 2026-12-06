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
import { InputTextModule } from 'primeng/inputtext'
import { SelectModule } from 'primeng/select'
import { ToggleSwitchModule } from 'primeng/toggleswitch'
import { ConfirmService } from '@shared/services/confirm.service'
import { trackFormChanges } from '@shared/unsaved-changes/track-form-changes'
import { EditStore } from '../edit/edit.store'
import { toOrderingSettingsRequest } from '../edit/grant-edit-api.mappers'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import type { PaymentTiming } from '../restaurant-details.types'
import { FormSaveBarComponent } from './form-save-bar.component'

export const PAY_FIRST_MIN_MINUTES = 5
export const PAY_FIRST_MAX_MINUTES = 240
export const PAYMENT_TIMINGS: readonly PaymentTiming[] = [
  'PayLater',
  'PayFirst'
]

type OrderingField = 'paymentTiming' | 'payFirstHoldMinutes'

/** The form value: the hold minutes are `null` while the box is empty. */
interface OrderingValue {
  offersDelivery: boolean
  offersPickup: boolean
  paymentTiming: PaymentTiming
  payFirstHoldMinutes: number | null
}

/**
 * `data-model.md Validation rules > Ordering settings`: the hold minutes are
 * a whole number 5..240 on EVERY save (the backend requires it also for
 * `PayLater`, never null), and `PayFirst` is refused while online payment is
 * off (checked for a changed timing only). Returns i18n keys by field.
 */
export function validateOrdering(
  value: OrderingValue,
  baseline: OrderingValue,
  onlinePaymentOn: boolean
): Partial<Record<OrderingField, string>> {
  const errors: Partial<Record<OrderingField, string>> = {}
  const m = value.payFirstHoldMinutes
  if (
    m === null ||
    !Number.isInteger(m) ||
    m < PAY_FIRST_MIN_MINUTES ||
    m > PAY_FIRST_MAX_MINUTES
  ) {
    errors.payFirstHoldMinutes = 'ERRORS.payFirstHoldMinutes'
  }
  if (
    value.paymentTiming === 'PayFirst' &&
    value.paymentTiming !== baseline.paymentTiming &&
    !onlinePaymentOn
  ) {
    errors.paymentTiming = 'RESTAURANTS.edit.ordering.payFirstNeedsOnline'
  }
  return errors
}

/**
 * Ordering settings form (FE-T258): offers delivery, offers pickup, payment
 * timing and the hold minutes. Both channels off asks for the "menu only"
 * confirmation (`confirmMenuOnly`); `PayFirst` is refused while online payment
 * is off (the Settings section owns that switch).
 */
@Component({
  selector: 'app-ordering-settings-edit',
  imports: [
    ReactiveFormsModule,
    FormSaveBarComponent,
    InputTextModule,
    SelectModule,
    ToggleSwitchModule,
    TranslocoDirective
  ],
  templateUrl: './ordering-settings-edit.component.html',
  styleUrls: ['./section-edit-form.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderingSettingsEditComponent {
  private readonly edit = inject(EditStore)
  private readonly details = inject(RestaurantDetailsStore)
  private readonly confirm = inject(ConfirmService)
  private readonly transloco = inject(TranslocoService)

  protected readonly timings = [...PAYMENT_TIMINGS]
  protected readonly holdMin = PAY_FIRST_MIN_MINUTES
  protected readonly holdMax = PAY_FIRST_MAX_MINUTES
  private baseline: OrderingValue = this.read()

  protected readonly form = new FormGroup({
    offersDelivery: new FormControl(this.baseline.offersDelivery, {
      nonNullable: true
    }),
    offersPickup: new FormControl(this.baseline.offersPickup, {
      nonNullable: true
    }),
    paymentTiming: new FormControl<PaymentTiming>(this.baseline.paymentTiming, {
      nonNullable: true
    }),
    payFirstHoldMinutes: new FormControl<number | null>(
      this.baseline.payFirstHoldMinutes
    )
  })
  private readonly tracker = trackFormChanges(this.form)
  private readonly value = signal<OrderingValue>(this.form.getRawValue())
  private readonly base = signal<OrderingValue>(this.baseline)

  protected readonly changed = this.tracker.changed
  protected readonly state = this.edit.sectionState('ordering')
  protected readonly clientErrors = computed(() =>
    validateOrdering(
      this.value(),
      this.base(),
      this.details.settings()?.enableOnlinePayment ?? true
    )
  )
  private readonly serverErrors = {
    paymentTiming: this.edit.fieldError('ordering', 'paymentTiming'),
    payFirstHoldMinutes: this.edit.fieldError(
      'ordering',
      'payFirstHoldMinutes'
    ),
    confirmMenuOnly: this.edit.fieldError('ordering', 'confirmMenuOnly')
  }
  protected readonly canSave = computed(
    () => this.changed() && Object.keys(this.clientErrors()).length === 0
  )

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.value.set(this.form.getRawValue()))
    effect(() => {
      if (this.changed()) {
        untracked(() =>
          this.edit.markDirty('ordering', {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.ordering'
            ),
            getText: () => this.typedText()
          })
        )
      } else {
        untracked(() => this.edit.markPristine('ordering'))
      }
    })
  }

  protected clientError(field: OrderingField): string | null {
    return this.clientErrors()[field] ?? null
  }

  protected serverError(
    field: OrderingField | 'confirmMenuOnly'
  ): string | null {
    return this.serverErrors[field]()
  }

  /** Id of the hold-minutes error while it shows one (aria-describedby). */
  protected describedBy(field: 'payFirstHoldMinutes'): string | null {
    return this.clientError(field) || this.serverError(field)
      ? 'os-hold-err'
      : null
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return
    const sent = this.form.getRawValue()
    const minutes = sent.payFirstHoldMinutes
    // Never send null: the validator already blocks it, this narrows the type.
    if (minutes === null) return
    const bothOff = !sent.offersDelivery && !sent.offersPickup
    if (bothOff) {
      const yes = await this.confirm.confirm({
        header: 'RESTAURANTS.edit.ordering.menuOnlyTitle',
        message: 'RESTAURANTS.edit.ordering.menuOnlyMessage',
        acceptLabel: 'RESTAURANTS.edit.ordering.menuOnlyConfirm',
        rejectLabel: 'COMMON.cancel',
        focus: 'reject',
        danger: true
      })
      if (!yes) return
    }
    const sentText = this.tracker.current()
    const body = {
      offersDelivery: sent.offersDelivery,
      offersPickup: sent.offersPickup,
      paymentTiming: sent.paymentTiming,
      payFirstHoldMinutes: minutes
    }
    const ok = await this.edit.save('ordering', 'orderingSettings', (api, g) =>
      api.updateOrderingSettings(g, toOrderingSettingsRequest(body, bothOff))
    )
    if (!ok) return
    this.baseline = sent
    this.base.set(sent)
    if (this.tracker.current() === sentText) this.tracker.markClean()
  }

  protected reset(): void {
    this.form.reset(this.baseline)
    this.tracker.markClean()
    this.edit.markPristine('ordering')
  }

  private read(): OrderingValue {
    const o = this.details.basics()?.orderingSettings
    return {
      offersDelivery: o?.offersDelivery ?? true,
      offersPickup: o?.offersPickup ?? true,
      paymentTiming: o?.paymentTiming ?? 'PayLater',
      payFirstHoldMinutes: o ? (o.payFirstHoldMinutes ?? null) : 30
    }
  }

  private typedText(): string {
    const v = this.form.getRawValue()
    return Object.entries(v)
      .filter(([k, val]) => val !== this.baseline[k as keyof OrderingValue])
      .map(([k, val]) => `${k}: ${val}`)
      .join('\n')
  }
}
