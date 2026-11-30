import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'

/**
 * A small trend line (KPI tiles): 1.5 px series-1 stroke, no axes. It draws
 * left to right (right to left in Arabic) when `play` changes, using the same
 * timing as the revenue line. Fewer than two points draw nothing.
 */
@Component({
  selector: 'app-sparkline',
  template: `
    @if (path(); as d) {
      <svg
        class="spark viz-motion"
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false">
        @for (key of [play()]; track key) {
          <path
            class="spark__line"
            [attr.d]="d"
            pathLength="1"
            vector-effect="non-scaling-stroke" />
        }
      </svg>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 36px;
    }
    .spark {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    :host-context([dir='rtl']) .spark {
      transform: scaleX(-1);
    }
    .spark__line {
      fill: none;
      stroke: var(--viz-series-1);
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 1;
      stroke-dashoffset: 0;
      animation: viz-draw 800ms ease-in-out 250ms both;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SparklineComponent {
  readonly values = input<number[]>([])
  readonly play = input(0)

  protected readonly width = 100
  protected readonly height = 36

  protected readonly path = computed(() =>
    sparkPath(this.values(), this.width, this.height)
  )
}

/** SVG path of a series scaled into the box, with 2 px of vertical air. */
export function sparkPath(
  values: number[],
  width: number,
  height: number
): string | null {
  const points = (values ?? []).map((v) => (Number.isFinite(v) ? v : 0))
  if (points.length < 2) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const pad = 2
  const step = width / (points.length - 1)
  return points
    .map((v, i) => {
      const x = i * step
      const y = height - pad - ((v - min) / span) * (height - pad * 2)
      return `${i === 0 ? 'M' : 'L'}${round(x)},${round(y)}`
    })
    .join(' ')
}

function round(n: number): number {
  return Math.round(n * 100) / 100
}
