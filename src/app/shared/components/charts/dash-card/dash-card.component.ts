import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'

export type DashCardState = 'loading' | 'error' | 'ready'

/**
 * Dashboard card shell: 24 px padding, 16 px radius, title 18/26 semibold,
 * subtitle 14/22 muted. It owns the three states every card has: a pulsing
 * skeleton while its first data loads, a calm error with "Try again", and the
 * content. `stale` dims the content while a new filter loads, so the numbers
 * never jump to a skeleton and back.
 */
@Component({
  selector: 'app-dash-card',
  imports: [TranslocoPipe],
  template: `
    <header class="card__head">
      <div class="card__titles">
        <h2 class="card__title">{{ title() }}</h2>
        @if (subtitle()) {
          <p class="card__subtitle">{{ subtitle() }}</p>
        }
      </div>
      <ng-content select="[actions]" />
    </header>
    @switch (state()) {
      @case ('loading') {
        <div class="card__skeleton viz-motion" aria-hidden="true">
          @for (line of skeletonLines(); track $index) {
            <span class="card__bone" [style.width.%]="line"></span>
          }
        </div>
        <span class="sa-visually-hidden" role="status">{{
          'COMMON.loading' | transloco
        }}</span>
      }
      @case ('error') {
        <div class="card__error" role="alert">
          <p>{{ errorText() || ('ERRORS.Unknown' | transloco) }}</p>
          <button type="button" class="card__retry" (click)="retry.emit()">
            {{ 'VIZ.card.retry' | transloco }}
          </button>
        </div>
      }
      @default {
        <div
          class="card__body"
          [class.card__body--stale]="stale()"
          [attr.aria-busy]="stale()">
          <ng-content />
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
      max-width: 100%;
      padding: 24px;
      border: 1px solid var(--dash-line);
      border-radius: 16px;
      background: var(--dash-surface);
      box-shadow: var(--dash-shadow);
    }
    .card__head {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .card__titles {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .card__title {
      margin: 0;
      font-size: 18px;
      line-height: 26px;
      font-weight: 600;
      color: var(--dash-ink);
    }
    .card__subtitle {
      margin: 0;
      font-size: 14px;
      line-height: 22px;
      color: var(--dash-muted);
    }
    .card__body {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
      max-width: 100%;
      transition: opacity 150ms ease-out;
    }
    .card__body--stale {
      opacity: 0.55;
    }
    .card__skeleton {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 4px 0;
    }
    .card__bone {
      display: block;
      height: 12px;
      border-radius: 6px;
      background: var(--viz-skeleton);
      animation: viz-pulse 1.2s ease-in-out infinite alternate;
    }
    .card__error {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      padding: 16px;
      border-radius: 12px;
      background: var(--dash-subtle);
      color: var(--dash-muted);
      font-size: 14px;
      line-height: 22px;
    }
    .card__error p {
      margin: 0;
    }
    .card__retry {
      padding: 6px 14px;
      border: 1px solid var(--dash-line);
      border-radius: 10px;
      background: var(--dash-surface);
      color: var(--dash-ink);
      font: inherit;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      cursor: pointer;
    }
    .card__retry:focus-visible {
      outline: 2px solid var(--viz-series-1);
      outline-offset: 2px;
    }
    @media (max-width: 767.98px) {
      :host {
        padding: 16px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashCardComponent {
  readonly title = input.required<string>()
  readonly subtitle = input('')
  readonly state = input<DashCardState>('ready')
  readonly stale = input(false)
  readonly errorText = input('')
  /** Widths (%) of the skeleton lines. */
  readonly skeletonLines = input<number[]>([100, 92, 100, 64, 88])
  readonly retry = output<void>()
}
