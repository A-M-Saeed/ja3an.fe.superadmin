import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { DialogModule } from 'primeng/dialog'
import type { DataQualitySeverity } from '../data-quality-api.types'
import { DataQualitySeverityBadgeComponent } from '../data-quality-badges/data-quality-severity-badge.component'

/** "About this page": what the page is and how to read it, in a modal. */
@Component({
  selector: 'app-data-quality-about-dialog',
  imports: [
    DataQualitySeverityBadgeComponent,
    DialogModule,
    TranslocoDirective
  ],
  templateUrl: './data-quality-about-dialog.component.html',
  styleUrl: './data-quality-about-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityAboutDialogComponent {
  readonly visible = input(false)

  readonly closed = output<void>()
  readonly hidden = output<void>()

  /** The states a reader sees (`info` is never shown by a visible check). */
  protected readonly states: readonly (DataQualitySeverity | 'ok')[] = [
    'critical',
    'warning',
    'ok'
  ]
}
