import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import { BasicsSectionComponent } from './sections/basics-section.component'
import { BranchesSectionComponent } from './sections/branches-section.component'
import { DevicesSectionComponent } from './sections/devices-section.component'
import { FinancialsSectionComponent } from './sections/financials-section.component'
import { MenuCountsSectionComponent } from './sections/menu-counts-section.component'
import { PlanSectionComponent } from './sections/plan-section.component'
import { SettingsSectionComponent } from './sections/settings-section.component'
import { RestaurantDetailsStore } from './restaurant-details.store'
import { RestaurantFinancialsStore } from './restaurant-financials.store'
import { localizedName } from './restaurants.mappers'

/** In-page nav entries in page order: the section anchor id and its label. */
export const DETAIL_ANCHORS = [
  { id: 'basics', label: 'basics' },
  { id: 'branches', label: 'branches' },
  { id: 'settings', label: 'settings' },
  { id: 'plan', label: 'plan' },
  { id: 'menu-counts', label: 'menuCounts' },
  { id: 'devices', label: 'devices' },
  { id: 'financials', label: 'financials' }
] as const

/**
 * Restaurant details (spec 001 US5), read-only. The six detail sections come
 * from one call (one loading state, one error, one Retry); Shifts and
 * expenses load on their own. The route param `restaurantId` binds both
 * stores. P6 adds the edit route; this page never shows an editing control.
 */
@Component({
  selector: 'app-restaurant-details-page',
  imports: [
    BasicsSectionComponent,
    BranchesSectionComponent,
    ButtonModule,
    DevicesSectionComponent,
    FinancialsSectionComponent,
    MenuCountsSectionComponent,
    PlanSectionComponent,
    RouterLink,
    SettingsSectionComponent,
    SkeletonModule,
    TranslocoDirective
  ],
  templateUrl: './restaurant-details.page.html',
  styleUrl: './restaurant-details.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantDetailsPageComponent {
  protected readonly details = inject(RestaurantDetailsStore)
  private readonly financials = inject(RestaurantFinancialsStore)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  /** Route param bound by `withComponentInputBinding`. */
  readonly restaurantId = input.required<string>()

  protected readonly anchors = DETAIL_ANCHORS
  protected readonly name = computed(() => {
    const b = this.details.basics()
    return b ? localizedName(b.nameAr, b.nameEn, this.lang()) : ''
  })
  protected readonly currency = computed(
    () => this.details.settings()?.currency ?? null
  )

  protected scrollTo(event: Event, id: string): void {
    event.preventDefault()
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }

  constructor() {
    effect(() => {
      const id = this.restaurantId()
      this.details.load(id)
      this.financials.load(id)
    })
  }
}
