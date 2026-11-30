import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output
} from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { TranslocoDirective } from '@jsverse/transloco'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { StatTileComponent } from '@shared/components/stat-tile/stat-tile.component'
import type { ResourceStatus } from '@shared/models/resource'
import type { UsersSummary } from '../users-api.types'

/**
 * The four owner-page figures: customer accounts (per restaurant, never listed),
 * restaurant owners, restaurant staff and new sign-ups in the period (platform
 * users are shown on the Platform staff page). Presentational: the page passes the summary and its load state.
 * Skeleton tiles while loading, one error with Retry when it failed. No usage
 * time or last-login tile.
 */
@Component({
  selector: 'app-users-figures',
  imports: [
    ListStateComponent,
    NgTemplateOutlet,
    StatTileComponent,
    TranslocoDirective
  ],
  templateUrl: './users-figures.component.html',
  styleUrl: './users-figures.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsersFiguresComponent {
  readonly summary = input<UsersSummary | null>(null)
  readonly status = input<ResourceStatus>('ready')
  readonly errorCode = input<string | null>(null)

  readonly retry = output<void>()

  protected readonly counts = computed(() => this.summary()?.counts ?? null)
  /** No data yet and not failed: draw skeleton tiles. */
  protected readonly showSkeleton = computed(
    () => this.summary() === null && this.status() !== 'error'
  )
}
