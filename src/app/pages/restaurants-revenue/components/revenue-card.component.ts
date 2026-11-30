import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import {
  LineTooltip,
  RevenueLineChartComponent
} from '@shared/components/charts/revenue-line-chart/revenue-line-chart.component'
import { formatViz } from '@shared/components/charts/viz-format'
import { percentDelta } from '../restaurants-revenue.definitions'
import { hourLabel, longDate, shortDate } from '../restaurants-revenue.labels'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { cardState, isStale } from './card-state'

/**
 * "Revenue over time". No selection: the average per restaurant against its
 * previous period. One restaurant: it against its previous period, with the
 * average as a dashed guide. Several: one line each (top 6) and the guide.
 */
@Component({
  selector: 'app-revenue-card',
  imports: [DashCardComponent, RevenueLineChartComponent, TranslocoPipe],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.revenue.title' | transloco"
      [subtitle]="subtitle()"
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      [skeletonLines]="[100, 100, 100, 100, 100, 100, 70]"
      (retry)="store.retry('overview')">
      <div actions class="legend" aria-hidden="true">
        @if (mode() === 'multi') {
          @for (line of lineViews(); track line.id) {
            <span class="legend__item"
              ><i class="legend__line" [style.border-top-color]="line.color"></i
              >{{ line.name }}</span
            >
          }
        } @else {
          <span class="legend__item"
            ><i class="legend__line"></i>{{ currentLabel() }}</span
          >
          <span class="legend__item"
            ><i class="legend__line legend__line--prev"></i
            >{{ previousLabel() }}</span
          >
        }
        @if (showAverageLine()) {
          <span class="legend__item"
            ><i class="legend__line legend__line--avg"></i
            >{{ 'RESTAURANTS_REVENUE.revenue.average' | transloco }}</span
          >
        }
      </div>
      @if (store.overview(); as ov) {
        <app-revenue-line-chart
          [labels]="labels()"
          [current]="primary()"
          [previous]="previousLine()"
          [average]="showAverageLine() ? ov.series.averageRevenue : []"
          [lines]="chartLines()"
          [tooltipFor]="tooltipFor()"
          [rtl]="locale.rtl()"
          [play]="store.overviewRes().motion"
          [ariaLabel]="'RESTAURANTS_REVENUE.revenue.aria' | transloco" />
        @if (truncatedNote(); as note) {
          <p class="note">{{ note }}</p>
        }
        <p class="hint">{{ 'RESTAURANTS_REVENUE.revenue.hint' | transloco }}</p>
      }
    </app-dash-card>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    app-dash-card {
      height: 100%;
    }
    .legend {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .legend__item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
      white-space: nowrap;
    }
    .legend__line {
      display: inline-block;
      width: 16px;
      height: 0;
      border-top: 2px solid var(--viz-series-1);
    }
    .legend__line--prev {
      border-top: 1.5px dashed var(--viz-previous);
    }
    .legend__line--avg {
      border-top: 2px dashed var(--viz-average);
    }
    .note {
      margin: 0;
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    .hint {
      display: none;
      margin: 0;
      font-size: 12px;
      line-height: 18px;
      color: var(--dash-muted);
    }
    @media (max-width: 767.98px) {
      .hint {
        display: block;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RevenueCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  protected readonly locale = inject(RestaurantsRevenueLocale)

  protected readonly state = computed(() => cardState(this.store.overviewRes()))
  protected readonly stale = computed(() => isStale(this.store.overviewRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.overviewRes().errorCode)
  )

  protected readonly mode = this.store.viewMode

  /** The average line needs at least one restaurant with sales. */
  protected readonly hasAverage = computed(
    () => (this.store.overview()?.average.restaurantCount ?? 0) > 0
  )

  /** Without a selection the average IS the line; otherwise it is a guide. */
  protected readonly showAverageLine = computed(
    () => this.mode() !== 'average' && this.hasAverage()
  )

  /** The solid line (single restaurant, or the average with no selection). */
  protected readonly primary = computed(() => {
    const s = this.store.overview()?.series
    if (!s) return []
    return this.mode() === 'average' ? s.averageRevenue : s.revenue
  })

  /** Several restaurants draw lines only: no previous period. */
  protected readonly previousLine = computed(() => {
    const s = this.store.overview()?.series
    if (!s || this.mode() === 'multi') return []
    return this.mode() === 'average'
      ? s.averagePreviousRevenue
      : s.previousRevenue
  })

  protected readonly lineViews = computed(() => {
    const lang = this.locale.lang()
    return (this.store.overview()?.series.restaurantLines ?? []).map(
      (line, i) => ({
        ...line,
        name: (lang === 'ar' ? line.nameAr : line.nameEn) || line.id,
        color: `var(--viz-series-${(i % 6) + 1})`
      })
    )
  })

  protected readonly chartLines = computed(() =>
    this.mode() === 'multi'
      ? this.lineViews().map((line) => ({ data: line.revenue }))
      : []
  )

  protected readonly currentLabel = computed(() =>
    this.mode() === 'average'
      ? this.locale.t('RESTAURANTS_REVENUE.revenue.average')
      : this.locale.t('RESTAURANTS_REVENUE.revenue.thisPeriod')
  )

  protected readonly truncatedNote = computed(() => {
    const ov = this.store.overview()
    if (this.mode() !== 'multi' || !ov?.linesTruncated) return null
    return this.locale.t('RESTAURANTS_REVENUE.revenue.linesTruncated', {
      shown: ov.series.restaurantLines.length,
      total: ov.totalSelected
    })
  })

  protected readonly subtitle = computed(() => {
    const hourly = this.store.overview()?.granularity === 'hour'
    return this.locale.t(
      hourly
        ? 'RESTAURANTS_REVENUE.revenue.subtitleHourly'
        : 'RESTAURANTS_REVENUE.revenue.subtitleDaily',
      { currency: this.locale.currency() }
    )
  })

  protected readonly previousLabel = computed(() =>
    this.store.rangeDays() === 1
      ? this.locale.t('RESTAURANTS_REVENUE.revenue.previousDay')
      : this.locale.t('RESTAURANTS_REVENUE.revenue.previousDays', {
          count: this.store.rangeDays()
        })
  )

  protected readonly labels = computed(() => {
    const ov = this.store.overview()
    if (!ov) return []
    const lang = this.locale.lang()
    return ov.series.buckets.map((b) =>
      ov.granularity === 'hour'
        ? hourLabel(Number(b.slice(11, 13)), lang)
        : shortDate(b, lang)
    )
  })

  protected readonly tooltipFor = computed(() => {
    const ov = this.store.overview()
    const lang = this.locale.lang()
    const currency = this.locale.currency()
    const mode = this.mode()
    const showAverage = this.showAverageLine()
    const lines = this.lineViews()
    const t = (key: string) => this.locale.t(key)
    return (index: number): LineTooltip | null => {
      if (!ov) return null
      const s = ov.series
      const bucket = s.buckets[index]
      if (bucket === undefined) return null
      const title =
        ov.granularity === 'hour'
          ? `${longDate(bucket, lang)} · ${hourLabel(Number(bucket.slice(11, 13)), lang)}`
          : longDate(bucket, lang)
      const money = (value: number) => formatViz(value, 'money', currency)
      const averageRow = {
        label: t('RESTAURANTS_REVENUE.revenue.tooltipAverage'),
        value: money(s.averageRevenue[index])
      }
      if (mode === 'multi') {
        const total = lines.reduce((sum, l) => sum + (l.revenue[index] ?? 0), 0)
        return {
          title,
          value: money(total),
          rows: [
            ...lines.map((l) => ({
              label: l.name,
              value: money(l.revenue[index] ?? 0)
            })),
            ...(showAverage ? [averageRow] : [])
          ],
          delta: null,
          deltaLabel: ''
        }
      }
      const average = mode === 'average'
      const revenue = average ? s.averageRevenue[index] : s.revenue[index]
      const orders = average ? s.averageOrders[index] : s.orders[index]
      const previous = average
        ? s.averagePreviousRevenue[index]
        : s.previousRevenue[index]
      const rows = [
        {
          label: t('RESTAURANTS_REVENUE.revenue.tooltipOrders'),
          value: formatViz(orders, average ? 'decimal' : 'count')
        },
        {
          label: t('RESTAURANTS_REVENUE.revenue.tooltipPrevious'),
          value: previous === null ? '—' : money(previous)
        }
      ]
      if (showAverage) rows.push(averageRow)
      return {
        title,
        value: money(revenue),
        rows,
        delta: previous === null ? null : percentDelta(revenue, previous),
        deltaLabel: t('RESTAURANTS_REVENUE.revenue.tooltipVs')
      }
    }
  })
}
