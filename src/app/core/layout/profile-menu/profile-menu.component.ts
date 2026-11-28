import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { switchMap } from 'rxjs'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { MenuItem } from 'primeng/api'
import { AvatarModule } from 'primeng/avatar'
import { Menu, MenuModule } from 'primeng/menu'
import { AuthService } from '@core/auth/auth.service'

/** Up to two initials: the first letter of the first two words. */
export function initialsOf(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter((w) => w !== '')
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
  return letters.join('').toUpperCase()
}

@Component({
  selector: 'app-profile-menu',
  imports: [AvatarModule, MenuModule, TranslocoDirective],
  templateUrl: './profile-menu.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProfileMenuComponent {
  private readonly auth = inject(AuthService)
  private readonly transloco = inject(TranslocoService)

  private readonly menu = viewChild.required<Menu>('menu')

  protected readonly isOpen = signal(false)
  protected readonly user = this.auth.user
  protected readonly name = this.auth.displayName
  protected readonly initials = computed(() => initialsOf(this.name()) || '?')

  // Re-reads on a language change (and once the language file has loaded).
  private readonly logoutLabel = toSignal(
    this.transloco.langChanges$.pipe(
      switchMap(() => this.transloco.selectTranslate('SHELL.logout'))
    ),
    { initialValue: '' }
  )

  protected readonly items = computed<MenuItem[]>(() => [
    {
      label: this.logoutLabel(),
      icon: 'pi pi-sign-out',
      command: () => this.auth.logout()
    }
  ])

  protected toggle(event: Event): void {
    this.menu().toggle(event)
  }
}
