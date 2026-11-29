import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { StatTileComponent } from '@shared/components/stat-tile/stat-tile.component'
import type { ResourceStatus } from '@shared/models/resource'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import type { PlanSummary } from '../users-api.types'

/**
 * Paid and free restaurant-user counts with the `asOf` time. Independent of
 * the rest of the page: its own skeleton (the call takes about 6 s) and its
 * own error with Retry, which only this card's `retry` output reloads.
 */
@Component({
  selector: 'app-plan-summary-card',
  imports: [
    AppDatePipe,
    ListStateComponent,
    StatTileComponent,
    TranslocoDirective
  ],
  templateUrl: './plan-summary-card.component.html',
  styleUrl: './plan-summary-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlanSummaryCardComponent {
  readonly plan = input<PlanSummary | null>(null)
  readonly status = input<ResourceStatus>('loading')
  readonly errorCode = input<string | null>(null)

  readonly retry = output<void>()
}
