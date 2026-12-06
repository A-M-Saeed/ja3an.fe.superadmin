import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { displayName } from '@core/restaurant-options/restaurant-name'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import { DeltaBadgeComponent } from '@shared/components/charts/delta-badge/delta-badge.component'
import { formatViz } from '@shared/components/charts/viz-format'
import { RestaurantRow } from '../restaurants-revenue.models'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { CARD_SHARED_STYLES, cardState, isStale } from './card-state'

/**
 * "Restaurants": the ranking by revenue (replaces the owner dashboard's
 * Branches table). Table on wide screens, a list on phones.
 */
@Component({
  selector: 'app-restaurants-card',
  imports: [DashCardComponent, DeltaBadgeComponent, TranslocoPipe],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.ranking.title' | transloco"
      [subtitle]="'RESTAURANTS_REVENUE.ranking.subtitle' | transloco"
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      (retry)="store.retry('ranking')">
      @if (store.ranking(); as rows) {
        <div class="table-scroll">
          <table class="dash-table wide-table">
            <thead>
              <tr>
                <th scope="col">
                  {{ 'RESTAURANTS_REVENUE.ranking.restaurant' | transloco }}
                </th>
                <th scope="col" class="rev-col">
                  {{ 'RESTAURANTS_REVENUE.ranking.revenue' | transloco }}
                </th>
                <th scope="col">
                  {{ 'RESTAURANTS_REVENUE.ranking.orders' | transloco }}
                </th>
                <th scope="col">
                  {{ 'RESTAURANTS_REVENUE.ranking.averageOrder' | transloco }}
                </th>
                <th scope="col">
                  {{ 'RESTAURANTS_REVENUE.ranking.medianAccept' | transloco }}
                </th>
                <th scope="col">
                  {{ 'RESTAURANTS_REVENUE.ranking.change' | transloco }}
                </th>
              </tr>
            </thead>
            <tbody class="viz-motion">
              @for (r of rows; track play() + ':' + r.id; let i = $index) {
                <tr>
                  <td>{{ name(r) }}</td>
                  <td class="rev-col">
                    <span class="rev">
                      <span class="rev__slot" aria-hidden="true">
                        <span
                          class="rev__bar"
                          [style.width.px]="barPx(r.barShare)"
                          [style.animation-delay.ms]="150 + i * 30"></span>
                      </span>
                      <span class="rev__amount">{{ money(r.revenue) }}</span>
                    </span>
                  </td>
                  <td>{{ count(r.orders) }}</td>
                  <td>{{ money(r.averageOrder) }}</td>
                  <td>{{ locale.duration(r.medianAcceptSeconds) }}</td>
                  <td><app-delta-badge [delta]="r.delta" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <ul class="list viz-motion">
          @for (r of rows; track play() + ':' + r.id; let i = $index) {
            <li class="list__row">
              <div class="list__top">
                <span class="list__name">{{ name(r) }}</span>
                <span class="list__rev">{{ money(r.revenue) }}</span>
              </div>
              <span class="list__track">
                <span
                  class="rev__bar"
                  [style.width.%]="r.barShare"
                  [style.animation-delay.ms]="150 + i * 30"></span>
              </span>
              <span class="list__meta">
                {{
                  'RESTAURANTS_REVENUE.ranking.rowSummary'
                    | transloco
                      : {
                          orders: count(r.orders),
                          average: money(r.averageOrder),
                          accept: locale.duration(r.medianAcceptSeconds)
                        }
                }}
                <app-delta-badge [delta]="r.delta" />
              </span>
            </li>
          }
        </ul>
      }
    </app-dash-card>
  `,
  styles: [
    CARD_SHARED_STYLES,
    `
      .dash-table .rev-col {
        width: 36%;
      }
      .dash-table td {
        padding: 12px 0;
      }
      .rev {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
      }
      /* A fixed slot in pixels: a bar sized in % of a flexible box could
         resolve to nothing inside an auto-width table cell. */
      .rev__slot {
        flex: 0 0 120px;
        width: 120px;
        display: flex;
        align-items: center;
        justify-content: flex-start;
      }
      .rev__amount {
        flex: none;
      }
      .rev__bar {
        flex: none;
        display: block;
        height: 8px;
        min-width: 4px;
        border-radius: 4px;
        background: var(--viz-series-1);
        transform-origin: left center;
        animation: viz-grow 500ms cubic-bezier(0, 0, 0.58, 1) both;
      }
      :host-context([dir='rtl']) .rev__bar {
        transform-origin: right center;
      }
      .list {
        display: none;
        flex-direction: column;
        gap: 16px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .list__row {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .list__top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 14px;
        line-height: 20px;
        color: var(--dash-ink);
      }
      .list__name {
        font-weight: 600;
      }
      .list__rev {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .list__track {
        display: flex;
        height: 8px;
      }
      .list__meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        line-height: 18px;
        color: var(--dash-muted);
      }
      @media (max-width: 767.98px) {
        .table-scroll {
          display: none;
        }
        .list {
          display: flex;
        }
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantsCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  protected readonly locale = inject(RestaurantsRevenueLocale)

  protected readonly state = computed(() => cardState(this.store.rankingRes()))
  protected readonly stale = computed(() => isStale(this.store.rankingRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.rankingRes().errorCode)
  )
  protected readonly play = computed(() => this.store.rankingRes().motion)

  private readonly unnamed = computed(() =>
    this.locale.t('RESTAURANTS_REVENUE.unnamed')
  )

  protected name(row: RestaurantRow): string {
    return displayName(row, this.locale.lang(), this.unnamed())
  }

  /** Bar length in the 120 px slot: revenue / the top restaurant, at least 4 px. */
  protected barPx(share: number): number {
    return Math.max(4, Math.round((Math.max(0, share) / 100) * 120))
  }

  protected count(value: number): string {
    return formatViz(value, 'count')
  }

  protected money(value: number): string {
    return formatViz(value, 'money', this.locale.currency())
  }
}
