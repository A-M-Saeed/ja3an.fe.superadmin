import {
  ChangeDetectionStrategy,
  Component,
  Type,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { NgComponentOutlet } from '@angular/common'
import { TranslocoDirective } from '@jsverse/transloco'
import { environment } from '@environment/environment'
import { loadMockAdminSwitch } from '@core/mocks/mock-registry'
import { LanguageService } from '@core/transloco/language.service'
import { NotificationBellComponent } from '../notification-bell/notification-bell.component'
import { ProfileMenuComponent } from '../profile-menu/profile-menu.component'

@Component({
  selector: 'app-header',
  imports: [
    NgComponentOutlet,
    NotificationBellComponent,
    ProfileMenuComponent,
    TranslocoDirective
  ],
  templateUrl: './header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderComponent {
  protected readonly language = inject(LanguageService)

  /** The other language written in its own script (an endonym, not translated). */
  protected readonly otherLanguageName = computed(() =>
    this.language.lang() === 'ar' ? 'English' : 'العربية'
  )

  /** True while the mobile sidebar overlay is open (hamburger state). */
  readonly menuOpen = input(false)
  /** The hamburger was pressed. */
  readonly menuToggle = output<void>()

  /**
   * The mock admin switch component class. Filled only when the environment
   * uses mocks and the registry resolves one (it resolves `null` in the dev
   * and production builds).
   */
  protected readonly mockTools = signal<Type<unknown> | null>(null)

  constructor() {
    if (environment.useMocks) {
      loadMockAdminSwitch()
        .then((component) =>
          this.mockTools.set(
            typeof component === 'function'
              ? (component as Type<unknown>)
              : null
          )
        )
        .catch(() => this.mockTools.set(null))
    }
  }
}
