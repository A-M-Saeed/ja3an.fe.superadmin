import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import {
  MAX_SEARCH_LENGTH,
  RestaurantsListStore
} from './restaurants-list.store'
import { RestaurantsTableComponent } from './restaurants-table/restaurants-table.component'

/**
 * Restaurants directory (spec 001 US5): search, one table (server sort on name,
 * branches and active), paging. Each row opens the read-only details page.
 */
@Component({
  selector: 'app-restaurants-list-page',
  imports: [
    ButtonModule,
    ListStateComponent,
    PaginatorComponent,
    RestaurantsTableComponent,
    TranslocoDirective
  ],
  templateUrl: './restaurants-list.page.html',
  styleUrl: './restaurants-list.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantsListPageComponent {
  protected readonly store = inject(RestaurantsListStore)
  protected readonly maxSearch = MAX_SEARCH_LENGTH
  protected readonly isEmpty = computed(
    () => this.store.list().data !== null && this.store.items().length === 0
  )

  protected onSearch(event: Event): void {
    this.store.setSearchText((event.target as HTMLInputElement).value)
  }
}
