import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import type { SectionStatus } from '../edit/edit.store'

/**
 * Save and Discard buttons of an edit form with its state text
 * (`RESTAURANTS.edit.state.*`) and the section-level failure message.
 */
@Component({
  selector: 'app-form-save-bar',
  imports: [ButtonModule, TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <div class="bar">
        <p-button
          type="button"
          [label]="t('RESTAURANTS.edit.actions.save')"
          [disabled]="!canSave() || status() === 'saving'"
          [loading]="status() === 'saving'"
          (onClick)="save.emit()" />
        <p-button
          type="button"
          severity="secondary"
          [outlined]="true"
          [label]="t('RESTAURANTS.edit.actions.reset')"
          [disabled]="!canReset() || status() === 'saving'"
          (onClick)="discard.emit()" />
        <span class="bar__state" role="status" aria-live="polite">{{
          t('RESTAURANTS.edit.state.' + status())
        }}</span>
      </div>
      @if (message()) {
        <p class="bar__message" role="alert">{{ message() }}</p>
      }
    </ng-container>
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 0.75rem;
      align-items: center;
    }
    .bar__state {
      font-size: var(--fs-sm);
      color: var(--gray-600);
    }
    .bar__message {
      margin: 0.5rem 0 0;
      font-size: var(--fs-sm);
      color: var(--error-text, #b42318);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FormSaveBarComponent {
  readonly status = input<SectionStatus>('pristine')
  readonly message = input<string | null>(null)
  readonly canSave = input(false)
  readonly canReset = input(false)
  readonly save = output<void>()
  readonly discard = output<void>()
}
