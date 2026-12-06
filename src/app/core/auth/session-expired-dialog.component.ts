import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { Router } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import { AuthService } from './auth.service'

/**
 * Explains that the session ended and sends the user to `/login`. It reads
 * `AuthService.sessionExpired`, which is raised only after the
 * `sessionEndHooks` resolved (the unsaved-work warning runs first).
 */
@Component({
  selector: 'app-session-expired-dialog',
  imports: [TranslocoDirective, DialogModule, ButtonModule],
  template: `
    <ng-container *transloco="let t">
      <p-dialog
        [visible]="auth.sessionExpired()"
        [modal]="true"
        [closable]="false"
        [closeOnEscape]="false"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '26rem', maxWidth: '92vw' }"
        [header]="t('AUTH.sessionExpired')">
        <p class="message">{{ t('AUTH.sessionExpiredMessage') }}</p>
        <ng-template #footer>
          <p-button
            [label]="t('AUTH.sessionExpiredAction')"
            (onClick)="signInAgain()" />
        </ng-template>
      </p-dialog>
    </ng-container>
  `,
  styles: `
    .message {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SessionExpiredDialogComponent {
  protected readonly auth = inject(AuthService)
  private readonly router = inject(Router)

  protected signInAgain(): void {
    this.auth.acknowledgeSessionExpired()
    void this.router.navigate(['/login'])
  }
}
