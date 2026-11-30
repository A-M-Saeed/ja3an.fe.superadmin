import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { formatNumber } from '@angular/common'
import { TranslocoPipe } from '@jsverse/transloco'

/** Change of a figure against the previous period (see the page definitions). */
export interface DeltaValue {
  direction: 'up' | 'down' | 'flat' | 'new' | 'none'
  value: number | null
  unit: 'percent' | 'points'
  tone: 'good' | 'bad' | 'neutral'
}

/**
 * Change chip: up +12.4% (good), down -0.4 pt (bad), "New" when the previous
 * period had nothing. Nothing at all for `none`.
 */
@Component({
  selector: 'app-delta-badge',
  imports: [TranslocoPipe],
  template: `
    @let d = delta();
    @if (d && d.direction !== 'none') {
      <span
        class="delta"
        [class.delta--good]="d.tone === 'good'"
        [class.delta--bad]="d.tone === 'bad'"
        [attr.aria-label]="ariaKey() | transloco: { value: text() }">
        @if (d.direction === 'up' || d.direction === 'down') {
          <svg
            class="delta__arrow"
            [class.delta__arrow--down]="d.direction === 'down'"
            viewBox="0 0 8 6"
            aria-hidden="true"
            focusable="false">
            <path d="M4 0 8 6H0z" />
          </svg>
        }
        @if (d.direction === 'new') {
          {{ 'VIZ.delta.new' | transloco }}
        } @else {
          <bdi dir="ltr">{{ text() }}</bdi>
          @if (d.unit === 'points') {
            {{ 'VIZ.delta.points' | transloco }}
          }
        }
      </span>
    }
  `,
  styles: `
    .delta {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      line-height: 18px;
      font-weight: 600;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      color: var(--dash-muted);
      background: var(--dash-subtle);
    }
    .delta--good {
      color: var(--viz-good);
      background: var(--viz-good-bg);
    }
    .delta--bad {
      color: var(--viz-critical);
      background: var(--viz-critical-bg);
    }
    .delta__arrow {
      width: 8px;
      height: 6px;
      fill: currentColor;
      flex: none;
    }
    .delta__arrow--down {
      transform: rotate(180deg);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DeltaBadgeComponent {
  readonly delta = input<DeltaValue | null>(null)

  protected readonly text = computed(() => deltaText(this.delta()))
  protected readonly ariaKey = computed(() => {
    switch (this.delta()?.direction) {
      case 'up':
        return 'VIZ.delta.ariaUp'
      case 'down':
        return 'VIZ.delta.ariaDown'
      case 'new':
        return 'VIZ.delta.ariaNew'
      default:
        return 'VIZ.delta.ariaFlat'
    }
  })
}

/** "+12.4%", "-3%" (true minus), "+0.4", "0%"; points carry their unit apart. */
export function deltaText(delta: DeltaValue | null): string {
  if (!delta || delta.value === null) return ''
  const sign =
    delta.direction === 'up' ? '+' : delta.direction === 'down' ? '−' : ''
  const digits = Number.isInteger(delta.value) ? '1.0-0' : '1.1-1'
  const number = formatNumber(delta.value, 'en-US', digits)
  return delta.unit === 'percent' ? `${sign}${number}%` : `${sign}${number}`
}
