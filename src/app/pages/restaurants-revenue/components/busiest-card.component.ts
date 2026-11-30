import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { DashCardComponent } from '@shared/components/charts/dash-card/dash-card.component'
import { HeatmapComponent } from '@shared/components/charts/heatmap/heatmap.component'
import { formatViz } from '@shared/components/charts/viz-format'
import { hourLabel, weekdayShort } from '../restaurants-revenue.labels'
import { RestaurantsRevenueLocale } from '../restaurants-revenue.locale'
import { RestaurantsRevenueStore } from '../restaurants-revenue.store'
import { CARD_SHARED_STYLES, cardState, isStale } from './card-state'

/** "Busiest times": orders per weekday and hour, Cairo time. */
@Component({
  selector: 'app-busiest-card',
  imports: [DashCardComponent, HeatmapComponent, TranslocoPipe],
  template: `
    <app-dash-card
      [title]="'RESTAURANTS_REVENUE.busiest.title' | transloco"
      [subtitle]="
        'RESTAURANTS_REVENUE.busiest.subtitle'
          | transloco: { period: locale.periodPhrase() }
      "
      [state]="state()"
      [stale]="stale()"
      [errorText]="errorText()"
      (retry)="store.retry('heatmap')">
      <div actions class="ramp" aria-hidden="true">
        <span>{{ 'RESTAURANTS_REVENUE.busiest.fewer' | transloco }}</span>
        @for (step of steps; track step) {
          <i [style.background]="'var(--viz-seq-' + step + ')'"></i>
        }
        <span>{{ 'RESTAURANTS_REVENUE.busiest.more' | transloco }}</span>
      </div>
      @if (store.heatmap(); as map) {
        @if (map.max > 0) {
          <app-heatmap
            [data]="map"
            [dayLabels]="dayLabels()"
            [hourLabel]="hourFn()"
            [cellLabel]="cellFn()"
            [peakText]="peakText()"
            [ariaLabel]="'RESTAURANTS_REVENUE.busiest.title' | transloco"
            [play]="store.heatmapRes().motion" />
          @if (peakText()) {
            <p class="peak">
              <i></i
              >{{
                'RESTAURANTS_REVENUE.busiest.peakLine'
                  | transloco: { peak: peakText() }
              }}
            </p>
          }
        } @else {
          <p class="muted-note">
            {{ 'RESTAURANTS_REVENUE.busiest.empty' | transloco }}
          </p>
        }
      }
    </app-dash-card>
  `,
  styles: [
    CARD_SHARED_STYLES,
    `
      .ramp {
        display: flex;
        align-items: center;
        gap: 2px;
        font-size: 12px;
        line-height: 18px;
        color: var(--dash-muted);
      }
      .ramp span:first-child {
        margin-inline-end: 6px;
      }
      .ramp span:last-child {
        margin-inline-start: 6px;
      }
      .ramp i {
        width: 16px;
        height: 10px;
        border-radius: 2px;
      }
      .peak {
        display: none;
        align-items: center;
        gap: 8px;
        margin: 0;
        font-size: 12px;
        line-height: 18px;
        font-weight: 600;
        color: var(--dash-ink);
      }
      .peak i {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        background: var(--viz-seq-6);
      }
      @media (max-width: 767.98px) {
        .peak {
          display: flex;
        }
        .ramp {
          display: none;
        }
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BusiestCardComponent {
  protected readonly store = inject(RestaurantsRevenueStore)
  protected readonly locale = inject(RestaurantsRevenueLocale)
  protected readonly steps = [1, 2, 3, 4, 5, 6]

  protected readonly state = computed(() => cardState(this.store.heatmapRes()))
  protected readonly stale = computed(() => isStale(this.store.heatmapRes()))
  protected readonly errorText = computed(() =>
    this.locale.errorText(this.store.heatmapRes().errorCode)
  )

  protected readonly dayLabels = computed(() => {
    const lang = this.locale.lang()
    return [0, 1, 2, 3, 4, 5, 6].map((d) => weekdayShort(d, lang))
  })

  protected readonly hourFn = computed(() => {
    const lang = this.locale.lang()
    return (hour: number) => hourLabel(hour, lang)
  })

  protected readonly cellFn = computed(() => {
    const days = this.dayLabels()
    const hour = this.hourFn()
    this.locale.lang()
    return (weekday: number, h: number, count: number) =>
      this.locale.t('RESTAURANTS_REVENUE.busiest.cell', {
        day: days[weekday],
        hour: hour(h),
        count: formatViz(count, 'count')
      })
  })

  protected readonly peakText = computed(() => {
    const peak = this.store.heatmap()?.peak
    return peak ? this.cellFn()(peak.weekday, peak.hour, peak.count) : ''
  })
}
