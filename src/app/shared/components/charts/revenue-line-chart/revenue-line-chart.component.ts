import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import {
  Chart,
  ChartConfiguration,
  ChartDataset,
  Plugin,
  ScriptableContext
} from 'chart.js'
// Registers Chart.js (scales, elements, datalabels) once. Without this import
// the chart only works if another chart component happened to load first.
import '../../register-chart'
import {
  DeltaBadgeComponent,
  DeltaValue
} from '../delta-badge/delta-badge.component'
import { formatCompact } from '../viz-format'
import {
  VIZ_MOTION,
  clamp01,
  easeInOut,
  prefersReducedMotion,
  runFrames
} from '../viz-motion'
import { VizTheme, readVizTheme, seriesColors, withAlpha } from '../viz-theme'

export interface LineTooltip {
  title: string
  value: string
  rows: { label: string; value: string }[]
  delta: DeltaValue | null
  deltaLabel: string
}

/** One extra solid line (a restaurant), drawn in the series colour of its rank. */
export interface ChartLine {
  data: (number | null)[]
}

/** The dataset index of the extra lines (0-3 are area, previous, main, average). */
const EXTRA_FROM = 4

/** How much of each layer is drawn, for the reveal animation. */
interface Reveal {
  line: number
  area: number
  previous: number
}

/** The axis options this component restyles on a theme or direction change. */
interface AxisShape {
  x: { reverse: boolean; ticks: { color: string } }
  y: {
    position: 'left' | 'right'
    ticks: { color: string }
    grid: { color: string }
  }
}

const DONE: Reveal = { line: 1, area: 1, previous: 1 }

/**
 * This period vs the previous one: a 2 px series-1 line over a fading area,
 * the previous period dashed and, when given, the dashed neutral "average per
 * restaurant" line. Hover or focus a day
 * for the guide line, the point and an HTML tooltip (fade in 120 ms, out
 * 80 ms). When `play` changes the line draws from the start of time (the left,
 * or the right in Arabic) over 800 ms, the area fades in after it and the
 * previous line fades in with the draw. Reduced motion: drawn at once.
 */
