import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { CheckboxModule } from 'primeng/checkbox'
import { InputTextModule } from 'primeng/inputtext'
import { KmFromMetresPipe } from '@shared/pipes/km-from-metres.pipe'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import { EditStore } from '../edit/edit.store'
import { toDeliveryRequest } from '../edit/grant-edit-api.mappers'
import type { Branch } from '../restaurant-details.types'
import { editFormModel } from './edit-form-model'
import { toLatinDigits } from './working-hours-edit.component'
import { FormSaveBarComponent } from './form-save-bar.component'

const METRES_PER_KM = 1000

/** Typed values: the amount and the distance (in km) stay text while typing. */
interface DeliveryValues {
  feeOn: boolean
  fee: string
  distanceKm: string
}

/** A plain decimal number (Latin digits, `.` or `,`), else null. */
export function parseDecimal(text: string): number | null {
  const t = toLatinDigits(text).trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Km text of a metres value (`8000` gives `8`, `500` gives `0.5`). */
function kmText(metres: number): string {
  return String(Math.round((metres / METRES_PER_KM) * 1000) / 1000)
}

/** Numbers as the server stores them (`25.50` is `25.5`, `8,5` is `8.5`). */
function normaliseValues(v: DeliveryValues): DeliveryValues {
  const num = (t: string): string => {
    const n = parseDecimal(t)
    return n === null ? t.trim() : String(n)
  }
  return { feeOn: v.feeOn, fee: num(v.fee), distanceKm: num(v.distanceKm) }
}

function valuesOf(b: Branch): DeliveryValues {
  const d = b.delivery
  return {
    feeOn: d.enableDeliveryAmountService,
    fee: String(d.deliveryServiceAmount ?? 0),
    distanceKm: kmText(d.maximumDeliveryDistance ?? 0)
  }
}

/**
 * Edit form of the delivery settings: fee on or off, the fee amount and the
 * maximum delivery distance, typed in km and sent in metres. The fee sent is
 * 0 while the fee is off. The amount preview uses the `money` pipe with the
 * restaurant currency.
 */
@Component({
  selector: 'app-delivery-edit',
  imports: [
    CheckboxModule,
    FormSaveBarComponent,
    FormsModule,
    InputTextModule,
    KmFromMetresPipe,
    MoneyPipe,
    TranslocoDirective
  ],
  templateUrl: './delivery-edit.component.html',
  styleUrl: './branch-edit-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DeliveryEditComponent {
  protected readonly edit = inject(EditStore)
  private readonly transloco = inject(TranslocoService)

  readonly branch = input.required<Branch>()
  /** The restaurant currency (`Settings.currency`). */
  readonly currency = input<string | null>(null)

  private readonly key = computed(() => `branch:${this.branch().id}:delivery`)
  protected readonly state = computed(() =>
    this.edit.sectionState(this.key())()
  )
  private readonly model = editFormModel(
    () => valuesOf(this.branch()),
    normaliseValues
  )
  protected readonly values = this.model.values
  protected readonly changed = this.model.changed

  private readonly feeValue = computed(() => parseDecimal(this.values().fee))
  private readonly distanceValue = computed(() =>
    parseDecimal(this.values().distanceKm)
  )
  /** The distance as it is sent, in metres (null while it is not a number). */
  protected readonly distanceMetres = computed(() => {
    const km = this.distanceValue()
    return km === null ? null : Math.round(km * METRES_PER_KM)
  })
  /** The fee preview (null while the fee is off or not valid). */
  protected readonly feePreview = computed(() => {
    const v = this.feeValue()
    return this.values().feeOn && v !== null && v > 0 ? v : null
  })

  /** Error keys under `RESTAURANTS.edit.delivery.errors` (the amount on every save, the distance when changed). */
  protected readonly errors = computed(() => {
    const v = this.values()
    const base = this.model.baseline()
    const out: { amount?: string; distance?: string } = {}
    const fee = this.feeValue()
    // The backend needs an amount > 0 whenever the fee is on, on every save.
    if (v.feeOn && (fee === null || fee <= 0)) {
      out.amount = 'amount'
    }
    const km = this.distanceValue()
    if (v.distanceKm !== base.distanceKm && (km === null || km <= 0)) {
      out.distance = 'distance'
    }
    return out
  })
  protected readonly canSave = computed(
    () => this.changed() && Object.keys(this.errors()).length === 0
  )
  protected readonly amountServerError = computed(() =>
    this.edit.fieldError(this.key(), 'deliveryServiceAmount')()
  )
  protected readonly distanceServerError = computed(() =>
    this.edit.fieldError(this.key(), 'maximumDeliveryDistance')()
  )
  protected readonly currencyCode = computed(
    () => this.currency()?.trim().toUpperCase() || null
  )

  constructor() {
    effect(() => {
      const changed = this.changed()
      const key = this.key()
      untracked(() => {
        if (changed) {
          this.edit.markDirty(key, {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.delivery'
            ),
            getText: () => {
              const v = this.values()
              const on = this.transloco.translate(
                v.feeOn ? 'RESTAURANTS.settings.on' : 'RESTAURANTS.settings.off'
              )
              return [
                `${this.transloco.translate('RESTAURANTS.edit.delivery.feeOn')}: ${on}`,
                v.feeOn ? v.fee : '0',
                v.distanceKm
              ].join('\n')
            }
          })
        } else {
          this.edit.markPristine(key)
        }
      })
    })
  }

  protected onText(field: 'fee' | 'distanceKm', event: Event): void {
    this.model.patch({
      [field]: toLatinDigits((event.target as HTMLInputElement).value)
    })
  }

  protected onFeeOn(on: boolean): void {
    this.model.patch({ feeOn: on })
  }

  protected reset(): void {
    this.model.reset()
    this.edit.markPristine(this.key())
  }

  protected async save(): Promise<void> {
    const metres = this.distanceMetres()
    if (!this.canSave() || metres === null) return
    const v = this.values()
    const amount = v.feeOn ? (this.feeValue() ?? 0) : 0
    const id = this.branch().id
    await this.edit.save(this.key(), 'branch', (api, grantId) =>
      api.updateBranchDelivery(
        grantId,
        id,
        toDeliveryRequest(v.feeOn, amount, metres)
      )
    )
  }
}
