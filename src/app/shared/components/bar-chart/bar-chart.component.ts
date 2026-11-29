import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ChartModule } from 'primeng/chart'
import '../register-chart'
import { formatTooltipValue } from '../chart-common'
import { currencyLabelOf, injectChartEnv } from '../chart-env'
import {
  BarChartData,
  BarChartInput,
  buildBarChartConfig
} from './bar-chart.config'

/**
 * One bar per category on `p-chart`. Labels arrive translated, so they follow
 * the language. A visually hidden data table repeats the values.
 */
@Component({
  selector: 'app-bar-chart',
  imports: [ChartModule, TranslocoDirective],
  templateUrl: './bar-chart.component.html',
  styleUrl: './bar-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BarChartComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly env = injectChartEnv()

  readonly data = input.required<BarChartData>()
  /** Accessible name of the chart (also the data table caption). */
  readonly ariaLabel = input.required<string>()

  protected readonly chartInput = computed<BarChartInput>(() => {
    const data = this.data()
    return {
      ...data,
      ...this.env(),
      currencyLabel: currencyLabelOf(this.transloco, data.currency)
    }
  })
  protected readonly config = computed(() =>
    buildBarChartConfig(this.chartInput())
  )

  protected readonly rows = computed(() => {
    const input = this.chartInput()
    return input.categories.map((c) => ({
      key: c.key,
      label: c.label,
      value: formatTooltipValue(c.value, input)
    }))
  })
}
