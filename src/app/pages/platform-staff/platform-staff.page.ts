import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { Select, SelectModule } from 'primeng/select'
import { TableModule } from 'primeng/table'
import { PLATFORM_ROLES, type PlatformRole } from '@core/auth/roles'
import { UserAdminPermissions } from '@core/auth/user-admin-permissions'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { PasswordResetService } from '../users/password-reset.service'
import { UserRow } from '../users/users-api.types'
import { UserRolesComponent } from '../users/user-roles/user-roles.component'
import { PlatformStaffStore } from './platform-staff.store'

interface RoleChoice {
  value: PlatformRole
  label: string
}

/**
 * Platform staff: SystemOwner, SystemAdmin and SystemSupport with their role
 * and status. The role select shows only to an admin holding
 * `ManagePlatformUsers` and never on his own row; Reset password shows only
 * where the matrix allows it (never on his own row). No add, block or
 * unblock, no phone or other contact data.
 */
@Component({
  selector: 'app-platform-staff-page',
  imports: [
    AppDatePipe,
    ButtonModule,
    FormsModule,
    ListStateComponent,
    PaginatorComponent,
    SelectModule,
    TableModule,
    TranslocoDirective,
    UserRolesComponent
  ],
  templateUrl: './platform-staff.page.html',
  styleUrl: './platform-staff.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlatformStaffPageComponent {
  protected readonly store = inject(PlatformStaffStore)
  protected readonly reset = inject(PasswordResetService)
  protected readonly permissions = inject(UserAdminPermissions)
  private readonly transloco = inject(TranslocoService)
  /** Changes when the language or its loaded text changes. */
  private readonly tick = injectTranslationTick()

  protected readonly list = computed(() => [...this.store.rows()])
  protected readonly hasData = computed(() => this.store.table().data !== null)
  protected readonly isEmpty = computed(() => this.store.rows().length === 0)

  protected readonly roleChoices = computed<RoleChoice[]>(() => {
    this.tick()
    return PLATFORM_ROLES.map((value) => ({
      value,
      label: translateIfLoaded(this.transloco, `USERS.roles.${value}`) ?? value
    }))
  })

  /** The role select: permission held and not the admin's own row. */
  protected canChangeRole(row: UserRow): boolean {
    return this.permissions.canChangeRoles() && !this.permissions.isSelf(row.id)
  }

  protected canReset(row: UserRow): boolean {
    return this.permissions.canResetPassword(row.id, 'platform')
  }

  protected currentRole(row: UserRow): PlatformRole | null {
    return PLATFORM_ROLES.find((r) => (row.roles ?? []).includes(r)) ?? null
  }

  protected displayName(row: UserRow): string {
    return row.name || row.email || ''
  }

  protected async onRoleChange(
    row: UserRow,
    role: PlatformRole | null,
    select: Select
  ): Promise<void> {
    const current = this.currentRole(row)
    if (!role || role === current) return
    const label =
      this.roleChoices().find((c) => c.value === role)?.label ?? role
    const outcome = await this.store.changeRole(
      row.id,
      this.displayName(row),
      role,
      label
    )
    // The select moved on its own: put the real role back unless it applied.
    if (outcome !== 'done') select.writeValue(current)
  }

  protected resetPassword(row: UserRow): Promise<unknown> {
    return this.reset.reset(row.id, this.displayName(row))
  }
}
