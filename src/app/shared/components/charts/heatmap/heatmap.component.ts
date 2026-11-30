import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'

export interface HeatmapData {
  /** Column hours, in order. */
  hours: number[]
  rows: {
    weekday: number
    cells: { hour: number; count: number; level: number }[]
  }[]
  peak: { weekday: number; hour: number; count: number } | null
}

/**
 * Weekday × hour heatmap on the six-step `--viz-seq-*` ramp. Cells fade in
 * diagonally ((row + column) × 15 ms, 200 ms each) when `play` changes; the
 * peak callout fades in last (wide screens only).
 */
@Component({
  selector: 'app-heatmap',
  template: `
    <div class="heat viz-motion" role="grid" [attr.aria-label]="ariaLabel()">
      @for (
        row of data().rows;
        track play() + ':' + row.weekday;
        let r = $index
      ) {
        <div class="heat__row" role="row">
          <span class="heat__day" role="rowheader">{{
            dayLabels()[row.weekday]
          }}</span>
          @for (cell of row.cells; track cell.hour; let c = $index) {
            <span
              class="heat__cell"
              role="gridcell"
              tabindex="-1"
              [class.heat__cell--peak]="isPeak(row.weekday, cell.hour)"
              [style.background]="'var(--viz-seq-' + cell.level + ')'"
              [style.animation-delay.ms]="(r + c) * 15"
              [attr.title]="cellLabel()(row.weekday, cell.hour, cell.count)"
              [attr.aria-label]="
                cellLabel()(row.weekday, cell.hour, cell.count)
              "></span>
          }
        </div>
      }
      @if (callout(); as pos) {
        <!-- Drawn over the grid, not inside the cell, so no cell paints over it. -->
        <span
          class="heat__callout"
          aria-hidden="true"
          [style.inset-inline-start]="pos.start"
          [style.top.px]="pos.top"
          [style.animation-delay.ms]="calloutDelay()">
          <span class="heat__bubble">{{ peakText() }}</span>
          <span class="heat__pointer"></span>
        </span>
      }
      <div class="heat__axis" aria-hidden="true">
        <span class="heat__day"></span>
        @for (hour of data().hours; track $index; let c = $index) {
          <span class="heat__tick">{{
            c % 2 === 0 ? hourLabel()(hour) : ''
          }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .heat {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .heat__row,
    .heat__axis {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .heat__day {
      width: 44px;
      flex: none;
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    .heat__cell {
      position: relative;
      flex: 1 1 0;
      min-width: 0;
      height: 30px;
      border-radius: 4px;
      animation: viz-fade 200ms cubic-bezier(0, 0, 0.58, 1) both;
    }
    .heat__axis {
      margin-top: 2px;
    }
    .heat__tick {
      flex: 1 1 0;
      min-width: 0;
      overflow: visible;
      white-space: nowrap;
      text-align: center;
      font-size: 11px;
      line-height: 16px;
      color: var(--dash-muted);
    }
    .heat__callout {
      position: absolute;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      transform: translate(-50%, calc(-100% - 2px));
      pointer-events: none;
      animation: viz-fade 120ms ease-out both;
    }
    .heat__bubble {
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--dash-ink);
      color: var(--dash-on-ink);
      font-size: 12px;
      line-height: 18px;
      font-weight: 600;
      white-space: nowrap;
    }
    .heat__pointer {
      width: 0;
      height: 0;
      border-left: 5px solid transparent;
      border-right: 5px solid transparent;
      border-top: 6px solid var(--dash-ink);
    }
    :host-context([dir='rtl']) .heat__callout {
      transform: translate(50%, calc(-100% - 2px));
    }
    @media (max-width: 767.98px) {
      .heat__day {
        width: 32px;
        font-size: 11px;
      }
      .heat__cell {
        height: 18px;
        border-radius: 3px;
      }
      .heat__callout {
        display: none;
      }
      .heat__tick {
        font-size: 10px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeatmapComponent {
  readonly data = input.required<HeatmapData>()
  /** Translated short weekday names, index 0 = Sunday. */
  readonly dayLabels = input<string[]>([])
  readonly hourLabel = input<(hour: number) => string>((h) => String(h))
  readonly cellLabel = input<
    (weekday: number, hour: number, count: number) => string
  >((_w, _h, count) => String(count))
  /** "Fri 9 PM · 142 orders", or empty for no callout. */
  readonly peakText = input('')
  readonly ariaLabel = input('')
  readonly play = input(0)

  protected readonly calloutDelay = computed(
    () => (this.data().rows.length + this.data().hours.length) * 15 + 200
  )

  /**
   * Where the peak callout points: the centre of the peak cell, from the
   * inline start (day labels 44 px + 2 px gap, then equal columns), and the
   * top of its row (rows 30 px + 2 px gap). Null without a peak or text.
   */
  protected readonly callout = computed(() => {
    const data = this.data()
    const peak = data.peak
    if (!peak || !this.peakText()) return null
    const row = data.rows.findIndex((r) => r.weekday === peak.weekday)
    const col = data.hours.indexOf(peak.hour)
    if (row < 0 || col < 0) return null
    const n = data.hours.length
    return {
      start: `calc(46px + (100% - 46px) * ${(col + 0.5) / n})`,
      top: row * 32
    }
  })

  protected isPeak(weekday: number, hour: number): boolean {
    const peak = this.data().peak
    return !!peak && peak.weekday === weekday && peak.hour === hour
  }
}
