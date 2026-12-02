import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import { CurrencySelectComponent } from '@shared/components/currency-select/currency-select.component'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import { KpiTileComponent } from '@shared/components/charts/kpi-tile/kpi-tile.component'
import { VizFormat, formatViz } from '@shared/components/charts/viz-format'
import { resolveErrorKey } from '@shared/components/error-key'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import { RestaurantPickerComponent } from '@shared/components/restaurant-picker/restaurant-picker.component'
import { TranslocoService } from '@jsverse/transloco'
import { BranchFilterComponent } from './branch-filter/branch-filter.component'
import { BusiestCardComponent } from './components/busiest-card.component'
import { HandlingCardComponent } from './components/handling-card.component'
import { PaymentsCardComponent } from './components/payments-card.component'
import { RestaurantsCardComponent } from './components/restaurants-card.component'
import { RevenueCardComponent } from './components/revenue-card.component'
import { RevenueEmptyComponent } from './components/revenue-empty.component'
import { SourcesCardComponent } from './components/sources-card.component'
import { TopItemsCardComponent } from './components/top-items-card.component'
import { timeOfDay, shortDate } from './restaurants-revenue.labels'
import { RestaurantsRevenueLocale } from './restaurants-revenue.locale'
import { KpiKey, KpiTile } from './restaurants-revenue.models'
import { MAX_RESTAURANT_IDS } from './restaurants-revenue-api.types'
import { RestaurantsRevenueStore } from './restaurants-revenue.store'

const KPI_LABELS: Record<KpiKey, string> = {
  revenue: 'RESTAURANTS_REVENUE.kpi.revenue',
  orders: 'RESTAURANTS_REVENUE.kpi.orders',
  averageOrder: 'RESTAURANTS_REVENUE.kpi.averageOrder',
  conversion: 'RESTAURANTS_REVENUE.kpi.conversion'
}

/**
 * Restaurants revenue (spec 001): the restaurant owner's dashboard at
 * platform level. One page for revenue, order handling and busiest times;
 * every card loads, fails and retries on its own.
 */
