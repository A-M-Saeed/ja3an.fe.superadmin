import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { RouterOutlet } from '@angular/router'
import { ToastModule } from 'primeng/toast'
import { SessionExpiredDialogComponent } from '@core/auth/session-expired-dialog.component'
import { LanguageService } from '@core/transloco/language.service'

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastModule, SessionExpiredDialogComponent],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent {
  // Instantiated here so `<html lang dir>` is set before the first paint.
  protected readonly language = inject(LanguageService)
}
