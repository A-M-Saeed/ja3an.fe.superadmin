import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { CountUpComponent } from '@shared/components/charts/count-up/count-up.component'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import { MeterComponent } from '@shared/components/charts/meter/meter.component'
import { formatViz } from '@shared/components/charts/viz-format'
import {
  ACCEPT_TARGET_SECONDS,
  GOOD_ACCEPTED_PERCENT
} from '../restaurants-revenue.definitions'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { CARD_SHARED_STYLES, cardState, isStale } from './card-state'

/** "Order handling": acceptance, rejections, medians and the live panel counts. */
@Component({
  selector: 'app-handling-card',
  imports: [DashCardComponent, MeterComponent, CountUpComponent, TranslocoPipe],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.handling.title' | transloco"
      [subtitle]="'RESTAURANTS_REVENUE.handling.subtitle' | transloco"
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      (retry)="store.retry('operations')">
      @if (store.handling(); as h) {
        <div class="body">
          <div class="meters">
            @if (h.decided > 0) {
              <app-meter
                [percent]="h.acceptedPercent"
                [valueText]="pct(h.acceptedPercent)"
                [play]="play()">
                <span label>
                  {{ 'RESTAURANTS_REVENUE.handling.accepted' | transloco }}
                  @if ((h.acceptedPercent ?? 0) >= goodAccepted) {
                    <span class="good"
                      >✓
                      {{
                        'RESTAURANTS_REVENUE.handling.good' | transloco
                      }}</span
                    >
                  }
                </span>
                <span caption>{{
                  'RESTAURANTS_REVENUE.handling.acceptedCaption'
                    | transloco
                      : {
                          accepted: count(h.accepted),
                          decided: count(h.decided)
                        }
                }}</span>
              </app-meter>
              <app-meter
                [percent]="h.rejectedPercent"
                [valueText]="pct(h.rejectedPercent)"
                [play]="play()">
                <span label>{{
                  'RESTAURANTS_REVENUE.handling.rejected' | transloco
                }}</span>
                <span caption>
                  @if (h.topReasons.length) {
                    {{
                      'RESTAURANTS_REVENUE.handling.topReasons'
                        | transloco: { reasons: h.topReasons.join(' · ') }
                    }}
                  } @else {
                    {{
                      'RESTAURANTS_REVENUE.handling.noRejections' | transloco
                    }}
                  }
                </span>
              </app-meter>
            } @else {
              <p class="muted-note">
                {{ 'RESTAURANTS_REVENUE.handling.nothingDecided' | transloco }}
              </p>
            }
            <div class="times">
              <app-meter [valueText]="locale.duration(h.medianAcceptSeconds)">
                <span label>
                  {{ 'RESTAURANTS_REVENUE.handling.medianAccept' | transloco }}
                  @if (
                    h.medianAcceptSeconds !== null &&
                    h.medianAcceptSeconds < acceptTarget
                  ) {
                    <span class="good"
                      >✓
                      {{
                        'RESTAURANTS_REVENUE.handling.good' | transloco
                      }}</span
                    >
                  }
                </span>
                <span caption>{{
                  'RESTAURANTS_REVENUE.handling.target' | transloco
                }}</span>
              </app-meter>
              <app-meter [valueText]="locale.duration(h.medianCompleteSeconds)">
                <span label>{{
                  'RESTAURANTS_REVENUE.handling.medianComplete' | transloco
                }}</span>
                <span caption>{{
                  'RESTAURANTS_REVENUE.handling.completeCaption' | transloco
                }}</span>
              </app-meter>
            </div>
          </div>
          <div class="vdivider" aria-hidden="true"></div>
          <div
            class="live"
            role="region"
            [attr.aria-label]="
              'RESTAURANTS_REVENUE.handling.rightNow' | transloco
            ">
            <div class="live__head">
              <h3 class="sub__title">
                {{ 'RESTAURANTS_REVENUE.handling.rightNow' | transloco }}
              </h3>
              <span class="live__badge"
                ><i></i
                >{{ 'RESTAURANTS_REVENUE.handling.live' | transloco }}</span
              >
            </div>
            <div class="status">
              <span class="status__icon" aria-hidden="true">
                <svg viewBox="0 0 18 18">
                  <circle cx="9" cy="9" r="7" />
                  <path d="M9 5v4l2.5 1.5" />
                </svg>
              </span>
              <span class="status__text">
                <strong>{{
                  'RESTAURANTS_REVENUE.handling.pending' | transloco
                }}</strong>
                <small>{{
                  'RESTAURANTS_REVENUE.handling.pendingSub' | transloco
                }}</small>
              </span>
              <app-count-up
                class="status__count"
                [value]="h.live.pendingNow"
                [play]="play()" />
            </div>
            <div class="status">
              <span class="status__icon" aria-hidden="true">
                <svg viewBox="0 0 18 18">
                  <path d="M3.5 9.5l3.5 3.5 7.5-8" />
                </svg>
              </span>
              <span class="status__text">
                <strong>{{
                  'RESTAURANTS_REVENUE.handling.awaiting' | transloco
                }}</strong>
                <small>{{
                  'RESTAURANTS_REVENUE.handling.awaitingSub' | transloco
                }}</small>
              </span>
              <app-count-up
                class="status__count"
                [value]="h.live.awaitingCompletion"
                [play]="play()" />
            </div>
            <div class="status" [class.status--alert]="h.live.refundIssues > 0">
              <span class="status__icon" aria-hidden="true">
                <svg viewBox="0 0 18 18">
                  <circle cx="9" cy="9" r="7" />
                  <path d="M9 12V9M9 6h.01" />
                </svg>
              </span>
              <span class="status__text">
                <strong>{{
                  'RESTAURANTS_REVENUE.handling.refunds' | transloco
                }}</strong>
                <small>{{
                  (h.live.refundIssues > 0
                    ? 'RESTAURANTS_REVENUE.handling.refundsSub'
                    : 'RESTAURANTS_REVENUE.handling.refundsNone'
                  ) | transloco
                }}</small>
              </span>
              <app-count-up
                class="status__count"
                [value]="h.live.refundIssues"
                [play]="play()" />
            </div>
          </div>
        </div>
      }
    </app-dash-card>
  `,
  styles: [
    CARD_SHARED_STYLES,
    `
      .body {
        display: flex;
        align-items: flex-start;
        gap: 32px;
      }
      .meters {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 24px;
      }
      .times {
        display: flex;
        gap: 32px;
      }
      .times app-meter {
        flex: 1 1 0;
      }
      .vdivider {
        width: 1px;
        flex: none;
        align-self: stretch;
        background: var(--dash-line);
      }
      .live {
        width: 360px;
        flex: none;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .live__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .live__badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        line-height: 18px;
        color: var(--viz-good);
      }
      .live__badge i {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
      }
      .good {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--viz-good-bg);
        color: var(--viz-good);
        font-size: 12px;
        line-height: 18px;
        font-weight: 600;
        white-space: nowrap;
      }
      .status {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 16px;
        border: 1px solid var(--dash-line);
        border-radius: 12px;
        background: var(--dash-surface);
      }
      .status__icon {
        width: 36px;
        height: 36px;
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        background: var(--dash-subtle);
      }
      .status__icon svg {
        width: 18px;
        height: 18px;
        fill: none;
        stroke: var(--dash-muted);
        stroke-width: 1.75;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .status__text {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .status__text strong {
        font-size: 14px;
        line-height: 20px;
        font-weight: 600;
        color: var(--dash-ink);
      }
      .status__text small {
        font-size: 12px;
        line-height: 18px;
        color: var(--dash-muted);
      }
      .status__count {
        font-size: 24px;
        line-height: 32px;
        font-weight: 600;
        color: var(--dash-ink);
      }
      .status--alert {
        border-color: var(--viz-critical);
        background: var(--viz-critical-bg);
      }
      .status--alert .status__icon {
        background: var(--dash-surface);
      }
      .status--alert .status__icon svg {
        stroke: var(--viz-critical);
      }
      .status--alert .status__text strong {
        color: var(--viz-critical);
      }
      @media (max-width: 991.98px) {
        .body {
          flex-direction: column;
          gap: 24px;
        }
        .vdivider {
          width: auto;
          height: 1px;
        }
        .live {
          width: auto;
        }
      }
      @media (max-width: 767.98px) {
        .times {
          flex-direction: column;
          gap: 24px;
        }
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HandlingCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  protected readonly locale = inject(RestaurantsRevenueLocale)
  protected readonly goodAccepted = GOOD_ACCEPTED_PERCENT
  protected readonly acceptTarget = ACCEPT_TARGET_SECONDS

  protected readonly state = computed(() =>
    cardState(this.store.operationsRes())
  )
  protected readonly stale = computed(() => isStale(this.store.operationsRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.operationsRes().errorCode)
  )
  protected readonly play = computed(() => this.store.operationsRes().motion)

  protected pct(value: number | null): string {
    return value === null ? '—' : formatViz(value, 'percent')
  }

  protected count(value: number): string {
    return formatViz(value, 'count')
  }
}