@Component({
  selector: 'app-restaurants-revenue-page',
  imports: [
    BranchFilterComponent,
    BusiestCardComponent,
    ButtonModule,
    CurrencySelectComponent,
    DashCardComponent,
    HandlingCardComponent,
    KpiTileComponent,
    PaymentsCardComponent,
    PeriodFilterComponent,
    RestaurantPickerComponent,
    RestaurantsCardComponent,
    RevenueCardComponent,
    RevenueEmptyComponent,
    SkeletonModule,
    SourcesCardComponent,
    TopItemsCardComponent,
    TranslocoDirective
  ],
  // The store lives and dies with the page: leaving it stops the timer and
  // drops the filters and data, so a return starts fresh.
  providers: [RestaurantsRevenueStore, RestaurantsRevenueLocale],
  templateUrl: './restaurants-revenue.page.html',
  styleUrl: './restaurants-revenue.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantsRevenuePageComponent implements OnInit, OnDestroy {
  protected readonly store = inject(RestaurantsRevenueStore)
  protected readonly locale = inject(RestaurantsRevenueLocale)
  private readonly transloco = inject(TranslocoService)
  private readonly destroyRef = inject(DestroyRef)
  protected readonly maxRestaurants = MAX_RESTAURANT_IDS

  /** Ticks every 30 s so "Updated 2 min ago" stays true. */
  private readonly now = signal(Date.now())

  protected readonly kpiLabels = KPI_LABELS

  protected readonly updatedText = computed(() => {
    const at = this.store.lastUpdated()
    if (!at) return ''
    const minutes = Math.floor((this.now() - at.getTime()) / 60_000)
    if (minutes < 1) return this.locale.t('RESTAURANTS_REVENUE.updatedJustNow')
    return this.locale.t('RESTAURANTS_REVENUE.updatedMinutes', {
      count: minutes
    })
  })

  /**
   * "Compared with yesterday until 1:25 PM" for today (the server compares
   * the same time of day), "Compared with the day before" for one past day,
   * "Compared with the previous 30 days" otherwise. A custom range is named
   * first.
   */
  protected readonly compareCaption = computed(() => {
    const days = this.store.rangeDays()
    const until = this.store.overview()?.comparedUntil
    let text: string
    if (days === 1 && until) {
      text = this.locale.t('RESTAURANTS_REVENUE.compare.yesterdayUntil', {
        time: timeOfDay(until, this.locale.lang())
      })
    } else if (days === 1) {
      text = this.locale.t('RESTAURANTS_REVENUE.compare.previousDay')
    } else {
      text = this.locale.t('RESTAURANTS_REVENUE.compare.previousDays', {
        count: days
      })
    }
    if (this.store.period().preset !== 'custom') return text
    const r = this.store.range()
    const lang = this.locale.lang()
    return `${shortDate(r.from, lang)} – ${shortDate(r.to, lang)} · ${text}`
  })

  protected readonly overviewError = computed(() =>
    this.store.overviewRes().status === 'error'
      ? this.locale.errorText(this.store.overviewRes().errorCode)
      : null
  )

  protected readonly optionsErrorKey = computed(() =>
    resolveErrorKey(this.transloco, this.store.options().errorCode)
  )
  protected readonly branchesErrorKey = computed(() =>
    resolveErrorKey(this.transloco, this.store.branches().errorCode)
  )

  ngOnInit(): void {
    this.store.startAutoRefresh()
    const timer = setInterval(() => this.now.set(Date.now()), 30_000)
    this.destroyRef.onDestroy(() => clearInterval(timer))
  }

  ngOnDestroy(): void {
    this.store.stopAutoRefresh()
  }

  protected refresh(): void {
    this.now.set(Date.now())
    this.store.refresh()
  }

  /** KPI tiles show whole currency units; tables and tooltips keep decimals. */
  protected tileFormat(tile: KpiTile): VizFormat {
    return tile.format === 'money' ? 'moneyWhole' : tile.format
  }

  /**
   * The line under a KPI value: how it compares with the previous period,
   * led by what the value is when it is not a single restaurant's.
   */
  protected caption(tile: KpiTile): string {
    const t = (key: string, params?: Record<string, unknown>) =>
      this.locale.t(key, params)
    if (tile.key === 'conversion') {
      return t('RESTAURANTS_REVENUE.kpi.viewsUnavailable')
    }
    if (tile.current === null) return t('RESTAURANTS_REVENUE.kpi.noOrders')
    const versus = t('RESTAURANTS_REVENUE.kpi.vsPrevious', {
      value: formatViz(
        tile.previous ?? 0,
        this.tileFormat(tile),
        this.locale.currency()
      ),
      period: this.locale.previousPhrase()
    })
    const mode = this.store.viewMode()
    if (mode === 'average') {
      return `${t('RESTAURANTS_REVENUE.kpi.averageCaption')} · ${versus}`
    }
    if (mode === 'multi') {
      const count = t('RESTAURANTS_REVENUE.kpi.selectedCount', {
        count: this.store.restaurantIds().length
      })
      return `${count} · ${versus}`
    }
    return versus
  }

  /**
   * Beside the selection's own value: "Average: 4,210 EGP" for one restaurant,
   * "Average per restaurant: 4,210 EGP" for several. None without a selection.
   */
  protected secondary(tile: KpiTile): string {
    if (tile.average === null || tile.current === null) return ''
    const value = tile.averageDecimal
      ? formatViz(tile.average, 'decimal')
      : formatViz(tile.average, this.tileFormat(tile), this.locale.currency())
    const key =
      this.store.viewMode() === 'single'
        ? 'RESTAURANTS_REVENUE.kpi.averageShort'
        : 'RESTAURANTS_REVENUE.kpi.averagePerRestaurant'
    return this.locale.t(key, { value })
  }
}
