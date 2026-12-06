import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { RouterLink, RouterOutlet } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { SkeletonModule } from 'primeng/skeleton'
import { RestaurantDetailsStore } from './restaurant-details.store'
import { RestaurantFinancialsStore } from './restaurant-financials.store'
import { localizedName } from './restaurants.mappers'
import { RestaurantSectionNavComponent } from './section-nav/restaurant-section-nav.component'

/**
 * Restaurant details shell (spec 001 US5), read-only: the header with the
 * name, the section navigation and the router outlet. Every section is its own
 * child route (see `restaurants.routes.ts`). The details load ONCE per
 * restaurant id here (the store is provided by this shell component, so it lives as long as the shell), so switching
 * sections does not fetch again; a different id reloads. The route param
 * `restaurantId` is bound by `withComponentInputBinding`.
 */
@Component({
  selector: 'app-restaurant-details-page',
  imports: [
    RestaurantSectionNavComponent,
    RouterLink,
    RouterOutlet,
    SkeletonModule,
    TranslocoDirective
  ],
  templateUrl: './restaurant-details.page.html',
  styleUrl: './restaurant-details.page.scss',
  providers: [RestaurantDetailsStore, RestaurantFinancialsStore],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantDetailsPageComponent {
  protected readonly details = inject(RestaurantDetailsStore)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly restaurantId = input.required<string>()

  protected readonly base = computed(() => [
    '/restaurants',
    this.restaurantId()
  ])
  protected readonly name = computed(() => {
    const b = this.details.basics()
    return b ? localizedName(b.nameAr, b.nameEn, this.lang()) : ''
  })

  constructor() {
    effect(() => this.details.load(this.restaurantId()))
  }
}
