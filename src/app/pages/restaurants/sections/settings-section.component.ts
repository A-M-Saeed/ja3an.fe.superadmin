import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { Settings } from '../restaurant-details.types'

/**
 * Restaurant settings: currency, the fixed 14% tax rate (read-only text) and
 * the tax on/off state, online payment, cash on delivery and under
 * construction (the single placement of these three, FR-060). `mode="edit"`
 * keeps these values visible and adds the projected `[sectionEdit]` form below.
 */
@Component({
  selector: 'app-settings-section',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <section class="section" aria-labelledby="settings-title">
        <h2 class="section__title" id="settings-title">
          {{ t('RESTAURANTS.sections.settings') }}
        </h2>
        @if (settings(); as s) {
          <dl class="kv">
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.settings.currency') }}</dt>
              <dd>
                @if (s.currency?.trim()) {
                  <bdi dir="ltr">{{ s.currency }}</bdi>
                } @else {
                  <span
                    class="no-currency"
                    role="img"
                    [attr.aria-label]="t('RESTAURANTS.settings.noCurrency')"
                    [attr.title]="t('RESTAURANTS.settings.noCurrency')"
                    >—</span
                  >
                }
              </dd>
            </div>
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.settings.taxRate') }}</dt>
              <dd>{{ t('RESTAURANTS.settings.taxRateValue') }}</dd>
            </div>
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.settings.enableTax') }}</dt>
              <dd>
                {{
                  s.enableTax
                    ? t('RESTAURANTS.settings.on')
                    : t('RESTAURANTS.settings.off')
                }}
              </dd>
            </div>
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.settings.onlinePayment') }}</dt>
              <dd>
                {{
                  s.enableOnlinePayment
                    ? t('RESTAURANTS.settings.on')
                    : t('RESTAURANTS.settings.off')
                }}
              </dd>
            </div>
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.settings.cashOnDelivery') }}</dt>
              <dd>
                {{
                  s.enableCashOnDelivery
                    ? t('RESTAURANTS.settings.on')
                    : t('RESTAURANTS.settings.off')
                }}
              </dd>
            </div>
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.settings.underConstruction') }}</dt>
              <dd>
                {{
                  s.restaurantUnderConstruction
                    ? t('RESTAURANTS.settings.on')
                    : t('RESTAURANTS.settings.off')
                }}
              </dd>
            </div>
          </dl>
        } @else {
          <p class="section__empty">{{ t('COMMON.notAvailable') }}</p>
        }
        @if (mode() === 'edit') {
          <ng-content select="[sectionEdit]" />
        }
      </section>
    </ng-container>
  `,
  styleUrls: ['./section-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SettingsSectionComponent {
  readonly settings = input<Settings | null>(null)
  readonly mode = input<'view' | 'edit'>('view')
}
