import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SelectModule } from 'primeng/select'
import { AuthService } from '../../../auth/auth.service'
import {
  MOCK_ADMINS,
  buildMockSession
} from '../../../auth/mock/auth-mock.data'
import { mockDevActions } from '../mock-dev-actions'
import { MockAdminService } from '../mock-admin.service'

/** The simulate-takeover action (registered later by the grants mock). */
const TAKEOVER_ACTION_ID = 'simulate-takeover'

/**
 * Mock-only control: switches the signed-in mock admin and runs registered
 * mock dev actions. Hosted by the header through the mock registry; never
 * imported statically.
 */
@Component({
  selector: 'app-mock-admin-switch',
  imports: [FormsModule, TranslocoDirective, SelectModule, ButtonModule],
  template: `
    <div class="mock-switch" data-mock-marker="MOCK_ADMIN_SWITCH">
      <ng-container *transloco="let t">
        <p-select
          size="small"
          optionLabel="name"
          optionValue="id"
          [options]="admins"
          [ngModel]="mockAdmin.currentAdminId()"
          [placeholder]="t('AUTH.mock.switchLabel')"
          [ariaLabel]="t('AUTH.mock.switchLabel')"
          (ngModelChange)="switchTo($event)" />
        @for (action of actions(); track action.id) {
          <p-button
            size="small"
            severity="secondary"
            [label]="t(action.labelKey)"
            [disabled]="!action.enabled()"
            [title]="action.enabled() ? '' : t(action.hintKey ?? hintKey)"
            (onClick)="action.run()" />
        }
        @if (!hasTakeover()) {
          <p-button
            size="small"
            severity="secondary"
            [disabled]="true"
            [label]="t('AUTH.mock.simulateTakeover')"
            [title]="t('AUTH.mock.simulateTakeoverHint')" />
        }
      </ng-container>
    </div>
  `,
  styles: `
    .mock-switch {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    p-select,
    p-button {
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    /* Narrow screens: a compact row; long labels truncate (the hint stays in
       the title attribute). */
    @media (max-width: 768px) {
      p-select {
        flex: 1 1 8rem;
      }

      :host ::ng-deep .p-select-label,
      :host ::ng-deep .p-button-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      :host ::ng-deep .p-button {
        max-inline-size: 100%;
        padding-inline: 0.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MockAdminSwitchComponent {
  protected readonly mockAdmin = inject(MockAdminService)
  private readonly auth = inject(AuthService)

  protected readonly admins = [...MOCK_ADMINS]
  protected readonly actions = mockDevActions
  protected readonly hintKey = 'AUTH.mock.simulateTakeoverHint'

  protected hasTakeover(): boolean {
    return this.actions().some((a) => a.id === TAKEOVER_ACTION_ID)
  }

  protected switchTo(adminId: string | null): void {
    if (!adminId || adminId === this.mockAdmin.currentAdminId()) return
    this.auth.setSession(buildMockSession(adminId))
  }
}
