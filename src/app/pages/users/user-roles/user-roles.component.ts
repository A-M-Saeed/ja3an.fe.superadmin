import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { USER_ROLE_CODES } from '../users-api.types'

const KNOWN_ROLES: readonly string[] = USER_ROLE_CODES

/** Role chips: the translated name, or the raw code of an unknown role. */
@Component({
  selector: 'app-user-roles',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      @if (roles().length > 0) {
        <ul class="ur">
          @for (role of roles(); track role) {
            <li class="ur__chip">{{ label(role) }}</li>
          }
        </ul>
      } @else {
        <span class="ur__muted">{{ t('COMMON.notAvailable') }}</span>
      }
    </ng-container>
  `,
  styles: `
    .ur {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .ur__chip {
      padding: 0.125rem 0.5rem;
      font-size: var(--fs-xs);
      background: var(--gray-100, #f3f4f6);
      border: 1px solid var(--line);
      border-radius: 999px;
    }
    .ur__muted {
      color: var(--gray-600);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UserRolesComponent {
  private readonly transloco = inject(TranslocoService)
  /** Changes when the language or its loaded text changes. */
  private readonly tick = injectTranslationTick()

  /** A real server may send `null`: treated as no roles. */
  readonly roles = input<readonly string[], unknown>([], {
    transform: (v: unknown) => (Array.isArray(v) ? (v as string[]) : [])
  })

  protected label(code: string): string {
    this.tick()
    return KNOWN_ROLES.includes(code)
      ? (translateIfLoaded(this.transloco, `USERS.roles.${code}`) ?? code)
      : code
  }
}
