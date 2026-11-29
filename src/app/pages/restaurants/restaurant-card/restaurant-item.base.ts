import {
  Directive,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import { restaurantCountForm } from '../../restaurants-sales/restaurants-sales.mappers'
import type { RestaurantListItem } from '../restaurants-api.types'
import { localizedName, planState } from '../restaurants.mappers'

/** Shared state of the card and the row (same data, two layouts). */
@Directive()
export abstract class RestaurantItemBase {
  private readonly transloco = inject(TranslocoService)
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly restaurant = input.required<RestaurantListItem>()
  /** Emits the restaurant id when the logo image fails to load. */
  readonly logoError = output<string>()

  private readonly failedUrl = signal<string | null>(null)

  protected readonly name = computed(() => {
    const r = this.restaurant()
    return localizedName(r.nameAr, r.nameEn, this.lang())
  })
  protected readonly initial = computed(() => this.name().charAt(0))
  protected readonly planName = computed(() => {
    const r = this.restaurant()
    return localizedName(r.planNameAr, r.planNameEn, this.lang())
  })
  protected readonly plan = computed(() => planState(this.restaurant()))
  /** The logo URL, unless it already failed to load. */
  protected readonly logo = computed(() => {
    const url = this.restaurant().logoUrl || null
    return url && url !== this.failedUrl() ? url : null
  })
  protected readonly branchForm = computed(() =>
    restaurantCountForm(this.lang(), this.restaurant().branchCount)
  )

  protected onLogoError(): void {
    this.failedUrl.set(this.restaurant().logoUrl || null)
    this.logoError.emit(this.restaurant().id)
  }
}
