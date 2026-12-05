import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  inject,
  input
} from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import type { Device } from '../restaurant-details.types'
import { NAME_DASH, deviceActiveState } from '../restaurants.mappers'

/** Context of the per-device edit template (`$implicit` is the device). */
export interface DeviceEditContext {
  $implicit: Device
}

/**
 * Devices of a restaurant. Never shows a token, IP or MAC (the DTO has none).
 * In `mode="edit"` each device renders `deviceEditTemplate` after its
 * read-only details.
 */
@Component({
  selector: 'app-devices-section',
  imports: [AppDatePipe, NgTemplateOutlet, TranslocoDirective],
  templateUrl: './devices-section.component.html',
  styleUrls: ['./section-common.scss', './devices-section.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevicesSectionComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly tick = injectTranslationTick()
  readonly devices = input<readonly Device[] | null>(null)
  readonly mode = input<'view' | 'edit'>('view')
  /** Per-device edit slot (edit mode only). */
  readonly deviceEditTemplate = input<TemplateRef<DeviceEditContext> | null>(
    null
  )

  /** Label of an enum value, or the raw value when its key is absent. */
  protected enumLabel(prefix: string, value: string): string {
    this.tick()
    return translateIfLoaded(this.transloco, `${prefix}.${value}`) ?? value
  }

  /** The device name, or a dash when it has none. */
  protected deviceName(device: Device): string {
    return device.name?.trim() || NAME_DASH
  }

  protected state(device: Device): 'active' | 'inactive' {
    return deviceActiveState(device)
  }
}
