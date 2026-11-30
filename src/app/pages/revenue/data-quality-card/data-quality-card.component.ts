import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import type { ResourceStatus } from '@shared/models/resource'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import type { DataQualityCode, RevenueDataQuality } from '../revenue-api.types'
import { toDataQualityView } from '../revenue.mappers'
import { DataQualityItemsDialogComponent } from './data-quality-items-dialog.component'

/**
 * Data quality checks of the payments ledger. All clear is the good state; any
 * count above zero is a warning with the total. Independent of the rest of the
 * page: its own skeleton, error and Retry.
 */
@Component({
  selector: 'app-data-quality-card',
  imports: [
    ButtonModule,
    DataQualityItemsDialogComponent,
    ListStateComponent,
    MoneyPipe,
    NgTemplateOutlet,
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

  /** The check whose explanation is open (one at a time). */
  protected readonly expanded = signal<DataQualityCode | null>(null)
  protected readonly dialogCode = signal<DataQualityCode | null>(null)
  protected readonly dialogOpen = signal(false)
  protected readonly period = computed(() => {
    const r = this.report()
    return r ? { from: r.from, to: r.to } : null
  })

  protected toggle(code: DataQualityCode): void {
    this.expanded.update((open) => (open === code ? null : code))
  }

  protected openItems(code: DataQualityCode): void {
    this.dialogCode.set(code)
    this.dialogOpen.set(true)
  }
}
