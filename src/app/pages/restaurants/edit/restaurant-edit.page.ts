import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { displayName } from '@core/restaurant-options/restaurant-name'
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
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import { localizedName } from '../restaurants.mappers'
import { EditBannerComponent } from './edit-banner/edit-banner.component'
import { EditStore } from './edit.store'

/**
 * The restaurant details in edit mode (`/restaurants/:restaurantId/edit/:grantId`).
 * The Phase 7 sections render with `mode="edit"`; the forms (Part C) fill the
 * edit slots, which are addressable by `data-edit-slot`:
 * `basics` (basics, logo, ordering settings), `settings`, `branch:<id>`
 * (info, working hours, location, delivery) and `device:<id>`. Branches,
 * devices and zones have no add or delete control. Shifts and expenses stay
 * read-only.
 */
@Component({
  selector: 'app-restaurant-edit-page',
  imports: [
    BasicsEditComponent,
    BasicsSectionComponent,
    BranchInfoEditComponent,
    BranchesSectionComponent,
    ButtonModule,
    DeliveryEditComponent,
    DeviceEditComponent,
    DevicesSectionComponent,
    EditBannerComponent,
    FinancialsSectionComponent,
    LocationEditComponent,
    LogoEditComponent,
    MenuCountsSectionComponent,
    OrderingSettingsEditComponent,
    PlanSectionComponent,
    RouterLink,
    SettingsEditComponent,
    SettingsSectionComponent,
    SkeletonModule,
    TranslocoDirective,
    WorkingHoursEditComponent
  ],
  templateUrl: './restaurant-edit.page.html',
  styleUrl: './restaurant-edit.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantEditPageComponent {
  protected readonly details = inject(RestaurantDetailsStore)
  protected readonly edit = inject(EditStore)
  private readonly financials = inject(RestaurantFinancialsStore)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  /** Route params bound by `withComponentInputBinding`. */
  readonly restaurantId = input.required<string>()
  readonly grantId = input.required<string>()

  protected readonly name = computed(() => {
    const b = this.details.basics()
    return b ? localizedName(b.nameAr, b.nameEn, this.lang()) : ''
  })
  protected readonly currency = computed(
    () => this.details.settings()?.currency ?? null
  )
  protected readonly bannerRestaurant = computed(() => {
    const r = this.edit.grant()?.restaurant
    return r ? displayName(r, this.lang()) : this.name()
  })
  private readonly tick = injectTranslationTick()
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

  protected done(): void {
    void this.edit.done()
  }

  constructor() {
    effect(() => {
      const id = this.restaurantId()
      const grantId = this.grantId()
      untracked(() => {
        this.details.load(id)
        this.financials.load(id)
        this.edit.init(grantId, id)
      })
    })
  }
}
