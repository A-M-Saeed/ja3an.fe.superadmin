import {
  ChangeDetectionStrategy,
  Component,
  Signal,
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
import { EditStore } from '../edit/edit.store'
import { toBranchInfoRequest } from '../edit/grant-edit-api.mappers'
import type { Branch } from '../restaurant-details.types'
import { editFormModel } from './edit-form-model'
import { FormSaveBarComponent } from './form-save-bar.component'

type TextField =
  | 'nameAr'
  | 'name'
  | 'addressAr'
  | 'address'
  | 'phoneNumber'
  | 'alternativePhoneNumber'
type FlagField =
  | 'isOnlineOrderingDisabled'
  | 'isPickupDisabled'
  | 'isDeliveryDisabled'
  | 'isBusy'

/** The editable part of a branch, as typed (text fields are never null). */
interface BranchInfoValues extends Record<TextField, string> {
  isOnlineOrderingDisabled: boolean
  isPickupDisabled: boolean
  isDeliveryDisabled: boolean
  isBusy: boolean
}

const TEXT_FIELDS: readonly TextField[] = [
  'nameAr',
  'name',
  'addressAr',
  'address',
  'phoneNumber',
  'alternativePhoneNumber'
]
const FLAGS: readonly FlagField[] = [
  'isOnlineOrderingDisabled',
  'isPickupDisabled',
  'isDeliveryDisabled',
  'isBusy'
]
const FLAG_LABEL: Record<FlagField, string> = {
  isOnlineOrderingDisabled: 'onlineOrderingDisabled',
  isPickupDisabled: 'pickupDisabled',
  isDeliveryDisabled: 'deliveryDisabled',
  isBusy: 'busy'
}
/** Label key of each text field. */
const FIELD_LABEL: Record<TextField, string> = {
  nameAr: 'RESTAURANTS.edit.branchInfo.nameAr',
  name: 'RESTAURANTS.edit.branchInfo.nameEn',
  addressAr: 'RESTAURANTS.edit.branchInfo.addressAr',
  address: 'RESTAURANTS.edit.branchInfo.addressEn',
  phoneNumber: 'RESTAURANTS.branch.phone',
  alternativePhoneNumber: 'RESTAURANTS.branch.alternativePhone'
}
const PHONE = /^\+\d{7,16}$/

function valuesOf(b: Branch): BranchInfoValues {
  return {
    nameAr: b.nameAr ?? '',
    name: b.name ?? '',
    addressAr: b.addressAr ?? '',
    address: b.address ?? '',
    phoneNumber: b.phoneNumber ?? '',
    alternativePhoneNumber: b.alternativePhoneNumber ?? '',
    isOnlineOrderingDisabled: b.isOnlineOrderingDisabled,
    isPickupDisabled: b.isPickupDisabled,
    isDeliveryDisabled: b.isDeliveryDisabled,
    isBusy: b.isBusy
  }
}

/** The text fields as the server stores them (trimmed). */
function trimValues(v: BranchInfoValues): BranchInfoValues {
  const out = { ...v }
  for (const f of TEXT_FIELDS) out[f] = v[f].trim()
  return out
}

/** Error key (under `RESTAURANTS.edit.branchInfo.errors`) or null. */
function validate(field: TextField, raw: string): string | null {
  const v = raw.trim()
  switch (field) {
    case 'nameAr':
    case 'name':
      return v.length < 2 || v.length > 100 ? 'name' : null
    case 'addressAr':
    case 'address':
      return v.length > 300 ? 'address' : null
    default:
      return v !== '' && !PHONE.test(v) ? 'phone' : null
  }
}

/**
 * Edit form of the branch information (names, addresses, phones and the four
 * branch flags). City, governorate, country, main and disabled are read-only
 * and never sent. Validators run on changed fields only; the four flags are
 * always sent.
 */
@Component({
  selector: 'app-branch-info-edit',
  imports: [
    CheckboxModule,
    FormSaveBarComponent,
    FormsModule,
    InputTextModule,
    TranslocoDirective
  ],
  templateUrl: './branch-info-edit.component.html',
  styleUrl: './branch-edit-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchInfoEditComponent {
  protected readonly edit = inject(EditStore)
  private readonly transloco = inject(TranslocoService)

  readonly branch = input.required<Branch>()

  protected readonly textFields = TEXT_FIELDS
  protected readonly flags = FLAGS
  protected readonly flagLabel = FLAG_LABEL
  protected readonly fieldLabel = FIELD_LABEL

  private readonly key = computed(() => `branch:${this.branch().id}`)
  protected readonly state = computed(() =>
    this.edit.sectionState(this.key())()
  )
  private readonly model = editFormModel(
    () => valuesOf(this.branch()),
    trimValues
  )
  protected readonly values = this.model.values
  protected readonly changed = this.model.changed

  /** Inline error key per changed text field (changed fields only). */
  protected readonly errors = computed(() => {
    const v = this.values()
    const base = this.model.baseline()
    const out: Partial<Record<TextField, string>> = {}
    for (const f of TEXT_FIELDS) {
      if (v[f] === base[f]) continue
      const e = validate(f, v[f])
      if (e) out[f] = e
    }
    return out
  })
  protected readonly canSave = computed(
    () => this.changed() && Object.keys(this.errors()).length === 0
  )

  private readonly serverErrors = computed(() => {
    const key = this.key()
    return Object.fromEntries(
      TEXT_FIELDS.map((f) => [f, this.edit.fieldError(key, f)])
    ) as Record<TextField, Signal<string | null>>
  })

  constructor() {
    effect(() => {
      const changed = this.changed()
      const key = this.key()
      untracked(() => {
        if (changed) {
          this.edit.markDirty(key, {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.branchInfo'
            ),
            getText: () => this.typedText()
          })
        } else {
          this.edit.markPristine(key)
        }
      })
    })
  }

  /** Typed text plus the four flags (translated, on or off). */
  private typedText(): string {
    const v = this.values()
    const on = this.transloco.translate('RESTAURANTS.settings.on')
    const off = this.transloco.translate('RESTAURANTS.settings.off')
    const flags = FLAGS.map(
      (f) =>
        `${this.transloco.translate('RESTAURANTS.branch.flags.' + FLAG_LABEL[f])}: ${v[f] ? on : off}`
    )
    return [
      ...TEXT_FIELDS.map((f) => v[f]).filter((x) => x.trim() !== ''),
      ...flags
    ].join('\n')
  }

  protected serverError(field: TextField): string | null {
    return this.serverErrors()[field]()
  }

  protected isPhone(field: TextField): boolean {
    return field === 'phoneNumber' || field === 'alternativePhoneNumber'
  }

  protected onText(field: TextField, event: Event): void {
    this.model.patch({ [field]: (event.target as HTMLInputElement).value })
  }

  protected onFlag(field: FlagField, on: boolean): void {
    this.model.patch({ [field]: on })
  }

  protected reset(): void {
    this.model.reset()
    this.edit.markPristine(this.key())
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return
    const v = this.values()
    const id = this.branch().id
    await this.edit.save(this.key(), 'branch', (api, grantId) =>
      api.updateBranchInfo(
        grantId,
        id,
        toBranchInfoRequest({
          ...v,
          nameAr: v.nameAr.trim(),
          name: v.name.trim(),
          addressAr: v.addressAr.trim(),
          address: v.address.trim(),
          phoneNumber: v.phoneNumber.trim(),
          alternativePhoneNumber: v.alternativePhoneNumber.trim()
        })
      )
    )
  }
}
