import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { BasicsEditComponent } from '../sections/basics-edit.component'
import { BasicsSectionComponent } from '../sections/basics-section.component'
import { BranchInfoEditComponent } from '../sections/branch-info-edit.component'
import { BranchesSectionComponent } from '../sections/branches-section.component'
import { DeliveryEditComponent } from '../sections/delivery-edit.component'
import { DeviceEditComponent } from '../sections/device-edit.component'
import { DevicesSectionComponent } from '../sections/devices-section.component'
import { FinancialsSectionComponent } from '../sections/financials-section.component'
import { LocationEditComponent } from '../sections/location-edit.component'
import { LogoEditComponent } from '../sections/logo-edit.component'
import { MenuCountsSectionComponent } from '../sections/menu-counts-section.component'
import { OrderingSettingsEditComponent } from '../sections/ordering-settings-edit.component'
import { PlanSectionComponent } from '../sections/plan-section.component'
import { SettingsEditComponent } from '../sections/settings-edit.component'
import { SettingsSectionComponent } from '../sections/settings-section.component'
import { WorkingHoursEditComponent } from '../sections/working-hours-edit.component'
import { RestaurantDetailsStateComponent } from '../restaurant-details-state.component'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import { EditStore } from './edit.store'
import type { RestaurantSectionKey } from '../restaurant-sections'

/**
 * One section of the restaurant details in edit mode, as its own page. The
 * route `data.section` picks it. Basics (basics, logo, ordering settings),
 * Branches (info, hours, location, delivery and zones), Settings and Devices
 * have forms; Current plan, Menu counts and Shifts and expenses are read-only
 * with a reason. The edit slots are addressable by `data-edit-slot`: `basics`,
 * `settings`, `branch:<id>` and `device:<id>`. Branches and devices have no
 * add or delete control.
 */
@Component({
  selector: 'app-restaurant-edit-section-page',
  imports: [
    BasicsEditComponent,
    BasicsSectionComponent,
    BranchInfoEditComponent,
    BranchesSectionComponent,
    DeliveryEditComponent,
    DeviceEditComponent,
    DevicesSectionComponent,
    FinancialsSectionComponent,
    LocationEditComponent,
    LogoEditComponent,
    MenuCountsSectionComponent,
    OrderingSettingsEditComponent,
    PlanSectionComponent,
    RestaurantDetailsStateComponent,
    SettingsEditComponent,
    SettingsSectionComponent,
    WorkingHoursEditComponent
  ],
  templateUrl: './restaurant-edit-section.page.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantEditSectionPageComponent {
  protected readonly details = inject(RestaurantDetailsStore)
  /** Read by `editSectionLeaveGuard` (guards cannot see component providers). */
  readonly edit = inject(EditStore)
  private readonly financials = inject(RestaurantFinancialsStore)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  private readonly tick = injectTranslationTick()

  /** Route data of the child route. */
  readonly section = input.required<RestaurantSectionKey>()

  protected readonly currency = computed(
    () => this.details.settings()?.currency ?? null
  )
  protected readonly readOnlyReasons = computed(() => {
    this.lang()
    this.tick()
    // Empty until the language file is loaded: never the raw key.
    const t = (key: string): string =>
      translateIfLoaded(this.transloco, `RESTAURANTS.edit.readOnly.${key}`) ??
      ''
    return {
      plan: t('plan'),
      menuCounts: t('menuCounts'),
      financials: t('financials')
    }
  })

  constructor() {
    // Shifts and expenses load only when their page is open.
    effect(() => {
      const id = this.details.restaurantId()
      if (this.section() === 'shifts' && id) this.financials.load(id)
    })
  }
}
