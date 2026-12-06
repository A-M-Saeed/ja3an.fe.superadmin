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
import { RouterLink, RouterOutlet } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { SkeletonModule } from 'primeng/skeleton'
import { displayName } from '@core/restaurant-options/restaurant-name'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import { localizedName } from '../restaurants.mappers'
import { RestaurantSectionNavComponent } from '../section-nav/restaurant-section-nav.component'
import { EditBannerComponent } from './edit-banner/edit-banner.component'
import { EditStore } from './edit.store'

/**
 * Edit-mode shell (`/restaurants/:restaurantId/edit/:grantId`): the banner,
 * the header, the section navigation and the router outlet. Each section is
 * its own child route (`restaurant-edit-section.page.ts`); this shell, the
 * `EditStore`, `RestaurantDetailsStore` and `RestaurantFinancialsStore` are
 * provided by this component (not the route, whose injector Angular never
 * destroys), so edit state and loaded data survive moving between sections but
 * not leaving and re-entering edit mode.
 */
@Component({
  selector: 'app-restaurant-edit-page',
  imports: [
    EditBannerComponent,
    RestaurantSectionNavComponent,
    RouterLink,
    RouterOutlet,
    SkeletonModule,
    TranslocoDirective
  ],
  templateUrl: './restaurant-edit.page.html',
  styleUrl: './restaurant-edit.page.scss',
  providers: [RestaurantDetailsStore, RestaurantFinancialsStore, EditStore],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantEditPageComponent {
  protected readonly details = inject(RestaurantDetailsStore)
  protected readonly edit = inject(EditStore)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  /** Route params bound by `withComponentInputBinding`. */
  readonly restaurantId = input.required<string>()
  readonly grantId = input.required<string>()

  protected readonly base = computed(() => [
    '/restaurants',
    this.restaurantId(),
    'edit',
    this.grantId()
  ])
  protected readonly name = computed(() => {
    const b = this.details.basics()
    return b ? localizedName(b.nameAr, b.nameEn, this.lang()) : ''
  })
  protected readonly bannerRestaurant = computed(() => {
    const r = this.edit.grant()?.restaurant
    return r ? displayName(r, this.lang()) : this.name()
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
        this.edit.init(grantId, id)
      })
    })
  }
}
