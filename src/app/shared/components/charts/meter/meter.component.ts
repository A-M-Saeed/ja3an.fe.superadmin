import { ChangeDetectionStrategy, Component, input } from '@angular/core'

/**
 * A labelled meter (order handling): the label slot and the value on one
 * line, an 8 px track, a caption slot under it. The fill grows from the inline
 * start when `play` changes.
 *
 *   <app-meter [percent]="96.2" valueText="96.2%" [play]="seq">
 *     <span label>Accepted</span>
 *     <span caption>1,235 of 1,284 orders accepted by staff</span>
 *   </app-meter>
 */
@Component({
  selector: 'app-meter',
  template: `
    <div class="meter__top">
      <div class="meter__name"><ng-content select="[label]" /></div>
      <bdi class="meter__value">{{ valueText() }}</bdi>
    </div>
    @if (percent() !== null) {
      <div
        class="meter__track viz-motion"
        role="meter"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-valuenow]="percent()">
        @for (key of [play()]; track key) {
          <span class="meter__fill" [style.width.%]="percent()"></span>
        }
      </div>
    }
    <div class="meter__caption"><ng-content select="[caption]" /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .meter__top {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 24px;
    }
    .meter__name {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--dash-ink);
    }
    .meter__value {
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
      color: var(--dash-ink);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .meter__track {
      display: flex;
      height: 8px;
      border-radius: 4px;
      background: var(--dash-subtle);
      overflow: hidden;
    }
    .meter__fill {
      display: block;
      height: 100%;
      min-width: 0;
      border-radius: 4px;
      background: var(--viz-series-1);
      transform-origin: left center;
      animation: viz-grow 500ms cubic-bezier(0, 0, 0.58, 1) 150ms both;
    }
    :host-context([dir='rtl']) .meter__fill {
      transform-origin: right center;
    }
    .meter__caption {
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    .meter__caption:empty {
      display: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MeterComponent {
  /** 0–100, or null for a value without a track (median times). */
  readonly percent = input<number | null>(null)
  readonly valueText = input('')
  readonly play = input(0)
}
