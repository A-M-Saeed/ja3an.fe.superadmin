import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SelectButtonModule } from 'primeng/selectbutton'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import { RestaurantCardComponent } from './restaurant-card/restaurant-card.component'
import { RestaurantRowComponent } from './restaurant-row/restaurant-row.component'
import {
  MAX_SEARCH_LENGTH,
  RestaurantsListStore,
  RestaurantsViewMode
} from './restaurants-list.store'

/**
 * Restaurants directory (spec 001 US5): search, cards or rows (remembered),
 * paging. Each card or row opens the read-only details page.
 */
@Component({
  selector: 'app-restaurants-list-page',
  imports: [
    ButtonModule,
    FormsModule,
    ListStateComponent,
    PaginatorComponent,
    RestaurantCardComponent,
    RestaurantRowComponent,
    SelectButtonModule,
    TranslocoDirective
  ],
  templateUrl: './restaurants-list.page.html',
  styleUrl: './restaurants-list.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantsListPageComponent {
  protected readonly store = inject(RestaurantsListStore)
  protected readonly maxSearch = MAX_SEARCH_LENGTH
  protected readonly modes: RestaurantsViewMode[] = ['cards', 'rows']
  protected readonly isEmpty = computed(
    () => this.store.list().data !== null && this.store.items().length === 0
  )

  protected onSearch(event: Event): void {
    this.store.setSearchText((event.target as HTMLInputElement).value)
  }
}
