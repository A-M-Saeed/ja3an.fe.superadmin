import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { CountUpComponent } from '../count-up/count-up.component'
import { SparklineComponent } from '../sparkline/sparkline.component'
import {
  DeltaBadgeComponent,
  DeltaValue
} from '../delta-badge/delta-badge.component'
import { VizFormat, formatViz } from '../viz-format'

/**
 * KPI tile: label and change chip, the value counting up, a sparkline, a
 * caption and an optional secondary line (the platform average). A null value
 * shows "—" and hides the chip and the line (no orders, or the figure is
 * unavailable).
 */
@Component({
  selector: 'app-kpi-tile',
  imports: [CountUpComponent, SparklineComponent, DeltaBadgeComponent],
  template: `
    <div class="tile__top">
      <span class="tile__label">{{ label() }}</span>
      @if (value() !== null) {
        <app-delta-badge [delta]="delta()" />
      }
    </div>
    <app-count-up
      class="tile__value"
      [class.tile__value--md]="size() === 'md'"
      [class.tile__value--sm]="size() === 'sm'"
      [value]="value()"
      [format]="format()"
      [currency]="currency()"
      [play]="play()" />
    @if (value() !== null && spark().length > 1) {
      <app-sparkline [values]="spark()" [play]="play()" />
    }
    <p class="tile__caption">{{ caption() }}</p>
    @if (secondary()) {
      <p class="tile__secondary">{{ secondary() }}</p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
      padding: 24px;
      border: 1px solid var(--dash-line);
      border-radius: 16px;
      background: var(--dash-surface);
      box-shadow: var(--dash-shadow);
      overflow: hidden;
    }
    .tile__top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 22px;
    }
    .tile__label {
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--dash-muted);
    }
    .tile__value {
      display: block;
      font-size: 28px;
      line-height: 36px;
      font-weight: 600;
      color: var(--dash-ink);
      white-space: nowrap;
    }
    /* Long values step down instead of being cut ("186,607 EGP"). */
    .tile__value--md {
      font-size: 24px;
      line-height: 36px;
    }
    .tile__value--sm {
      font-size: 20px;
      line-height: 36px;
    }
    .tile__caption,
    .tile__secondary {
      margin: 0;
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    .tile__secondary {
      padding-top: 8px;
      border-top: 1px dashed var(--dash-line);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 767.98px) {
      :host {
        padding: 16px;
        gap: 8px;
      }
      .tile__value,
      .tile__value--md {
        font-size: 20px;
        line-height: 28px;
      }
      .tile__value--sm {
        font-size: 17px;
        line-height: 28px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class KpiTileComponent {
  readonly label = input.required<string>()
  readonly value = input<number | null>(null)
  readonly format = input<VizFormat>('count')
  readonly currency = input('')
  readonly delta = input<DeltaValue | null>(null)
  readonly spark = input<number[]>([])
  readonly caption = input('')
  /** Second line under the caption, e.g. "Average per restaurant: 4,210 EGP". */
  readonly secondary = input('')
  readonly play = input(0)

  /**
   * Font step for the final text: 28 px fits ~10 characters, 24 px ~12,
   * 20 px ~15 ("186,607 جنيه" steps to 24 px).
   */
  protected readonly size = computed<'lg' | 'md' | 'sm'>(() => {
    const value = this.value()
    if (value === null) return 'lg'
    const length = formatViz(value, this.format(), this.currency()).length
    return length > 12 ? 'sm' : length > 9 ? 'md' : 'lg'
  })
}
