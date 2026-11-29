import { Chart, registerables } from 'chart.js'
import ChartDataLabels from 'chartjs-plugin-datalabels'

let registered = false

/**
 * Registers Chart.js and its datalabels plugin once. Imported only by the
 * chart components, so Chart.js lands in the lazy chunk of the pages that draw
 * charts and never in the initial bundle.
 */
export function registerCharts(): void {
  if (registered) return
  registered = true
  Chart.register(...registerables)
  Chart.register(ChartDataLabels)
}

registerCharts()
