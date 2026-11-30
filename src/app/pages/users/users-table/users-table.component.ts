import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { TableModule } from 'primeng/table'
import { displayName } from '@core/restaurant-options/restaurant-name'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import {
  DEFAULT_PAGE_SIZE,
  PaginatorComponent
} from '@shared/components/paginator/paginator.component'
import type { ResourceStatus } from '@shared/models/resource'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import type { UserRow } from '../users-api.types'

/**
 * Restaurant owners (never customers) in a lazy PrimeNG table
 * with server paging. No sort control: the order is fixed by the server. The
 * page owns the data; this component only draws it.
 */
@Component({
  selector: 'app-users-table',
  imports: [
    AppDatePipe,
    ListStateComponent,
    PaginatorComponent,
    RouterLink,
    TableModule,
    TranslocoDirective
  ],
  templateUrl: './users-table.component.html',
  styleUrl: './users-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsersTableComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  /** `null` until a first page arrived; kept (dimmed) while the next loads. */
  readonly rows = input<readonly UserRow[] | null>(null)
  readonly totalCount = input(0)
  readonly status = input<ResourceStatus>('ready')
  readonly errorCode = input<string | null>(null)
  /** 1-based page (`[(pageNumber)]`). */
  readonly pageNumber = model(1)
  readonly pageSize = model(DEFAULT_PAGE_SIZE)

  readonly retry = output<void>()

  protected readonly hasData = computed(() => this.rows() !== null)
  protected readonly isEmpty = computed(() => (this.rows()?.length ?? 0) === 0)
  protected readonly list = computed(() => [...(this.rows() ?? [])])

  protected restaurantName(row: UserRow): string | null {
    if (!row.restaurantId && !row.restaurantNameAr && !row.restaurantNameEn) {
      return null
    }
    return (
      displayName(
        { nameAr: row.restaurantNameAr, nameEn: row.restaurantNameEn },
        this.lang()
      ) || null
    )
  }

  protected hasRestaurant(row: UserRow): boolean {
    return !!(row.restaurantId || row.restaurantNameAr || row.restaurantNameEn)
  }
}
