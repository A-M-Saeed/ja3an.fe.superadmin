import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'

export interface RankedBarRow {
  key: string
  labelKey: string
  /** "642 · 50%". */
  valueText: string
  /** Bar length, 0–100. */
  share: number
  color: string
}

/**
 * Ranked bars (order types): label and value over an 8 px track. Bars grow
 * from the inline start like the share bar.
 */
@Component({
  selector: 'app-ranked-bars',
  imports: [TranslocoPipe],
  template: `
    <ul class="ranked viz-motion">
      @for (row of rows(); track play() + ':' + row.key; let i = $index) {
        <li class="ranked__row">
          <div class="ranked__labels">
            <span class="ranked__label">{{ row.labelKey | transloco }}</span>
            <bdi class="ranked__value">{{ row.valueText }}</bdi>
          </div>
          <div class="ranked__track">
            <span
              class="ranked__fill"
              [style.width.%]="row.share"
              [style.background]="row.color"
              [style.animation-delay.ms]="150 + i * 30"></span>
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    .ranked {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .ranked__row {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ranked__labels {
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .ranked__label {
      font-size: 14px;
      line-height: 22px;
      color: var(--dash-ink);
    }
    .ranked__value {
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--dash-ink);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .ranked__track {
      display: flex;
      height: 8px;
      border-radius: 4px;
      background: var(--dash-subtle);
      overflow: hidden;
    }
    .ranked__fill {
      display: block;
      height: 100%;
      border-radius: 4px;
      transform-origin: left center;
      animation: viz-grow 500ms cubic-bezier(0, 0, 0.58, 1) both;
    }
    :host-context([dir='rtl']) .ranked__fill {
      transform-origin: right center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RankedBarsComponent {
  readonly rows = input<RankedBarRow[]>([])
  readonly play = input(0)
}
