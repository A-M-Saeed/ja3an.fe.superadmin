import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core'
import type { ResourceStatus } from '@shared/models/resource'
import { ListStateComponent } from '../list-state/list-state.component'

let nextId = 0

/**
 * Chart shell: title, loading placeholder, empty message, error with Retry and
 * a visually hidden data table fallback. Project the chart as content and the
 * accessible table with the `vizTable` attribute:
 * `<table vizTable>...</table>`.
 */
@Component({
  selector: 'app-viz-card',
  imports: [ListStateComponent],
  templateUrl: './viz-card.component.html',
  styleUrl: './viz-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class VizCardComponent {
  readonly title = input.required<string>()
  readonly status = input<ResourceStatus>('idle')
  /** `Resource.data !== null`. */
  readonly hasData = input(false)
  /** Data exists but there is nothing to draw (renders the empty message). */
  readonly isEmpty = input(false)
  readonly errorCode = input<string | null>(null)
  /** Translated empty message; defaults to `COMMON.empty`. */
  readonly emptyText = input<string | null>(null)
  /** Height of the loading placeholder. */
  readonly skeletonHeight = input('16rem')

  readonly retry = output<void>()

  protected readonly titleId = `sa-viz-card-${nextId++}`
}
