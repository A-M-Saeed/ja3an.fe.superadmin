import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import type { ResourceStatus } from '@shared/models/resource'
import type { FailedAttempts } from '../revenue-api.types'
import { sharePercent, toRailRows } from '../revenue.mappers'

/**
 * Why payments failed in the period: reasons (plain text, truncated with the
 * full text in `title`), payment rails, retried invoices and the restaurants
 * with the most failures. It rides on the summary request, so it loads and
 * fails with the figures and shares their Retry.
 */
@Component({
  selector: 'app-failed-attempts-card',
  imports: [ListStateComponent, TranslocoDirective],
  templateUrl: './failed-attempts-card.component.html',
  styleUrl: './failed-attempts-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FailedAttemptsCardComponent {
  readonly failures = input<FailedAttempts | null>(null)
  readonly status = input<ResourceStatus>('loading')
  readonly errorCode = input<string | null>(null)

  readonly retry = output<void>()

  protected readonly isEmpty = computed(() => this.failures()?.total === 0)
  protected readonly reasons = computed(() =>
    (this.failures()?.byReason ?? []).map((r) => ({
      ...r,
      percent: sharePercent(r.share)
    }))
  )
  protected readonly rails = computed(() =>
    toRailRows(this.failures()?.byRail ?? [])
  )
}
