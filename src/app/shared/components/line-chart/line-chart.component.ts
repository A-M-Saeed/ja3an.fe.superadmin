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
import { formatChartLabel, formatTooltipValue } from '../chart-common'
import { currencyLabelOf, injectChartEnv } from '../chart-env'
import {
  LineChartData,
  LineChartInput,
  buildLineChartConfig
} from './line-chart.config'

/**
 * Multi-series line chart on `p-chart`. Colours, language, direction and
 * reduced motion come from the app; the page passes only the data. A visually
 * hidden data table repeats the values for assistive technology.
 */
@Component({
  selector: 'app-line-chart',
  imports: [ChartModule, TranslocoDirective],
  templateUrl: './line-chart.component.html',
  styleUrl: './line-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LineChartComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly env = injectChartEnv()

  readonly data = input.required<LineChartData>()
  /** Accessible name of the chart (also the data table caption). */
  readonly ariaLabel = input.required<string>()

  protected readonly chartInput = computed<LineChartInput>(() => {
    const env = this.env()
    const data = this.data()
    return {
      ...data,
      ...env,
      currencyLabel: currencyLabelOf(this.transloco, data.currency)
    }
  })
  protected readonly config = computed(() =>
    buildLineChartConfig(this.chartInput())
  )

  protected readonly rows = computed(() => {
    const input = this.chartInput()
    return input.points.map((x, i) => ({
      label: formatChartLabel(x, input.granularity, input.lang ?? 'ar', true),
      values: input.series.map((s) => {
        const v = s.data[i]
        return v == null ? '-' : formatTooltipValue(v, input)
      })
    }))
  })
}
