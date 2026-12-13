import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { TableModule } from 'primeng/table'
import { TooltipModule } from 'primeng/tooltip'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { StatTileComponent } from '@shared/components/stat-tile/stat-tile.component'
import type { ResourceStatus } from '@shared/models/resource'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import type {
  DataQualityCheck,
  RevenueDataQuality
} from '../data-quality-api.types'
import { toDataQualityView } from '../data-quality.mappers'
import { DataQualityEntityChipComponent } from '../data-quality-badges/data-quality-entity-chip.component'
import { DataQualitySeverityBadgeComponent } from '../data-quality-badges/data-quality-severity-badge.component'
import { DataQualityCheckInfoDialogComponent } from '../data-quality-check-info-dialog/data-quality-check-info-dialog.component'
import { DataQualityItemsPanelComponent } from '../data-quality-items-panel/data-quality-items-panel.component'

/**
 * The data quality page body: four summary tiles, two tables
 * (payments; operations = payment sessions and add-on purchases together) and, below them, the rows of
 * the check the user opened. Only visible checks are shown or counted (see
 * `data-quality.hidden-checks.ts`). Its own skeleton, error and Retry.
 */
@Component({
  selector: 'app-data-quality-card',
  imports: [
    ButtonModule,
    DataQualityCheckInfoDialogComponent,
    DataQualityEntityChipComponent,
    DataQualityItemsPanelComponent,
    DataQualitySeverityBadgeComponent,
    ListStateComponent,
    MoneyPipe,
    StatTileComponent,
    TableModule,
    TooltipModule,
    TranslocoDirective
  ],
  templateUrl: './data-quality-card.component.html',
  styleUrl: './data-quality-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityCardComponent {
  readonly report = input<RevenueDataQuality | null>(null)
  readonly status = input<ResourceStatus>('loading')
  readonly errorCode = input<string | null>(null)

  readonly retry = output<void>()

  protected readonly view = computed(() => {
    const r = this.report()
    return r ? toDataQualityView(r) : null
  })

  /** The check whose rows are open; any reload of the data closes it. */
  protected readonly selected = linkedSignal<
    { report: RevenueDataQuality | null; status: ResourceStatus },
    DataQualityCheck | null
  >({
    source: () => ({ report: this.report(), status: this.status() }),
    computation: () => null
  })

  /** The check whose explanation dialog is open (one dialog for the page). */
  protected readonly info = signal<DataQualityCheck | null>(null)
  private infoTrigger: HTMLElement | null = null

  protected openInfo(check: DataQualityCheck, event: Event): void {
    this.infoTrigger = event.currentTarget as HTMLElement
    this.info.set(check)
  }

  /** The dialog is gone: focus goes back to the "?" button that opened it. */
  protected returnFocus(): void {
    this.infoTrigger?.focus()
    this.infoTrigger = null
  }
}
