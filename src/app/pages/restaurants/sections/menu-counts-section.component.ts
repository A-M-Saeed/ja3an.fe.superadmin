import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { MenuCounts } from '../restaurant-details.types'

/** Number of menu items and categories (read-only). */
@Component({
  selector: 'app-menu-counts-section',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <section class="section" aria-labelledby="menu-counts-title">
        <h2 class="section__title" id="menu-counts-title">
          {{ t('RESTAURANTS.sections.menuCounts') }}
        </h2>
        @if (readOnlyReason(); as reason) {
          <p class="section__reason">{{ reason }}</p>
        }
        @if (counts(); as c) {
          <dl class="kv">
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.menuCounts.items') }}</dt>
              <dd>{{ c.items }}</dd>
            </div>
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.menuCounts.categories') }}</dt>
              <dd>{{ c.categories }}</dd>
            </div>
          </dl>
        } @else {
          <p class="section__empty">
            {{ t('RESTAURANTS.section.empty.menuCounts') }}
          </p>
        }
      </section>
    </ng-container>
  `,
  styleUrls: ['./section-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuCountsSectionComponent {
  readonly counts = input<MenuCounts | null>(null)
  readonly readOnlyReason = input<string | null>(null)
}
