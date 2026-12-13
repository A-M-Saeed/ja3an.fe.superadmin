import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  untracked
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { TableModule } from 'primeng/table'
import type { Subscription } from 'rxjs'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import { connectResource, createResource } from '@shared/models/resource'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import { DATA_QUALITY_API } from '../data-quality-api'
import {
  DataQualityCode,
  DataQualityEntity,
  DataQualityItemsPage
} from '../data-quality-api.types'
import {
  addonKindKey,
  cancelKindKey,
  changeKindKey,
  hasLinkedAmount,
  itemColumns,
  itemRailKey,
  itemStatusKey,
  shortId
} from '../data-quality.mappers'

/** Page sizes the user may choose; the backend accepts 50 at most. */
export const ITEMS_PAGE_SIZES: readonly number[] = [10, 25, 50]
const DEFAULT_ITEMS_PAGE_SIZE = 10

/**
 * The rows behind one data quality check, paged on the server, shown inline
 * below the tables. Loads its own page (loading, empty, error with Retry)
 * straight from the data quality API, so a failure here never touches the
 * summary. The columns depend on the entity of the check. Everything is
 * rendered as plain text.
 */
@Component({
  selector: 'app-data-quality-items-panel',
  imports: [
    AppDatePipe,
    ButtonModule,
    ListStateComponent,
    MoneyPipe,
    NgTemplateOutlet,
    PaginatorComponent,
    TableModule,
    TranslocoDirective
  ],
  templateUrl: './data-quality-items-panel.component.html',
  styleUrl: './data-quality-items-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityItemsPanelComponent {
  private readonly api = inject(DATA_QUALITY_API)
  private readonly transloco = inject(TranslocoService)
  private readonly destroyRef = inject(DestroyRef)
  private sub: Subscription | null = null
  private loadedCode: DataQualityCode | null = null

  readonly code = input.required<DataQualityCode>()
  readonly entity = input.required<DataQualityEntity>()
  /** The range of the summary the check belongs to. */
  readonly from = input.required<string>()
  readonly to = input.required<string>()
  /** Currency of the summary, for the linked payment amounts. */
  readonly currency = input<string | null>(null)

  readonly closed = output<void>()

  /** Another check starts again on page 1 with the default size. */
  protected readonly pageNumber = linkedSignal({
    source: this.code,
    computation: () => 1
  })
  protected readonly pageSize = linkedSignal({
    source: this.code,
    computation: () => DEFAULT_ITEMS_PAGE_SIZE
  })
  protected readonly items = createResource<DataQualityItemsPage>()
  protected readonly pageSizes = ITEMS_PAGE_SIZES
  protected readonly columns = computed(() =>
    itemColumns(this.entity(), this.code())
  )
  protected readonly isEmpty = computed(
    () => this.items().data?.totalCount === 0
  )

  protected readonly shortId = shortId
  protected readonly statusKey = itemStatusKey
  protected readonly railKey = itemRailKey
  protected readonly addonKindKey = addonKindKey
  protected readonly hasLinkedAmount = hasLinkedAmount
  protected readonly changeKindKey = changeKindKey
  protected readonly cancelKindKey = cancelKindKey

  /** Plural form of the title key (DATA_QUALITY.items.title.*). */
  protected titleForm(count: number): string {
    const form = new Intl.PluralRules(this.transloco.getActiveLang()).select(
      count
    )
    return form === 'one' || form === 'two' || form === 'few' ? form : 'other'
  }

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef)
    afterNextRender(() =>
      host.nativeElement.scrollIntoView?.({ block: 'nearest' })
    )
    this.destroyRef.onDestroy(() => this.sub?.unsubscribe())
    effect(() => {
      const code = this.code()
      const from = this.from()
      const to = this.to()
      const pageNumber = this.pageNumber()
      const pageSize = this.pageSize()
      untracked(() => this.load(code, from, to, pageNumber, pageSize))
    })
  }

  protected retry(): void {
    this.load(
      this.code(),
      this.from(),
      this.to(),
      this.pageNumber(),
      this.pageSize()
    )
  }

  private load(
    code: DataQualityCode,
    from: string,
    to: string,
    pageNumber: number,
    pageSize: number
  ): void {
    if (this.loadedCode !== code) {
      // Never show the columns of another check while the new rows load.
      this.items.set({ status: 'idle', data: null, errorCode: null })
      this.loadedCode = code
    }
    this.sub = connectResource(
      this.items,
      this.api.getDataQualityItems(code, { from, to, pageNumber, pageSize })
    )
  }
}
