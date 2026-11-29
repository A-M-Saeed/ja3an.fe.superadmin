import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import { CurrencySelectComponent } from '@shared/components/currency-select/currency-select.component'
import { resolveErrorKey } from '@shared/components/error-key'
import { LineChartComponent } from '@shared/components/line-chart/line-chart.component'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import { RestaurantPickerComponent } from '@shared/components/restaurant-picker/restaurant-picker.component'
import { StatTileComponent } from '@shared/components/stat-tile/stat-tile.component'
import { VizCardComponent } from '@shared/components/viz-card/viz-card.component'
import { BranchFilterComponent } from './branch-filter/branch-filter.component'
import {
  fillCount,
  isSalesEmpty,
  restaurantCountForm,
  toSalesLineChart
} from './restaurants-sales.mappers'
import { RestaurantsSalesStore } from './restaurants-sales.store'

type Texts = Record<string, unknown>

/** Restaurants sales (spec 001 US3): two line charts and two totals. */
@Component({
  selector: 'app-restaurants-sales-page',
  imports: [
    BranchFilterComponent,
    ButtonModule,
    CurrencySelectComponent,
    LineChartComponent,
    PeriodFilterComponent,
    RestaurantPickerComponent,
    SkeletonModule,
    StatTileComponent,
    TranslocoDirective,
    VizCardComponent
  ],
  templateUrl: './restaurants-sales.page.html',
  styleUrl: './restaurants-sales.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantsSalesPageComponent {
  protected readonly store = inject(RestaurantsSalesStore)
  private readonly transloco = inject(TranslocoService)

  private readonly text = toSignal(
    this.transloco.selectTranslateObject('SALES'),
    { initialValue: {} as Texts }
  )
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  private str(key: string): string {
    return String(this.text()[key] ?? key)
  }

  protected readonly result = computed(() => this.store.sales().data)
  protected readonly isEmpty = computed(() => {
    const r = this.result()
    return r !== null && isSalesEmpty(r)
  })
  protected readonly isHourly = computed(
    () => this.result()?.granularity === 'hour'
  )

  private lineData(metric: 'sales' | 'netSales') {
    const r = this.result()
    return r
      ? toSalesLineChart(r, metric, {
          lang: this.lang(),
          average: this.str('average'),
          unnamed: this.str('unnamed')
        })
      : null
  }

  protected readonly salesData = computed(() => this.lineData('sales'))
  protected readonly netSalesData = computed(() => this.lineData('netSales'))

  /** "total of N restaurants" from the server count, in its plural form. */
  protected readonly countText = computed(() => {
    const r = this.result()
    if (!r) return null
    const forms = (this.text()['totalOfRestaurants'] ?? {}) as Texts
    const count = r.totals.restaurantCount
    const form = restaurantCountForm(this.lang(), count)
    return fillCount(String(forms[form] ?? ''), count)
  })

  protected readonly salesFailed = computed(
    () => this.store.sales().status === 'error'
  )
  protected readonly salesErrorKey = computed(() =>
    resolveErrorKey(this.transloco, this.store.sales().errorCode)
  )
  protected readonly optionsErrorKey = computed(() =>
    resolveErrorKey(this.transloco, this.store.options().errorCode)
  )
  protected readonly branchesErrorKey = computed(() =>
    resolveErrorKey(this.transloco, this.store.branches().errorCode)
  )
}
