import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import {
  RankedBarRow,
  RankedBarsComponent
} from '@shared/components/charts/ranked-bars/ranked-bars.component'
import {
  ShareBarComponent,
  ShareBarRow,
  ShareLegendComponent
} from '@shared/components/charts/share-bar/share-bar.component'
import { formatViz } from '@shared/components/charts/viz-format'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { CARD_SHARED_STYLES, cardState, isStale } from './card-state'

/** "Where orders come from" (channels) and "Order type". */
@Component({
  selector: 'app-sources-card',
  imports: [
    DashCardComponent,
    ShareBarComponent,
    ShareLegendComponent,
    RankedBarsComponent,
    TranslocoPipe
  ],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.sources.title' | transloco"
      [subtitle]="
        'RESTAURANTS_REVENUE.sources.subtitle'
          | transloco: { count: ordersText() }
      "
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      (retry)="store.retry('overview')">
      <app-share-bar
        [rows]="channels()"
        [height]="28"
        [play]="play()"
        [ariaLabel]="channelsAria()" />
      <app-share-legend [rows]="channels()" />
      <div class="divider"></div>
      <div class="sub">
        <h3 class="sub__title">
          {{ 'RESTAURANTS_REVENUE.sources.orderType' | transloco }}
        </h3>
        <p class="sub__text">
          {{ 'RESTAURANTS_REVENUE.sources.orderTypeSub' | transloco }}
        </p>
      </div>
      <app-ranked-bars [rows]="orderTypes()" [play]="play()" />
    </app-dash-card>
  `,
  styles: CARD_SHARED_STYLES,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SourcesCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  private readonly locale = inject(RestaurantsRevenueLocale)

  protected readonly state = computed(() => cardState(this.store.overviewRes()))
  protected readonly stale = computed(() => isStale(this.store.overviewRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.overviewRes().errorCode)
  )
  protected readonly play = computed(() => this.store.overviewRes().motion)

  protected readonly ordersText = computed(() =>
    formatViz(this.store.overview()?.channelOrders ?? 0, 'count')
  )

  protected readonly channels = computed<ShareBarRow[]>(() =>
    (this.store.overview()?.channels ?? []).map((row) => ({
      ...row,
      valueText: formatViz(row.value, 'count')
    }))
  )

  protected readonly channelsAria = computed(() =>
    this.channels()
      .map((row) => `${this.locale.t(row.labelKey)} ${row.share}%`)
      .join(', ')
  )

  protected readonly orderTypes = computed<RankedBarRow[]>(() => {
    const rows = this.store.overview()?.orderTypes ?? []
    const top = Math.max(0, ...rows.map((r) => r.value))
    return rows.map((row) => ({
      key: row.key,
      labelKey: row.labelKey,
      color: row.color,
      valueText: `${formatViz(row.value, 'count')} · ${row.share}%`,
      // Bars share one scale: the share of all orders, so 50% is half a track.
      share: top > 0 ? row.share : 0
    }))
  })
}
