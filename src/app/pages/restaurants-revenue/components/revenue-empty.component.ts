import { ChangeDetectionStrategy, Component } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'

/** Empty state: no orders for the selection, in either period. */
@Component({
  selector: 'app-revenue-empty',
  imports: [TranslocoPipe],
  template: `
    <div class="empty">
      <span class="empty__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </svg>
      </span>
      <h2 class="empty__title">
        {{ 'RESTAURANTS_REVENUE.empty.title' | transloco }}
      </h2>
      <p class="empty__text">
        {{ 'RESTAURANTS_REVENUE.empty.text' | transloco }}
      </p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 64px 24px;
      border: 1px solid var(--dash-line);
      border-radius: 16px;
      background: var(--dash-surface);
      box-shadow: var(--dash-shadow);
      text-align: center;
    }
    .empty__icon {
      width: 64px;
      height: 64px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: var(--dash-subtle);
      margin-bottom: 8px;
    }
    .empty__icon svg {
      width: 24px;
      height: 24px;
      fill: none;
      stroke: var(--dash-primary);
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .empty__title {
      margin: 0;
      font-size: 18px;
      line-height: 26px;
      font-weight: 600;
      color: var(--dash-ink);
    }
    .empty__text {
      max-width: 460px;
      margin: 0;
      font-size: 14px;
      line-height: 22px;
      color: var(--dash-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RevenueEmptyComponent {}
