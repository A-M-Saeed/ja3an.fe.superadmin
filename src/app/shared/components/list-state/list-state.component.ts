import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import type { ResourceStatus } from '@shared/models/resource'
import { resolveErrorKey } from '../error-key'

export type ListStateView = 'skeleton' | 'error' | 'empty' | 'content'

/**
 * The view for a card or list (data-model.md "Page and card load state"):
 * first load shows a skeleton, a failure without data shows the error, a
 * reload over data keeps it (dimmed) and a failed reload keeps it too, with
 * the error and Retry beside it.
 */
export function listStateView(
  status: ResourceStatus,
  hasData: boolean,
  isEmpty: boolean
): ListStateView {
  if (!hasData) {
    return status === 'error' ? 'error' : 'skeleton'
  }
  return isEmpty ? 'empty' : 'content'
}

/**
 * One component for loading, error with Retry and empty states of every list,
 * table and card. Project the ready content; it is shown when data exists and
 * is not empty.
 */
@Component({
  selector: 'app-list-state',
  imports: [ButtonModule, SkeletonModule, TranslocoDirective],
  templateUrl: './list-state.component.html',
  styleUrl: './list-state.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListStateComponent {
  private readonly transloco = inject(TranslocoService)

  /** `Resource.status`. */
  readonly status = input<ResourceStatus>('idle')
  /** `Resource.data !== null`: data from an earlier load is available. */
  readonly hasData = input(false)
  /** Data exists but there is nothing to list or draw. */
  readonly isEmpty = input(false)
  /** `Resource.errorCode` (an `ERRORS.<code>` key); unknown codes fall back. */
  readonly errorCode = input<string | null>(null)
  /** Translated empty text; defaults to `COMMON.empty`. */
  readonly emptyText = input<string | null>(null)
  /** Skeleton shape: stacked rows or one block (charts). */
  readonly skeleton = input<'rows' | 'block'>('rows')
  readonly skeletonRows = input(3)
  readonly skeletonHeight = input('14rem')
  readonly compact = input(false)

  readonly retry = output<void>()

  protected readonly view = computed(() =>
    listStateView(this.status(), this.hasData(), this.isEmpty())
  )
  /** A reload runs over data already shown. */
  protected readonly reloading = computed(
    () => this.status() === 'loading' && this.hasData()
  )
  /** A failed reload over data already shown. */
  protected readonly staleError = computed(
    () => this.status() === 'error' && this.hasData()
  )
  protected readonly errorKey = computed(() =>
    resolveErrorKey(this.transloco, this.errorCode())
  )
  protected readonly rows = computed(() =>
    Array.from({ length: Math.max(1, this.skeletonRows()) }, (_, i) => i)
  )
}
