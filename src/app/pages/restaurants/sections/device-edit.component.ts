import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { InputTextModule } from 'primeng/inputtext'
import { ConfirmService } from '@shared/services/confirm.service'
import { EditStore } from '../edit/edit.store'
import { toDeviceNameRequest } from '../edit/grant-edit-api.mappers'
import type { Device } from '../restaurant-details.types'
import { deviceActiveState } from '../restaurants.mappers'
import { editFormModel } from './edit-form-model'
import { FormSaveBarComponent } from './form-save-bar.component'

/**
 * Edit form of one device: rename (trimmed name, 1 to 60 characters) and
 * Deactivate behind a confirmation. There is no reactivation, and no token,
 * IP or MAC is ever shown.
 */
@Component({
  selector: 'app-device-edit',
  imports: [
    ButtonModule,
    FormSaveBarComponent,
    InputTextModule,
    TranslocoDirective
  ],
  templateUrl: './device-edit.component.html',
  styleUrl: './branch-edit-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DeviceEditComponent {
  protected readonly edit = inject(EditStore)
  private readonly confirm = inject(ConfirmService)
  private readonly transloco = inject(TranslocoService)

  readonly device = input.required<Device>()

  private readonly key = computed(() => `device:${this.device().id}`)
  private readonly deactivateKey = computed(
    () => `device:${this.device().id}:deactivate`
  )
  protected readonly state = computed(() =>
    this.edit.sectionState(this.key())()
  )
  protected readonly deactivateState = computed(() =>
    this.edit.sectionState(this.deactivateKey())()
  )
  private readonly model = editFormModel(
    () => ({ name: this.device().name ?? '' }),
    (v) => ({ name: v.name.trim() })
  )
  protected readonly name = computed(() => this.model.values().name)
  protected readonly changed = this.model.changed
  protected readonly isActive = computed(
    () => deviceActiveState(this.device()) === 'active'
  )

  /** Shown for a changed name only. */
  protected readonly nameError = computed(() => {
    const trimmed = this.name().trim()
    return this.changed() && (trimmed.length < 1 || trimmed.length > 60)
  })
  protected readonly canSave = computed(
    () => this.changed() && !this.nameError()
  )
  protected readonly nameServerError = computed(() =>
    this.edit.fieldError(this.key(), 'name')()
  )

  constructor() {
    effect(() => {
      const changed = this.changed()
      const key = this.key()
      untracked(() => {
        if (changed) {
          this.edit.markDirty(key, {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.device'
            ),
            getText: () => this.name()
          })
        } else {
          this.edit.markPristine(key)
        }
      })
    })
  }

  protected onName(event: Event): void {
    this.model.patch({ name: (event.target as HTMLInputElement).value })
  }

  protected reset(): void {
    this.model.reset()
    this.edit.markPristine(this.key())
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return
    const body = toDeviceNameRequest(this.name())
    const id = this.device().id
    await this.edit.save(this.key(), 'device', (api, grantId) =>
      api.renameDevice(grantId, id, body)
    )
  }

  protected async deactivate(): Promise<void> {
    if (!this.isActive()) return
    const ok = await this.confirm.confirm({
      header: 'RESTAURANTS.edit.device.deactivateTitle',
      message: 'RESTAURANTS.edit.device.deactivateWarning',
      acceptLabel: 'RESTAURANTS.edit.device.deactivate',
      focus: 'reject',
      danger: true
    })
    if (!ok) return
    const id = this.device().id
    await this.edit.save(this.deactivateKey(), 'device', (api, grantId) =>
      api.deactivateDevice(grantId, id)
    )
  }
}
