import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import { RestaurantDetailsStore } from './restaurant-details.store'

/**
 * Loading, error and Retry of the details data shared by every detail section
 * page (read and edit): a skeleton while it loads, one error with Retry when
 * the first load fails, a compact banner when a refresh fails. Renders nothing
 * once the data is there and fine. Section pages show their content with
 * `@if (details.data())`.
 */
@Component({
  selector: 'app-restaurant-details-state',
  imports: [ButtonModule, SkeletonModule, TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      @if (details.failed()) {
        <div
          class="rds__error"
          [class.rds__error--banner]="details.data()"
          role="alert">
          <span>{{ t('RESTAURANTS.section.error.details') }}</span>
          <p-button
            [label]="t('RESTAURANTS.section.retry')"
            icon="pi pi-refresh"
            severity="secondary"
            [outlined]="true"
            size="small"
            (onClick)="details.refresh()" />
        </div>
      } @else if (!details.data()) {
        <div class="rds__loading" role="status">
          <p-skeleton height="8rem" />
          <p-skeleton height="8rem" />
          <span class="sa-visually-hidden">{{ t('COMMON.loading') }}</span>
        </div>
      }
    </ng-container>
  `,
  styles: `
    :host {
      display: block;
    }
    .rds__loading {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .rds__error {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantDetailsStateComponent {
  protected readonly details = inject(RestaurantDetailsStore)
}
