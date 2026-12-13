import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { DialogModule } from 'primeng/dialog'
import type { DataQualityCheck } from '../data-quality-api.types'
import { DataQualityEntityChipComponent } from '../data-quality-badges/data-quality-entity-chip.component'
import { DataQualitySeverityBadgeComponent } from '../data-quality-badges/data-quality-severity-badge.component'

/**
 * The detailed explanation of one check in a centred modal. One instance for
 * the whole page: the parent passes the selected check (or null = closed).
 * Esc, the close button and the backdrop close it; `closed` fires when the
 * dialog asks to close, `hidden` once it is gone (the parent returns focus
 * to the "?" button there).
 */
@Component({
  selector: 'app-data-quality-check-info-dialog',
  imports: [
    DataQualityEntityChipComponent,
    DataQualitySeverityBadgeComponent,
    DialogModule,
    TranslocoDirective
  ],
  templateUrl: './data-quality-check-info-dialog.component.html',
  styleUrl: './data-quality-check-info-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityCheckInfoDialogComponent {
  readonly check = input<DataQualityCheck | null>(null)

  /**
   * The last non-null check: the content stays while the dialog animates out
   * (`check` is already null then), so it never flashes empty.
   */
  protected readonly shown = linkedSignal<
    DataQualityCheck | null,
    DataQualityCheck | null
  >({
    source: this.check,
    computation: (current, previous) => current ?? previous?.value ?? null
  })

  readonly closed = output<void>()
  readonly hidden = output<void>()

  protected readonly sections = ['what', 'measures', 'why', 'action'] as const
}
