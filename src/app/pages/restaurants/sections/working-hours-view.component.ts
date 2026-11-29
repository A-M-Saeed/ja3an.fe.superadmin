import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { WorkDay } from '../restaurant-details.types'
import { toWorkingHoursRows } from '../restaurants.mappers'

/** Seven rows Saturday to Friday, times in Latin digits (read-only). */
@Component({
  selector: 'app-working-hours-view',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <h4 class="hours__title">{{ t('RESTAURANTS.hours.title') }}</h4>
      <ul class="hours">
        @for (row of rows(); track row.day) {
          <li class="hours__row">
            <span class="hours__day">{{
              t('RESTAURANTS.hours.days.' + row.day)
            }}</span>
            @switch (row.kind) {
              @case ('twentyFourHours') {
                <span class="hours__value">{{
                  t('RESTAURANTS.hours.allDay')
                }}</span>
              }
              @case ('closed') {
                <span class="hours__value hours__value--closed">{{
                  t('RESTAURANTS.hours.closed')
                }}</span>
              }
              @default {
                <span class="hours__value">
                  <bdi dir="ltr">{{ row.from }} - {{ row.to }}</bdi>
                  @if (row.kind === 'overnight') {
                    <span class="hours__overnight">{{
                      t('RESTAURANTS.hours.overnight')
                    }}</span>
                  }
                </span>
              }
            }
          </li>
        }
      </ul>
    </ng-container>
  `,
  styles: `
    :host {
      display: block;
    }
    .hours {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .hours__title {
      margin: 0 0 0.5rem;
      font-size: var(--fs-sm);
      font-weight: var(--fw-bold);
    }
    .hours__row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      justify-content: space-between;
      padding-block: 0.125rem;
      border-block-end: 1px solid var(--line);
    }
    .hours__value--closed,
    .hours__overnight {
      color: var(--gray-600);
    }
    .hours__overnight {
      margin-inline-start: 0.5rem;
      font-size: var(--fs-xs);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkingHoursViewComponent {
  readonly schedule = input<readonly WorkDay[] | null>(null)

  protected readonly rows = computed(() => toWorkingHoursRows(this.schedule()))
}
