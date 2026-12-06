import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'

export interface ShareBarRow {
  key: string
  /** Transloco key of the label. */
  labelKey: string
  /** 0–100. */
  share: number
  /** CSS colour (a `var(--viz-…)` token). */
  color: string
  /** Pre-formatted value for the legend ("591", "106,865.00 EGP"). */
  valueText?: string
}

/**
 * Segmented share bar (channels, payments, customers): one segment per row,
 * 2 px gaps, 4 px corners. Segments grow from the inline start (right in
 * Arabic), 500 ms ease-out, 30 ms apart, 150 ms after the card, whenever
 * `play` changes. Zero-share rows take no space.
 */
@Component({
  selector: 'app-share-bar',
  imports: [TranslocoPipe],
  template: `
    <div
      class="bar viz-motion"
      [style.height.px]="height()"
      role="img"
      [attr.aria-label]="ariaLabel()">
      @for (row of visible(); track play() + ':' + row.key; let i = $index) {
        <span
          class="bar__seg"
          [style.flex-grow]="row.share"
          [style.background]="row.color"
          [style.animation-delay.ms]="150 + i * 30"
          [attr.title]="
            (row.labelKey | transloco) + ' · ' + row.share + '%'
          "></span>
      } @empty {
        <span class="bar__seg bar__seg--empty"></span>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: flex;
      gap: 2px;
      width: 100%;
    }
    .bar__seg {
      flex: 1 1 0;
      min-width: 4px;
      border-radius: 4px;
      transform-origin: left center;
      animation: viz-grow 500ms cubic-bezier(0, 0, 0.58, 1) both;
    }
    :host-context([dir='rtl']) .bar__seg {
      transform-origin: right center;
    }
    .bar__seg--empty {
      background: var(--dash-subtle);
      animation: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShareBarComponent {
  readonly rows = input<ShareBarRow[]>([])
  readonly height = input(12)
  readonly play = input(0)
  /** Already translated summary for screen readers. */
  readonly ariaLabel = input('')

  protected readonly visible = computed(() =>
    (this.rows() ?? []).filter((row) => row.share > 0)
  )
}

/** Legend rows under a share bar: swatch, label, value, share. */
@Component({
  selector: 'app-share-legend',
  imports: [TranslocoPipe],
  template: `
    <ul class="legend">
      @for (row of rows(); track row.key) {
        <li class="legend__row">
          <span class="legend__swatch" [style.background]="row.color"></span>
          <span class="legend__label">{{ row.labelKey | transloco }}</span>
          <span class="legend__value">{{ row.valueText }}</span>
          <span class="legend__pct">{{ row.share }}%</span>
        </li>
      }
    </ul>
  `,
  styles: `
    .legend {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .legend__row {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 22px;
    }
    .legend__swatch {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      flex: none;
    }
    .legend__label {
      flex: 1 1 auto;
      min-width: 0;
      font-size: 14px;
      line-height: 22px;
      color: var(--dash-ink);
    }
    .legend__value {
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--dash-ink);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .legend__pct {
      width: 40px;
      flex: none;
      text-align: end;
      font-size: 14px;
      line-height: 22px;
      color: var(--dash-muted);
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShareLegendComponent {
  readonly rows = input<ShareBarRow[]>([])
}
