import { ChangeDetectionStrategy, Component } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TranslocoDirective],
  template: `
    <main class="not-found" *transloco="let t">
      <h1 class="not-found__title">{{ t('COMMON.notFound') }}</h1>
      <p class="not-found__text">{{ t('COMMON.notFoundText') }}</p>
      <a class="not-found__link" routerLink="/revenue">{{
        t('COMMON.backToHome')
      }}</a>
    </main>
  `,
  styles: `
    .not-found {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: center;
      justify-content: center;
      min-block-size: 100vh;
      padding: 1.5rem;
      text-align: center;
      color: var(--text-muted);
    }

    .not-found__title {
      margin: 0;
      font-size: var(--fs-h5);
      font-weight: var(--fw-semibold);
      color: var(--primary);
    }

    .not-found__text {
      margin: 0;
      max-inline-size: 28rem;
    }

    .not-found__link {
      padding: 0.625rem 1.25rem;
      font-weight: var(--fw-medium);
      color: var(--on-primary);
      text-decoration: none;
      background: var(--primary);
      border-radius: var(--radius-md);

      &:hover {
        background: var(--primary-hover);
      }

      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: 2px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotFoundComponent {}
