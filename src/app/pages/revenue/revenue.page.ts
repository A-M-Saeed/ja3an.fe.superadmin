import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { BarChartComponent } from '@shared/components/bar-chart/bar-chart.component'
import { LineChartComponent } from '@shared/components/line-chart/line-chart.component'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import { VizCardComponent } from '@shared/components/viz-card/viz-card.component'
import { DataQualityCardComponent } from './data-quality-card/data-quality-card.component'
import { FailedAttemptsCardComponent } from './failed-attempts-card/failed-attempts-card.component'
import { RevenueFiguresComponent } from './revenue-figures/revenue-figures.component'
import {
  PAYMENT_TYPE_KEYS,
  RevenuePaymentTypeLabels,
  isSeriesEmpty,
  toBarChartData,
  toLineChartData
} from './revenue.mappers'
import { RevenueStore } from './revenue.store'

type Texts = Record<string, unknown>

/** Platform revenue (spec 001 US2): figures and two charts for a period. */
@Component({
  selector: 'app-revenue-page',
  imports: [
    BarChartComponent,
    DataQualityCardComponent,
    FailedAttemptsCardComponent,
    LineChartComponent,
    PeriodFilterComponent,
    RevenueFiguresComponent,
    TranslocoDirective,
    VizCardComponent
  ],
  templateUrl: './revenue.page.html',
  styleUrl: './revenue.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RevenuePageComponent {
  protected readonly store = inject(RevenueStore)
  private readonly transloco = inject(TranslocoService)

  private readonly text = toSignal(
    this.transloco.selectTranslateObject('REVENUE'),
    { initialValue: {} as Texts }
  )

  private str(key: string): string {
    return String(this.text()[key] ?? key)
  }

  protected readonly seriesData = computed(() => this.store.series().data)
  protected readonly seriesEmpty = computed(() => {
    const s = this.seriesData()
    return s !== null && isSeriesEmpty(s)
  })

  protected readonly lineData = computed(() => {
    const s = this.seriesData()
    return s
      ? toLineChartData(s, {
          inclVat: this.str('inclVat'),
          exclVat: this.str('exclVat')
        })
      : null
  })

  protected readonly barData = computed(() => {
    const s = this.seriesData()
    if (!s) return null
    const types = (this.text()['paymentTypes'] ?? {}) as Texts
    const labels = Object.fromEntries(
      PAYMENT_TYPE_KEYS.map((k) => [k, String(types[k] ?? k)])
    ) as RevenuePaymentTypeLabels
    return toBarChartData(s, labels, this.str('amount'))
  })
}
