import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { resolveErrorKey } from '@shared/components/error-key'
import { LineChartComponent } from '@shared/components/line-chart/line-chart.component'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import { VizCardComponent } from '@shared/components/viz-card/viz-card.component'
import { PlanSummaryCardComponent } from './plan-summary-card/plan-summary-card.component'
import { UsersFiguresComponent } from './users-figures/users-figures.component'
import {
  UsersFilters,
  UsersFiltersComponent
} from './users-filters/users-filters.component'
import { UsersTableComponent } from './users-table/users-table.component'
import { toSignUpsChart } from './users.mappers'
import { UsersStore } from './users.store'

/**
 * Users (spec 001 US4): figures, paid/free card, sign-ups chart and a
 * filterable table. Every section loads, fails and retries on its own.
 */
@Component({
  selector: 'app-users-page',
  imports: [
    LineChartComponent,
    PeriodFilterComponent,
    PlanSummaryCardComponent,
    TranslocoDirective,
    UsersFiguresComponent,
    UsersFiltersComponent,
    UsersTableComponent,
    VizCardComponent
  ],
  templateUrl: './users.page.html',
  styleUrl: './users.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsersPageComponent {
  protected readonly store = inject(UsersStore)
  private readonly transloco = inject(TranslocoService)

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  /** Changes when the language or its loaded text changes. */
  private readonly tick = injectTranslationTick()

  protected readonly chart = computed(() => {
    const series = this.store.signUps().data
    this.tick()
    return series
      ? toSignUpsChart(series, {
          lang: this.lang(),
          series:
            translateIfLoaded(this.transloco, 'USERS.signUpsChart.series') ?? ''
        })
      : null
  })

  /** The applied filters as the filter bar's model. */
  protected readonly filters = computed<UsersFilters>(() => {
    const out: UsersFilters = {}
    const q = this.store.searchText().trim()
    if (q) out.q = q
    const userType = this.store.userType()
    if (userType) out.userType = userType
    if (this.store.roles().length > 0) out.roles = [...this.store.roles()]
    const restaurantId = this.store.restaurantId()
    if (restaurantId) out.restaurantId = restaurantId
    const plan = this.store.plan()
    if (plan) out.plan = plan
    const from = this.store.signedUpFrom()
    const to = this.store.signedUpTo()
    if (from && to) {
      out.signedUpFrom = from
      out.signedUpTo = to
    }
    const blocked = this.store.isBlocked()
    if (blocked !== null) out.isBlocked = blocked
    return out
  })

  protected readonly dateErrorKey = computed(() => {
    const code = this.store.dateErrorCode()
    return code ? resolveErrorKey(this.transloco, code) : null
  })

  /** Calls a store setter only for the values that really changed. */
  protected onFilters(next: UsersFilters): void {
    const s = this.store
    const cur = this.filters()
    if ((next.q ?? '') !== (cur.q ?? '')) s.setSearchText(next.q ?? '')
    if (next.userType !== cur.userType) s.setUserType(next.userType ?? null)
    if ((next.roles ?? []).join('|') !== (cur.roles ?? []).join('|')) {
      s.setRoles(next.roles ?? [])
    }
    if (next.restaurantId !== cur.restaurantId) {
      s.setRestaurantId(next.restaurantId ?? null)
    }
    if (next.plan !== cur.plan) s.setPlan(next.plan ?? null)
    if (next.isBlocked !== cur.isBlocked) s.setIsBlocked(next.isBlocked ?? null)
    if (
      next.signedUpFrom !== cur.signedUpFrom ||
      next.signedUpTo !== cur.signedUpTo
    ) {
      s.setSignedUpRange(next.signedUpFrom ?? null, next.signedUpTo ?? null)
    }
  }
}
