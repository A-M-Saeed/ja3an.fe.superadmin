import { ChangeDetectionStrategy, Component } from '@angular/core'
import { TranslocoDirective } from '@ngneat/transloco'

@Component({
  selector: 'app-not-found',
  imports: [TranslocoDirective],
  template: `
    <main class="not-found" *transloco="let t">
      <h1>{{ t('COMMON.notFound') }}</h1>
    </main>
  `,
  styles: `
    .not-found {
      display: grid;
      place-items: center;
      min-block-size: 100vh;
      color: var(--text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotFoundComponent {}
