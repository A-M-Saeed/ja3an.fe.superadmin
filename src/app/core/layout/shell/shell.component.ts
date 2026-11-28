import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal
} from '@angular/core'
import { RouterOutlet } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { ProgressBarModule } from 'primeng/progressbar'
import { LoadingService } from '@core/http/loading.service'
import { HeaderComponent } from '../header/header.component'
import { SidebarComponent } from '../sidebar/sidebar.component'

@Component({
  selector: 'app-shell',
  imports: [
    HeaderComponent,
    ProgressBarModule,
    RouterOutlet,
    SidebarComponent,
    TranslocoDirective
  ],
  templateUrl: './shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShellComponent {
  protected readonly loading = inject(LoadingService).isLoading
  protected readonly mobileMenuOpen = signal(false)

  /** Moves focus in-page: a plain `#sa-main` href would reload through `<base>`. */
  protected skipToContent(event: Event): void {
    event.preventDefault()
    document.getElementById('sa-main')?.focus()
  }

  protected toggleMenu(): void {
    this.mobileMenuOpen.update((v) => !v)
  }
}
