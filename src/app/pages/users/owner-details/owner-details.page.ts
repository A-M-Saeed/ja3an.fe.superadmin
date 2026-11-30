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
import { TableModule } from 'primeng/table'
import { UserAdminPermissions } from '@core/auth/user-admin-permissions'
import { displayName } from '@core/restaurant-options/restaurant-name'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { PasswordResetService } from '../password-reset.service'
import { OwnerRestaurant } from '../user-accounts-api.types'
import { UserRow } from '../users-api.types'
import { UserRolesComponent } from '../user-roles/user-roles.component'
import { OwnerDetailsStore } from './owner-details.store'

/**
 * Owner details: everything about one restaurant owner (name, email, roles,
 * every restaurant he owns with its plan, sign-up date, status), the staff
 * working under him (paged) and a Reset password action. No phone or other
 * contact data is ever shown.
 */
@Component({
  selector: 'app-owner-details-page',
  imports: [
    AppDatePipe,
    ButtonModule,
    ListStateComponent,
    PaginatorComponent,
    RouterLink,
    SkeletonModule,
    TableModule,
    TranslocoDirective,
    UserRolesComponent
  ],
  templateUrl: './owner-details.page.html',
  styleUrl: './owner-details.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OwnerDetailsPageComponent {
  protected readonly store = inject(OwnerDetailsStore)
  private readonly permissions = inject(UserAdminPermissions)
  protected readonly reset = inject(PasswordResetService)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  /** Route param `ownerId`, bound by `withComponentInputBinding`. */
  readonly ownerId = input.required<string>()

  protected readonly ownerName = computed(() => {
    const o = this.store.owner().data
    return o ? o.name || o.email || '' : ''
  })

  /** Reset is shown only when the signed-in admin may reset this owner. */
  protected readonly canReset = computed(() => {
    const o = this.store.owner().data
    return !!o && this.permissions.canResetPassword(o.id, 'owner')
  })

  protected readonly staffList = computed(() => [...this.store.staffRows()])

  constructor() {
    effect(() => this.store.load(this.ownerId()))
  }

  protected restaurantName(r: OwnerRestaurant): string {
    return displayName(r, this.lang())
  }

  protected staffRestaurant(row: UserRow): string | null {
    if (!row.restaurantNameAr && !row.restaurantNameEn) return null
    return (
      displayName(
        { nameAr: row.restaurantNameAr, nameEn: row.restaurantNameEn },
        this.lang()
      ) || null
    )
  }

  /** Per staff row: shown only when the matrix allows it (never his own). */
  protected canResetStaff(row: UserRow): boolean {
    return this.permissions.canResetPassword(row.id, 'staff')
  }

  protected resetStaff(row: UserRow): Promise<unknown> {
    return this.reset.reset(row.id, row.name || row.email || '')
  }

  protected async resetPassword(): Promise<void> {
    const o = this.store.owner().data
    if (!o) return
    await this.reset.reset(o.id, o.name || o.email || '')
  }
}
