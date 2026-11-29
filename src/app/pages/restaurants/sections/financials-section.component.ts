import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { TableModule } from 'primeng/table'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import type { Shift } from '../restaurant-financials.types'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import { localizedName } from '../restaurants.mappers'

const KNOWN_STATUSES = ['Open', 'Closed', 'PendingApproval']

/**
 * Shifts and expenses of one restaurant for its own period (read-only). Uses
 * the page-scoped `RestaurantFinancialsStore`; loads, fails and retries
 * independently of the six detail sections. Totals come from the response.
 */
@Component({
  selector: 'app-financials-section',
  imports: [
    AppDatePipe,
    ButtonModule,
    MoneyPipe,
    PeriodFilterComponent,
    TableModule,
    TranslocoDirective
  ],
  templateUrl: './financials-section.component.html',
  styleUrls: ['./section-common.scss', './financials-section.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FinancialsSectionComponent {
  protected readonly store = inject(RestaurantFinancialsStore)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly readOnlyReason = input<string | null>(null)

  protected readonly shifts = computed(() => [...this.store.shifts()])
  protected readonly expenses = computed(() => [...this.store.expenses()])
  protected readonly loading = computed(
    () =>
      this.store.financials().data === null &&
      this.store.financials().status !== 'error'
  )

  protected branchName(shift: Shift): string {
    return localizedName(shift.branchNameAr, shift.branchNameEn, this.lang())
  }

  /** Optional wire fields may be null or absent. */
  protected missing(value: number | null | undefined): boolean {
    return value === null || value === undefined
  }

  protected isOpen(shift: Shift): boolean {
    return shift.status === 'Open'
  }

  protected statusKey(shift: Shift): string | null {
    return KNOWN_STATUSES.includes(shift.status) ? shift.status : null
  }
}
