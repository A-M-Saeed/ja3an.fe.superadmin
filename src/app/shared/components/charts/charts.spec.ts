import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { DashCardComponent } from './dash-card/dash-card.component'
import {
  DeltaBadgeComponent,
  deltaText
} from './delta-badge/delta-badge.component'
import { HeatmapComponent } from './heatmap/heatmap.component'
import { KpiTileComponent } from './kpi-tile/kpi-tile.component'
import { MeterComponent } from './meter/meter.component'
import { RankedBarsComponent } from './ranked-bars/ranked-bars.component'
import { ShareBarComponent } from './share-bar/share-bar.component'
import { sparkPath } from './sparkline/sparkline.component'
import { formatCompact, formatViz } from './viz-format'
import { withAlpha } from './viz-theme'
import { clamp01, easeOut } from './viz-motion'

describe('dashboard chart pieces', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    })
  })

  describe('formats', () => {
    it('formats with Latin digits', () => {
      expect(formatViz(1234.5, 'count')).toBe('1,235')
      expect(formatViz(6.789, 'percent')).toBe('6.8%')
      expect(formatViz(143.5, 'money', 'EGP')).toBe('143.50 EGP')
      expect(formatViz(2.5, 'decimal')).toBe('2.5')
      expect(formatViz(NaN, 'count')).toBe('—')
    })

    it('writes whole currency units for KPI tiles and keeps the Arabic word', () => {
      expect(formatViz(186606.78, 'moneyWhole', 'EGP')).toBe('186,607 EGP')
      expect(formatViz(1234.5, 'money', 'جنيه')).toBe('1,234.50 جنيه')
      expect(formatViz(5, 'moneyWhole')).toBe('5')
    })

    it('compacts axis numbers', () => {
      expect(formatCompact(12000)).toBe('12K')
      expect(formatCompact(1_200_000)).toBe('1.2M')
    })

    it('adds alpha to a hex colour and leaves other colours alone', () => {
      expect(withAlpha('#7a3b76', 0.18)).toBe('rgba(122, 59, 118, 0.18)')
      expect(withAlpha('var(--x)', 0.5)).toBe('var(--x)')
    })

    it('eases between 0 and 1', () => {
      expect(easeOut(0)).toBe(0)
      expect(easeOut(1)).toBe(1)
      expect(clamp01(2)).toBe(1)
      expect(clamp01(-1)).toBe(0)
    })
  })

  describe('delta badge', () => {
    it('writes deltas with a true minus sign and a unit', () => {
      expect(
        deltaText({
          direction: 'up',
          value: 12.4,
          unit: 'percent',
          tone: 'good'
        })
      ).toBe('+12.4%')
      expect(
        deltaText({ direction: 'down', value: 3, unit: 'percent', tone: 'bad' })
      ).toBe('−3%')
      expect(
        deltaText({
          direction: 'down',
          value: 0.4,
          unit: 'points',
          tone: 'bad'
        })
      ).toBe('−0.4')
      expect(deltaText(null)).toBe('')
    })

    it('renders a chip with its tone and an accessible label', () => {
      const fixture = TestBed.createComponent(DeltaBadgeComponent)
      fixture.componentRef.setInput('delta', {
        direction: 'up',
        value: 8.1,
        unit: 'percent',
        tone: 'good'
      })
      fixture.detectChanges()
      const chip = fixture.nativeElement.querySelector('.delta') as HTMLElement
      expect(chip.classList).toContain('delta--good')
      expect(chip.textContent).toContain('+8.1%')
      expect(chip.getAttribute('aria-label')).toBe(
        'Up +8.1% on the previous period'
      )
    })

    it('says "New" when the previous period had nothing and "pt" for points', () => {
      const fixture = TestBed.createComponent(DeltaBadgeComponent)
      fixture.componentRef.setInput('delta', {
        direction: 'new',
        value: null,
        unit: 'percent',
        tone: 'neutral'
      })
      fixture.detectChanges()
      expect(fixture.nativeElement.textContent).toContain('New')
      fixture.componentRef.setInput('delta', {
        direction: 'up',
        value: 1.2,
        unit: 'points',
        tone: 'good'
      })
      fixture.detectChanges()
      expect(fixture.nativeElement.textContent).toContain('pt')
    })

    it('renders nothing for an empty delta', () => {
      const fixture = TestBed.createComponent(DeltaBadgeComponent)
      fixture.componentRef.setInput('delta', {
        direction: 'none',
        value: null,
        unit: 'percent',
        tone: 'neutral'
      })
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('.delta')).toBeNull()
    })
  })

  describe('kpi tile', () => {
    it('renders its final value, sparkline and the secondary average line', () => {
      const fixture = TestBed.createComponent(KpiTileComponent)
      fixture.componentRef.setInput('label', 'Orders')
      fixture.componentRef.setInput('value', 1284)
      fixture.componentRef.setInput('caption', 'vs 1,188')
      fixture.componentRef.setInput('secondary', 'Average per restaurant: 5')
      fixture.componentRef.setInput('spark', [1, 3, 2])
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.textContent).toContain('1,284')
      expect(el.querySelector('app-sparkline')).not.toBeNull()
      expect(el.querySelector('.tile__secondary')?.textContent).toContain(
        'Average per restaurant: 5'
      )
    })

    it('shows a dash and no chip, line or secondary for a missing value', () => {
      const fixture = TestBed.createComponent(KpiTileComponent)
      fixture.componentRef.setInput('label', 'Conversion')
      fixture.componentRef.setInput('value', null)
      fixture.componentRef.setInput('spark', [1, 2])
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.textContent).toContain('—')
      expect(el.querySelector('app-delta-badge')).toBeNull()
      expect(el.querySelector('app-sparkline')).toBeNull()
      expect(el.querySelector('.tile__secondary')).toBeNull()
    })

    it('steps the font down for long values', () => {
      const fixture = TestBed.createComponent(KpiTileComponent)
      fixture.componentRef.setInput('label', 'Revenue')
      fixture.componentRef.setInput('value', 186606.78)
      fixture.componentRef.setInput('format', 'moneyWhole')
      fixture.componentRef.setInput('currency', 'EGP')
      fixture.detectChanges()
      const value = fixture.nativeElement.querySelector(
        '.tile__value'
      ) as HTMLElement
      expect(value.textContent).toContain('186,607 EGP')
      expect(value.classList).toContain('tile__value--md')
    })
  })

  describe('dash card', () => {
    it('shows a skeleton, then its content, dimmed while stale', () => {
      const fixture = TestBed.createComponent(DashCardComponent)
      fixture.componentRef.setInput('title', 'Revenue')
      fixture.componentRef.setInput('state', 'loading')
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.querySelector('.card__skeleton')).not.toBeNull()
      expect(el.querySelector('.card__body')).toBeNull()
      fixture.componentRef.setInput('state', 'ready')
      fixture.componentRef.setInput('stale', true)
      fixture.detectChanges()
      const body = el.querySelector('.card__body') as HTMLElement
      expect(body.classList).toContain('card__body--stale')
      expect(body.getAttribute('aria-busy')).toBe('true')
    })

    it('shows the error with a Try again button that emits retry', () => {
      const fixture = TestBed.createComponent(DashCardComponent)
      fixture.componentRef.setInput('title', 'Revenue')
      fixture.componentRef.setInput('state', 'error')
      fixture.componentRef.setInput('errorText', 'Server problem')
      let retried = 0
      fixture.componentInstance.retry.subscribe(() => retried++)
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.querySelector('[role="alert"]')?.textContent).toContain(
        'Server problem'
      )
      const button = el.querySelector('.card__retry') as HTMLButtonElement
      expect(button.textContent?.trim()).toBe('Try again')
      button.click()
      expect(retried).toBe(1)
    })
  })

  describe('heatmap, meter and bars', () => {
    it('renders the heatmap grid with the peak callout', () => {
      const fixture = TestBed.createComponent(HeatmapComponent)
      fixture.componentRef.setInput('data', {
        hours: [20, 21],
        rows: [
          {
            weekday: 5,
            cells: [
              { hour: 20, count: 4, level: 3 },
              { hour: 21, count: 9, level: 6 }
            ]
          }
        ],
        peak: { weekday: 5, hour: 21, count: 9 }
      })
      fixture.componentRef.setInput('dayLabels', [
        'Sun',
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat'
      ])
      fixture.componentRef.setInput('peakText', 'Fri 9 PM · 9 orders')
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.querySelectorAll('.heat__cell')).toHaveLength(2)
      expect(el.querySelector('.heat__callout')?.textContent).toContain(
        'Fri 9 PM · 9 orders'
      )
      expect(el.textContent).toContain('Fri')
    })

    it('renders a meter and skips zero-share segments of a share bar', () => {
      const meter = TestBed.createComponent(MeterComponent)
      meter.componentRef.setInput('percent', 96.2)
      meter.componentRef.setInput('valueText', '96.2%')
      meter.detectChanges()
      expect(
        (meter.nativeElement as HTMLElement).querySelector('.meter__fill')
      ).not.toBeNull()

      const bar = TestBed.createComponent(ShareBarComponent)
      bar.componentRef.setInput('rows', [
        { key: 'a', labelKey: 'A', share: 60, color: 'red' },
        { key: 'b', labelKey: 'B', share: 0, color: 'blue' }
      ])
      bar.detectChanges()
      expect(
        (bar.nativeElement as HTMLElement).querySelectorAll('.bar__seg')
      ).toHaveLength(1)
    })

    it('renders one ranked bar per row', () => {
      const fixture = TestBed.createComponent(RankedBarsComponent)
      fixture.componentRef.setInput('rows', [
        {
          key: 'd',
          labelKey: 'RESTAURANTS_REVENUE.orderType.delivery',
          valueText: '642 · 50%',
          share: 50,
          color: 'red'
        }
      ])
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.querySelectorAll('.ranked__row')).toHaveLength(1)
      expect(el.textContent).toContain('Delivery')
      expect(el.textContent).toContain('642 · 50%')
    })

    it('draws a sparkline only from two points', () => {
      expect(sparkPath([5], 100, 36)).toBeNull()
      expect(sparkPath([0, 10], 100, 36)).toBe('M0,34 L100,2')
    })
  })
})
