import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import type { Subscription } from 'rxjs'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import { connectResource, createResource } from '@shared/models/resource'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import type { RevenueQuery } from '../../revenue/revenue-api.types'
import { DATA_QUALITY_API } from '../data-quality-api'
import {
  DataQualityCode,
  DataQualityItemsPage
} from '../data-quality-api.types'
import {
  DATA_QUALITY_DETAIL_CODES,
  itemDetail,
  itemStatusKey,
  shortPaymentId
} from '../data-quality.mappers'

const DIALOG_PAGE_SIZE = 10

/**
 * The payments behind one data quality check, paged. Loads its own page
 * (loading, empty, error with Retry) straight from the data quality API, so a
 * failure here never touches the rest of the data quality page. Everything is
 * rendered as plain text.
 */
@Component({
  selector: 'app-data-quality-items-dialog',
  imports: [
    AppDatePipe,
    ButtonModule,
    DialogModule,
    ListStateComponent,
    MoneyPipe,
    PaginatorComponent,
    TranslocoDirective
  ],
  templateUrl: './data-quality-items-dialog.component.html',
  styleUrl: './data-quality-items-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityItemsDialogComponent {
  private readonly api = inject(DATA_QUALITY_API)
  private readonly destroyRef = inject(DestroyRef)
  private sub: Subscription | null = null

  readonly visible = model(false)
  readonly code = input<DataQualityCode | null>(null)
  /** The period of the report the check belongs to. */
  readonly period = input<RevenueQuery | null>(null)

  protected readonly pageNumber = signal(1)
  protected readonly pageSize = signal(DIALOG_PAGE_SIZE)
  protected readonly items = createResource<DataQualityItemsPage>()
  protected readonly showDetail = computed(() => {
    const code = this.code()
    return code !== null && DATA_QUALITY_DETAIL_CODES.includes(code)
  })
  protected readonly isEmpty = computed(
    () => this.items().data?.totalCount === 0
  )

  protected readonly shortId = shortPaymentId
  protected readonly statusKey = itemStatusKey
  protected readonly detailOf = itemDetail

  constructor() {
    this.destroyRef.onDestroy(() => this.sub?.unsubscribe())
    effect(() => {
      const visible = this.visible()
      const code = this.code()
      const period = this.period()
      const pageNumber = this.pageNumber()
      const pageSize = this.pageSize()
      if (!visible || !code || !period) return
      untracked(() => this.load(code, period, pageNumber, pageSize))
    })
  }

  protected retry(): void {
    const code = this.code()
    const period = this.period()
    if (!code || !period) return
    this.load(code, period, this.pageNumber(), this.pageSize())
  }

  protected onVisibleChange(visible: boolean): void {
    this.visible.set(visible)
    if (visible) return
    this.sub?.unsubscribe()
    this.sub = null
    this.pageNumber.set(1)
    this.pageSize.set(DIALOG_PAGE_SIZE)
    this.items.set({ status: 'idle', data: null, errorCode: null })
  }

  private load(
    code: DataQualityCode,
    period: RevenueQuery,
    pageNumber: number,
    pageSize: number
  ): void {
    this.sub = connectResource(
      this.items,
      this.api.getDataQualityItems(code, {
        from: period.from,
        to: period.to,
        pageNumber,
        pageSize
      })
    )
  }
}
