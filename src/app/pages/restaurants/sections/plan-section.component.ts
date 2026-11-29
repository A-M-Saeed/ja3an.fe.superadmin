import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import type { CurrentPlan } from '../restaurant-details.types'
import { localizedName, planState } from '../restaurants.mappers'

/**
 * Current plan: product name plus a Paid or Free text label. No plan is
 * shown as Free with no plan name. Read-only; `readOnlyReason` explains why.
 */
@Component({
  selector: 'app-plan-section',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <section class="section" aria-labelledby="plan-title">
        <h2 class="section__title" id="plan-title">
          {{ t('RESTAURANTS.sections.plan') }}
        </h2>
        @if (readOnlyReason(); as reason) {
          <p class="section__reason">{{ reason }}</p>
        }
        <dl class="kv">
          @if (plan()) {
            <div class="kv__item">
              <dt>{{ t('RESTAURANTS.planInfo.product') }}</dt>
              <dd>{{ productName() || t('COMMON.notAvailable') }}</dd>
            </div>
          }
          <div class="kv__item">
            <dt>{{ t('RESTAURANTS.plan.label') }}</dt>
            <dd>
              {{
                state() === 'paid'
                  ? t('RESTAURANTS.plan.paid')
                  : t('RESTAURANTS.plan.free')
              }}
            </dd>
          </div>
        </dl>
        @if (!plan()) {
          <p class="section__note">{{ t('RESTAURANTS.section.empty.plan') }}</p>
        }
      </section>
    </ng-container>
  `,
  styleUrls: ['./section-common.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlanSectionComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly plan = input<CurrentPlan | null | undefined>(null)
  readonly readOnlyReason = input<string | null>(null)

  protected readonly state = computed(() => planState(this.plan()))
  protected readonly productName = computed(() => {
    const p = this.plan()
    return localizedName(p?.productNameAr, p?.productNameEn, this.lang())
  })
}
