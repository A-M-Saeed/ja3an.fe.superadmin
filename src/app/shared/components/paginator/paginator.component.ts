import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { PaginatorModule, PaginatorState } from 'primeng/paginator'

/** Page-size choices of every paginated list. */
export const PAGE_SIZES: readonly number[] = [10, 20, 50]
export const DEFAULT_PAGE_SIZE = 20

const LRI = '\u2066'
const PDI = '\u2069'

/** Keeps `text` (digits and a dash) in left-to-right order in RTL text. */
function isolate(text: string): string {
  return `${LRI}${text}${PDI}`
}

/**
 * Wraps `p-paginator`. The models are 1-based (`pageNumber`) as the API
 * expects; PrimeNG's 0-based `first`/`rows` stay internal.
 */
@Component({
  selector: 'app-paginator',
  imports: [PaginatorModule, TranslocoDirective],
  templateUrl: './paginator.component.html',
  styleUrl: './paginator.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaginatorComponent {
  /** 1-based current page. */
  readonly pageNumber = model(1)
  readonly pageSize = model(DEFAULT_PAGE_SIZE)
  readonly totalCount = input(0)

  protected readonly pageSizes = [...PAGE_SIZES]
  /** PrimeNG's 0-based index of the first row. */
  protected readonly first = computed(
    () => (Math.max(1, this.pageNumber()) - 1) * this.pageSize()
  )
  /**
   * Plain Latin numbers. Each numeric part is wrapped in a left-to-right
   * isolate (LRI ... PDI) so it keeps its digit order inside Arabic text.
   */
  protected readonly range = computed(() => {
    const total = this.totalCount()
    if (total <= 0) {
      return { range: isolate('0-0'), total: isolate('0') }
    }
    const from = Math.min(this.first(), total - 1) + 1
    const to = Math.min(from + this.pageSize() - 1, total)
    return { range: isolate(`${from}-${to}`), total: isolate(String(total)) }
  })

  protected onPageChange(event: PaginatorState): void {
    const rows = event.rows ?? this.pageSize()
    if (rows !== this.pageSize()) {
      // PrimeNG reports `first` of the OLD page here: never derive the page
      // from it. A new page size always goes back to page 1; setting the size
      // first lets the owner reset the page in that one load.
      this.pageSize.set(rows)
      this.pageNumber.set(1)
      return
    }
    this.pageNumber.set(Math.floor((event.first ?? 0) / rows) + 1)
  }
}
