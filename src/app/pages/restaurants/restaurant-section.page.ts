import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input
} from '@angular/core'
import { BasicsSectionComponent } from './sections/basics-section.component'
import { BranchesSectionComponent } from './sections/branches-section.component'
import { DevicesSectionComponent } from './sections/devices-section.component'
import { FinancialsSectionComponent } from './sections/financials-section.component'
import { MenuCountsSectionComponent } from './sections/menu-counts-section.component'
import { PlanSectionComponent } from './sections/plan-section.component'
import { SettingsSectionComponent } from './sections/settings-section.component'
import { RestaurantDetailsStateComponent } from './restaurant-details-state.component'
import { RestaurantDetailsStore } from './restaurant-details.store'
import { RestaurantFinancialsStore } from './restaurant-financials.store'
import type { RestaurantSectionKey } from './restaurant-sections'

/**
 * One section of the read-only restaurant details, as its own page. The route
 * `data.section` picks the section; the data comes from the shared
 * `RestaurantDetailsStore` (one load for all sections, with its loading, error
 * and Retry). Shifts and expenses use their own store and load only here.
 */
@Component({
  selector: 'app-restaurant-section-page',
  imports: [
    BasicsSectionComponent,
    BranchesSectionComponent,
    DevicesSectionComponent,
    FinancialsSectionComponent,
    MenuCountsSectionComponent,
    PlanSectionComponent,
    RestaurantDetailsStateComponent,
    SettingsSectionComponent
  ],
  template: `
    @if (section() === 'shifts') {
      <app-financials-section />
    } @else {
      <app-restaurant-details-state />
      @if (details.data()) {
        @switch (section()) {
          @case ('basics') {
            <app-basics-section
              [basics]="details.basics()"
              mode="view"
              (logoError)="details.refreshOnLogoError()" />
          }
          @case ('branches') {
            <app-branches-section
              [branches]="details.branches()"
              [currency]="currency()"
              mode="view" />
          }
          @case ('settings') {
            <app-settings-section [settings]="details.settings()" mode="view" />
          }
          @case ('plan') {
            <app-plan-section [plan]="details.currentPlan()" />
          }
          @case ('menu') {
            <app-menu-counts-section [counts]="details.menuCounts()" />
          }
          @case ('devices') {
            <app-devices-section [devices]="details.devices()" mode="view" />
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantSectionPageComponent {
  protected readonly details = inject(RestaurantDetailsStore)
  private readonly financials = inject(RestaurantFinancialsStore)

  /** Route data of the child route. */
  readonly section = input.required<RestaurantSectionKey>()

  protected readonly currency = computed(
    () => this.details.settings()?.currency ?? null
  )

  constructor() {
    // Shifts and expenses load only when their page is open.
    effect(() => {
      const id = this.details.restaurantId()
      if (this.section() === 'shifts' && id) this.financials.load(id)
    })
  }
}
