import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { Router, RouterLink } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { TableModule } from 'primeng/table'
import { restaurantCountForm } from '../../restaurants-revenue/restaurants-revenue.mappers'
import type {
  RestaurantListItem,
  RestaurantSortBy,
  SortDir
} from '../restaurants-api.types'
import { localizedName, planState } from '../restaurants.mappers'

interface RestaurantRowView {
  item: RestaurantListItem
  name: string
  initial: string
  logo: string | null
  planName: string
  paid: boolean
  branchForm: ReturnType<typeof restaurantCountForm>
}

/**
 * The restaurants list as one table: logo, name (by language), plan, active
 * status and branch count. A row (or its name link) opens the details page.
 * Name, active and branches sort on the server; the plan column does not
 * (plan comes from Kill Bill for one page only).
 */
@Component({
  selector: 'app-restaurants-table',
  imports: [RouterLink, TableModule, TranslocoDirective],
  templateUrl: './restaurants-table.component.html',
  styleUrl: './restaurants-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantsTableComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly router = inject(Router)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  private readonly failedUrls = signal<ReadonlySet<string>>(new Set())

  readonly items = input.required<readonly RestaurantListItem[]>()
  /** `null` is the default order (name, then id). */
  readonly sortBy = input<RestaurantSortBy | null>(null)
  readonly sortDir = input<SortDir>('asc')
  /** A reload runs over these rows: dim them. */
  readonly reloading = input(false)

  /** Emits the restaurant id when its logo fails to load. */
  readonly logoError = output<string>()
  readonly sortChange = output<RestaurantSortBy>()

  protected readonly views = computed<RestaurantRowView[]>(() => {
    const lang = this.lang()
    const failed = this.failedUrls()
    return this.items().map((item) => {
      const name = localizedName(item.nameAr, item.nameEn, lang)
      const url = item.logoUrl || null
      return {
        item,
        name,
        initial: name.charAt(0),
        logo: url && !failed.has(url) ? url : null,
        planName: localizedName(item.planNameAr, item.planNameEn, lang),
        paid: planState(item) === 'paid',
        branchForm: restaurantCountForm(lang, item.branchCount)
      }
    })
  })

  protected ariaSort(
    by: RestaurantSortBy
  ): 'ascending' | 'descending' | 'none' {
    if (this.sortBy() !== by) return 'none'
    return this.sortDir() === 'desc' ? 'descending' : 'ascending'
  }

  protected sortIcon(by: RestaurantSortBy): string {
    if (this.sortBy() !== by) return 'pi pi-sort-alt'
    return this.sortDir() === 'desc'
      ? 'pi pi-sort-amount-down'
      : 'pi pi-sort-amount-up-alt'
  }

  protected onLogoError(item: RestaurantListItem): void {
    const url = item.logoUrl || null
    if (url) this.failedUrls.update((s) => new Set(s).add(url))
    this.logoError.emit(item.id)
  }

  protected open(event: Event, id: string): void {
    // The name link navigates itself.
    if ((event.target as Element | null)?.closest('a')) return
    void this.router.navigate(['/restaurants', id])
  }

  protected onKey(event: KeyboardEvent, id: string): void {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      void this.router.navigate(['/restaurants', id])
    }
  }
}
