import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import { DeltaBadgeComponent } from '@shared/components/charts/delta-badge/delta-badge.component'
import { formatViz } from '@shared/components/charts/viz-format'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { CARD_SHARED_STYLES, cardState, isStale } from './card-state'

/**
 * "Top items": best sellers by orders, with revenue and the change in orders.
 * The page renders it only while exactly one restaurant is selected.
 */
@Component({
  selector: 'app-top-items-card',
  imports: [DashCardComponent, DeltaBadgeComponent, TranslocoPipe],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.topItems.title' | transloco"
      [subtitle]="
        'RESTAURANTS_REVENUE.topItems.subtitle'
          | transloco: { period: locale.periodPhrase() }
      "
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      (retry)="store.retry('topItems')">
      @if (store.topItems(); as items) {
        @if (items.length) {
          <div class="table-scroll">
            <table class="dash-table">
              <thead>
                <tr>
                  <th scope="col">
                    {{ 'RESTAURANTS_REVENUE.topItems.item' | transloco }}
                  </th>
                  <th scope="col" class="wide">
                    {{ 'RESTAURANTS_REVENUE.topItems.orders' | transloco }}
                  </th>
                  <th scope="col">
                    {{ 'RESTAURANTS_REVENUE.topItems.revenue' | transloco }}
                  </th>
                  <th scope="col" class="wide">
                    {{ 'RESTAURANTS_REVENUE.topItems.trend' | transloco }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (item of items; track item.id) {
                  <tr>
                    <td>
                      <span class="item">
                        @if (item.imageUrl) {
                          <img
                            class="item__img"
                            [src]="item.imageUrl"
                            alt=""
                            loading="lazy" />
                        } @else {
                          <span
                            class="item__img item__img--initial"
                            aria-hidden="true"
                            >{{
                              initial(locale.rtl() ? item.nameAr : item.name)
                            }}</span
                          >
                        }
                        <span class="item__text">
                          <span class="item__name">{{
                            locale.rtl() ? item.nameAr : item.name
                          }}</span>
                          <span class="item__meta">
                            {{
                              'RESTAURANTS_REVENUE.topItems.ordersCount'
                                | transloco: { count: count(item.orders) }
                            }}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td class="wide">{{ count(item.orders) }}</td>
                    <td>
                      {{ money(item.revenue) }}
                      <span class="narrow"
                        ><app-delta-badge [delta]="item.delta"
                      /></span>
                    </td>
                    <td class="wide">
                      <app-delta-badge [delta]="item.delta" />
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="muted-note">
            {{ 'RESTAURANTS_REVENUE.topItems.empty' | transloco }}
          </p>
        }
      }
    </app-dash-card>
  `,
  styles: [
    CARD_SHARED_STYLES,
    `
      .item {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      .item__img {
        width: 36px;
        height: 36px;
        flex: none;
        border-radius: 8px;
        object-fit: cover;
        background: var(--dash-subtle);
      }
      .item__img--initial {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--viz-series-1);
        font-weight: 600;
      }
      .item__text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .item__name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 220px;
      }
      .item__meta {
        display: none;
        font-size: 12px;
        line-height: 18px;
        color: var(--dash-muted);
      }
      .narrow {
        display: none;
      }
      @media (max-width: 767.98px) {
        .wide,
        th.wide {
          display: none;
        }
        .item__meta {
          display: block;
        }
        .narrow {
          display: flex;
          justify-content: flex-end;
          margin-top: 2px;
        }
        .item__name {
          max-width: 150px;
        }
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TopItemsCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  protected readonly locale = inject(RestaurantsRevenueLocale)

  protected readonly state = computed(() => cardState(this.store.topItemsRes()))
  protected readonly stale = computed(() => isStale(this.store.topItemsRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.topItemsRes().errorCode)
  )

  protected count(value: number): string {
    return formatViz(value, 'count')
  }

  protected money(value: number): string {
    return formatViz(value, 'money', this.locale.currency())
  }

  protected initial(name: string): string {
    return (name ?? '').trim().charAt(0).toUpperCase() || '·'
  }
}