@Component({
  selector: 'app-revenue-line-chart',
  imports: [DeltaBadgeComponent],
  template: `
    <div class="line" (mouseleave)="hide()">
      <canvas
        #canvas
        tabindex="0"
        role="img"
        [attr.aria-label]="ariaLabel()"
        (keydown)="onKey($event)"
        (blur)="hide()"></canvas>
      @let tip = tooltip();
      <div
        class="line__tip"
        [class.line__tip--on]="tipVisible()"
        [style.left.px]="tipX()"
        [style.top.px]="tipY()"
        aria-live="polite">
        @if (tip) {
          <div class="line__tip-title">{{ tip.title }}</div>
          <div class="line__tip-value">{{ tip.value }}</div>
          @for (row of tip.rows; track row.label) {
            <div class="line__tip-row">
              <span>{{ row.label }}</span>
              <bdi>{{ row.value }}</bdi>
            </div>
          }
          @if (tip.delta && tip.delta.direction !== 'none') {
            <div class="line__tip-row">
              <span>{{ tip.deltaLabel }}</span>
              <app-delta-badge [delta]="tip.delta" />
            </div>
          }
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    /* Chart.js sizes the canvas from this box; the box must not size from
       the canvas, or the chart can never shrink. */
    .line {
      position: relative;
      width: 100%;
      min-width: 0;
      height: 335px;
      overflow: hidden;
    }
    canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
      outline: none;
    }
    canvas:focus-visible {
      box-shadow: 0 0 0 2px var(--focus-ring, var(--viz-series-1));
      border-radius: 8px;
    }
    .line__tip {
      position: absolute;
      z-index: 2;
      min-width: 184px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      border: 1px solid var(--dash-line);
      border-radius: 10px;
      background: var(--dash-surface);
      box-shadow: var(--dash-tooltip-shadow);
      pointer-events: none;
      opacity: 0;
      transition: opacity 80ms ease-out;
    }
    .line__tip--on {
      opacity: 1;
      transition-duration: 120ms;
    }
    .line__tip-title {
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    .line__tip-value {
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
      color: var(--dash-ink);
      font-variant-numeric: tabular-nums;
    }
    .line__tip-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 11px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    .line__tip-row bdi {
      font-weight: 600;
      color: var(--dash-ink);
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 767.98px) {
      .line {
        height: 220px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .line__tip {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RevenueLineChartComponent {
  /** Axis labels, one per bucket. */
  readonly labels = input<string[]>([])
  readonly current = input<number[]>([])
  /** Null points (after `comparedUntil`) end the dashed line. */
  readonly previous = input<(number | null)[]>([])
  /** Average per restaurant (dashed, neutral --viz-average); empty draws no line. */
  readonly average = input<(number | null)[]>([])
  /**
   * One solid line per entry, in the series colours 1..6. When given they
   * replace the area, the previous line and `current` (several restaurants).
   */
  readonly lines = input<ChartLine[]>([])
  readonly tooltipFor = input<(index: number) => LineTooltip | null>(() => null)
  readonly rtl = input(false)
  /** Changes with the theme so the canvas re-reads its colours. */
  readonly themeKey = input<string>('')
  readonly play = input(0)
  readonly ariaLabel = input('')

  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas')
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  /** Bumped when `data-theme` changes on <html> or <body>, however it was set. */
  private readonly themeTick = signal(0)
  private chart: Chart<'line'> | null = null
  private reveal: Reveal = { ...DONE }
  private lastPlay: number | null = null
  private cancelReveal: () => void = () => undefined
  private guideColor: string | null = null

  protected readonly hoverIndex = signal<number | null>(null)
  protected readonly tipVisible = signal(false)
  protected readonly tipX = signal(0)
  protected readonly tipY = signal(0)
  protected readonly tooltip = computed(() => {
    const index = this.hoverIndex()
    return index === null ? null : this.tooltipFor()(index)
  })

  constructor() {
    const destroyRef = inject(DestroyRef)
    afterNextRender(() => {
      this.create()
      this.watchTheme(destroyRef)
    })
    destroyRef.onDestroy(() => {
      this.cancelReveal()
      this.chart?.destroy()
      this.chart = null
    })
    effect(() => {
      const labels = this.labels()
      const current = this.current()
      const previous = this.previous()
      const average = this.average()
      const lines = this.lines()
      const rtl = this.rtl()
      this.themeKey()
      this.themeTick()
      const play = this.play()
      untracked(() =>
        this.update(labels, current, previous, average, lines, rtl, play)
      )
    })
  }

  protected hide(): void {
    this.tipVisible.set(false)
    this.chart?.setActiveElements([])
    this.chart?.update('none')
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.labels().length || this.current().length
    if (!count) return
    const forward = this.rtl() ? 'ArrowLeft' : 'ArrowRight'
    const back = this.rtl() ? 'ArrowRight' : 'ArrowLeft'
    let index = this.hoverIndex() ?? (event.key === back ? count : -1)
    if (event.key === forward) index = Math.min(count - 1, index + 1)
    else if (event.key === back) index = Math.max(0, index - 1)
    else if (event.key === 'Home') index = 0
    else if (event.key === 'End') index = count - 1
    else if (event.key === 'Escape') return this.hide()
    else return
    event.preventDefault()
    this.showAt(index)
  }

  /**
   * Canvas colours come from CSS tokens, so they must be re-read when the
   * theme changes. ThemeService sets `data-theme` on <html>; watching the
   * attribute itself also covers anything else that switches it.
   */
  private watchTheme(destroyRef: DestroyRef): void {
    if (typeof MutationObserver !== 'function') return
    const observer = new MutationObserver(() =>
      this.themeTick.update((n) => n + 1)
    )
    const doc = globalThis.document
    for (const el of [doc?.documentElement, doc?.body]) {
      if (el)
        observer.observe(el, {
          attributes: true,
          attributeFilter: ['data-theme', 'class']
        })
    }
    destroyRef.onDestroy(() => observer.disconnect())
  }

  private theme(): VizTheme {
    return readVizTheme(this.host.nativeElement)
  }

  private create(): void {
    const canvas = this.canvas().nativeElement
    if (this.chart || !canvas.getContext) return
    try {
      this.chart = new Chart(canvas, this.config(this.theme()))
    } catch {
      this.chart = null
      return
    }
    this.lastPlay = null
    this.update(
      this.labels(),
      this.current(),
      this.previous(),
      this.average(),
      this.lines(),
      this.rtl(),
      this.play()
    )
  }

  private update(
    labels: string[],
    current: number[],
    previous: (number | null)[],
    average: (number | null)[],
    lines: ChartLine[],
    rtl: boolean,
    play: number
  ): void {
    const chart = this.chart
    if (!chart) return
    const theme = this.theme()
    chart.data.labels = labels
    const [area, prev, line, avg] = chart.data
      .datasets as ChartDataset<'line'>[]
    const several = lines.length > 0
    area.data = several ? [] : current
    prev.data = several ? [] : previous
    line.data = several ? lines[0].data : current
    avg.data = average
    avg.hidden = average.length === 0
    const datasets = chart.data.datasets as ChartDataset<'line'>[]
    datasets.length = EXTRA_FROM
    for (const extra of lines.slice(1)) {
      datasets.push({ ...this.extraConfig(), data: extra.data })
    }
    this.applyTheme(chart, theme, rtl)
    this.hoverIndex.set(null)
    this.tipVisible.set(false)

    const animate =
      play !== this.lastPlay && play > 0 && !prefersReducedMotion()
    this.lastPlay = play
    if (!animate) {
      this.cancelReveal()
      this.reveal = { ...DONE }
      chart.update('none')
      return
    }
    this.startReveal(chart)
  }

  private startReveal(chart: Chart<'line'>): void {
    this.cancelReveal()
    const m = VIZ_MOTION
    const total = m.lineDelayMs + m.lineMs + m.areaMs
    this.reveal = { line: 0, area: 0, previous: 0 }
    chart.update('none')
    this.cancelReveal = runFrames(total, (elapsed) => {
      const drawn = elapsed - m.lineDelayMs
      this.reveal = {
        line: easeInOut(drawn / m.lineMs),
        previous: clamp01(drawn / m.previousLineMs),
        area: clamp01((drawn - m.lineMs) / m.areaMs)
      }
      if (elapsed >= total) this.reveal = { ...DONE }
      chart.draw()
    })
  }

  private showAt(index: number): void {
    const chart = this.chart
    if (!chart) return
    chart.setActiveElements([{ datasetIndex: 2, index }])
    chart.update('none')
    this.placeTooltip(index)
  }

  private placeTooltip(index: number): void {
    const chart = this.chart
    if (!chart) return
    const meta = chart.getDatasetMeta(2)
    const point = meta.data[index]
    if (!point) return
    const area = chart.chartArea
    const width = 184
    let x = point.x + 16
    if (x + width > area.right) x = point.x - width - 16
    this.tipX.set(Math.max(area.left, x))
    this.tipY.set(Math.max(0, area.top + 2))
    this.hoverIndex.set(index)
    this.tipVisible.set(true)
  }

  private applyTheme(
    chart: Chart<'line'>,
    theme: VizTheme,
    rtl: boolean
  ): void {
    const [area, prev, line, avg] = chart.data
      .datasets as ChartDataset<'line'>[]
    avg.borderColor = theme.average
    const palette = seriesColors(theme)
    const several = this.lines().length > 0
    line.borderColor = several ? palette[0] : theme.series1
    const extras = (chart.data.datasets as ChartDataset<'line'>[]).slice(
      EXTRA_FROM
    )
    extras.forEach((extra, i) => {
      extra.borderColor = palette[(i + 1) % palette.length]
      extra.pointHoverBackgroundColor = extra.borderColor
      extra.pointHoverBorderColor = theme.surface
    })
    area.backgroundColor = (ctx: ScriptableContext<'line'>) => {
      const box = ctx.chart.chartArea
      if (!box) return withAlpha(theme.series1, 0.12)
      const gradient = ctx.chart.ctx.createLinearGradient(
        0,
        box.top,
        0,
        box.bottom
      )
      gradient.addColorStop(0, withAlpha(theme.series1, 0.18))
      gradient.addColorStop(1, withAlpha(theme.series1, 0))
      return gradient
    }
    prev.borderColor = theme.previous
    line.pointHoverBackgroundColor = line.borderColor as string
    line.pointHoverBorderColor = theme.surface
    const scales = chart.options.scales as unknown as AxisShape
    scales.x.reverse = rtl
    scales.x.ticks.color = theme.muted
    scales.y.position = rtl ? 'right' : 'left'
    scales.y.ticks.color = theme.muted
    scales.y.grid.color = theme.grid
    this.guideColor = theme.previous
  }

  private extraConfig(): ChartDataset<'line'> {
    return {
      data: [],
      fill: false,
      borderWidth: 2,
      borderCapStyle: 'round',
      borderJoinStyle: 'round',
      pointRadius: 0,
      pointHoverRadius: 5,
      pointHoverBorderWidth: 2,
      tension: 0.35
    }
  }

  private config(theme: VizTheme): ChartConfiguration<'line'> {
    const reveal: Plugin<'line'> = {
      id: 'vizReveal',
      beforeDatasetDraw: (chart, args) => {
        const ctx = chart.ctx
        ctx.save()
        const r = this.reveal
        if (args.index === 0) ctx.globalAlpha = r.area
        if (args.index === 1 || args.index === 3) ctx.globalAlpha = r.previous
        if (args.index >= 2 && r.line < 1) {
          const box = chart.chartArea
          const width = (box.right - box.left) * r.line
          ctx.beginPath()
          if (this.rtl())
            ctx.rect(box.right - width, 0, width + 4, chart.height)
          else ctx.rect(0, 0, box.left + width, chart.height)
          ctx.clip()
        }
        return true
      },
      afterDatasetDraw: (chart) => {
        chart.ctx.restore()
      }
    }
    const guide: Plugin<'line'> = {
      id: 'vizGuide',
      afterDatasetsDraw: (chart) => {
        const active = chart.getActiveElements()
        if (!active.length) return
        const x = active[0].element.x
        const box = chart.chartArea
        const ctx = chart.ctx
        ctx.save()
        ctx.strokeStyle = this.guideColor ?? theme.previous
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, box.top)
        ctx.lineTo(x, box.bottom)
        ctx.stroke()
        ctx.restore()
      }
    }
    return {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            data: [],
            fill: 'origin',
            borderWidth: 0,
            pointRadius: 0,
            pointHoverRadius: 0,
            tension: 0.35
          },
          {
            data: [],
            fill: false,
            borderWidth: 1.5,
            borderDash: [4, 4],
            borderCapStyle: 'round',
            pointRadius: 0,
            pointHoverRadius: 0,
            tension: 0.35
          },
          {
            data: [],
            fill: false,
            borderWidth: 2,
            borderCapStyle: 'round',
            borderJoinStyle: 'round',
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBorderWidth: 2,
            tension: 0.35
          },
          {
            data: [],
            fill: false,
            borderWidth: 1.75,
            borderDash: [6, 4],
            borderCapStyle: 'round',
            pointRadius: 0,
            pointHoverRadius: 0,
            tension: 0.35
          }
        ]
      },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 8 } },
        onHover: (_event, elements) => {
          const hit = elements.find((e) => e.datasetIndex === 2) ?? elements[0]
          if (hit) this.placeTooltip(hit.index)
          else this.tipVisible.set(false)
        },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
          datalabels: { display: false }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 6,
              font: { size: 11, family: 'Alexandria' }
            }
          },
          y: {
            beginAtZero: true,
            grid: { color: theme.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              maxTicksLimit: 4,
              padding: 8,
              font: { size: 11, family: 'Alexandria' },
              callback: (value) => formatCompact(Number(value))
            }
          }
        }
      },
      plugins: [reveal, guide]
    }
  }
}
