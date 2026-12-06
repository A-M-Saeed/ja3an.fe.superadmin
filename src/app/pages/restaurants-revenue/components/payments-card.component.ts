import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import {
  ShareBarComponent,
  ShareBarRow,
  ShareLegendComponent
} from '@shared/components/charts/share-bar/share-bar.component'
import { formatViz } from '@shared/components/charts/viz-format'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { CARD_SHARED_STYLES, cardState, isStale } from './card-state'

/** "Payments": online vs cash, refunds on their own, refund problems flagged. */
@Component({
  selector: 'app-payments-card',
  imports: [
    DashCardComponent,
    ShareBarComponent,
    ShareLegendComponent,
    TranslocoPipe
  ],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.payments.title' | transloco"
      [subtitle]="
        'RESTAURANTS_REVENUE.payments.subtitle'
          | transloco: { count: ordersText() }
      "
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      (retry)="store.retry('overview')">
      @if (store.overview(); as ov) {
        <app-share-bar
          [rows]="rows()"
          [height]="12"
          [play]="store.overviewRes().motion" />
        <app-share-legend [rows]="rows()" />
        <div class="divider"></div>
        <div class="refund">
          <span class="refund__icon" aria-hidden="true">
            <svg viewBox="0 0 18 18">
              <path
                d="M4 2h10v14l-2-1.3-1.7 1.3L9 14.7 7.7 16 6 14.7 4 16zM7 6h4M7 9h4" />
            </svg>
          </span>
          <span class="refund__text">
            <strong>{{
              'RESTAURANTS_REVENUE.payments.refunded' | transloco
            }}</strong>
            <small>{{
              'RESTAURANTS_REVENUE.payments.refundedSub'
                | transloco: { count: count(ov.payments.refundedOrders) }
            }}</small>
          </span>
          <span class="refund__amount">{{
            money(ov.payments.refundedAmount)
          }}</span>
        </div>
        @if (refundIssues() > 0) {
          <div class="alert" role="status">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="6.7" />
              <path d="M8 10.7V8M8 5.3h.01" />
            </svg>
            <span class="alert__text">{{
              (refundIssues() === 1
                ? 'RESTAURANTS_REVENUE.payments.refundAlertOne'
                : 'RESTAURANTS_REVENUE.payments.refundAlertMany'
              ) | transloco: { count: refundIssues() }
            }}</span>
          </div>
        }
      }
    </app-dash-card>
  `,
  styles: [
    CARD_SHARED_STYLES,
    `
      .refund {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .refund__icon {
        width: 36px;
        height: 36px;
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        background: var(--dash-subtle);
      }
      .refund__icon svg {
        width: 18px;
        height: 18px;
        fill: none;
        stroke: var(--dash-muted);
        stroke-width: 1.75;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .refund__text {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .refund__text strong {
        font-size: 14px;
        line-height: 20px;
        font-weight: 600;
        color: var(--dash-ink);
      }
      .refund__text small {
        font-size: 12px;
        line-height: 18px;
        color: var(--dash-muted);
      }
      .refund__amount {
        font-size: 16px;
        line-height: 24px;
        font-weight: 600;
        color: var(--dash-ink);
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .alert {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        border-radius: 10px;
        background: var(--viz-warning-bg);
      }
      .alert svg {
        width: 16px;
        height: 16px;
        flex: none;
        fill: none;
        stroke: var(--viz-warning);
        stroke-width: 2;
        stroke-linecap: round;
      }
      .alert__text {
        flex: 1 1 auto;
        font-size: 12px;
        line-height: 18px;
        color: var(--viz-warning);
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentsCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  private readonly locale = inject(RestaurantsRevenueLocale)

  protected readonly state = computed(() => cardState(this.store.overviewRes()))
  protected readonly stale = computed(() => isStale(this.store.overviewRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.overviewRes().errorCode)
  )
  protected readonly ordersText = computed(() =>
    formatViz(this.store.overview()?.orders.current ?? 0, 'count')
  )
  protected readonly refundIssues = computed(
    () => this.store.handling()?.live.refundIssues ?? 0
  )

  protected readonly rows = computed<ShareBarRow[]>(() =>
    (this.store.overview()?.payments.rows ?? []).map((row) => ({
      ...row,
      valueText: this.money(row.value)
    }))
  )

  protected count(value: number): string {
    return formatViz(value, 'count')
  }

  protected money(value: number): string {
    return formatViz(value, 'money', this.locale.currency())
  }
}
