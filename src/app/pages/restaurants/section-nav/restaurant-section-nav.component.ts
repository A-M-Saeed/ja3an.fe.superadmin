import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive
} from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { filter } from 'rxjs'
import { RESTAURANT_SECTIONS } from '../restaurant-sections'

/**
 * The section navigation of the restaurant details: one link per section page,
 * the current one highlighted and marked `aria-current="page"`. In edit mode
 * each link also says whether the section is editable or read-only.
 *
 * After an in-app move to another section it moves focus to the section's
 * `h2` (made focusable with `tabindex="-1"`) and scrolls to the top; when no
 * `h2` is rendered yet it announces the section in a polite live region
 * instead. Nothing moves on the initial page load.
 */
@Component({
  selector: 'app-restaurant-section-nav',
  imports: [RouterLink, RouterLinkActive, TranslocoDirective],
  template: `
    <nav
      class="rsn"
      *transloco="let t"
      [attr.aria-label]="t('RESTAURANTS.sections.navLabel')">
      <ul class="rsn__list">
        @for (s of links(); track s.key) {
          <li>
            <a
              class="rsn__link"
              [routerLink]="s.commands"
              routerLinkActive="rsn__link--active"
              ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{ exact: true }"
              >{{ t('RESTAURANTS.sections.' + s.label) }}</a
            >
            @if (mode() === 'edit') {
              <span
                class="rsn__tag"
                [class.rsn__tag--editable]="s.editable"
                [attr.data-editable]="s.editable">
                {{
                  s.editable
                    ? t('RESTAURANTS.edit.nav.editable')
                    : t('RESTAURANTS.edit.nav.readOnly')
                }}
              </span>
            }
          </li>
        }
      </ul>
      <p class="sa-visually-hidden" role="status" aria-live="polite">
        {{ announcement() }}
      </p>
    </nav>
  `,
  styleUrl: './restaurant-section-nav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantSectionNavComponent {
  /** Router commands of the details (or edit) route, without the section. */
  readonly base = input.required<readonly string[]>()
  readonly mode = input<'view' | 'edit'>('view')

  private readonly router = inject(Router)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  private readonly transloco = inject(TranslocoService)
  private lastPath = pathOf(this.router.url)

  protected readonly announcement = signal('')

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe((e) => this.onNavigated(pathOf(e.urlAfterRedirects)))
  }

  private onNavigated(path: string): void {
    if (path === this.lastPath) return
    this.lastPath = path
    const base = this.base().join('/').replace(/^\/\//, '/')
    if (path !== base && !path.startsWith(base + '/')) return
    const rest = path.slice(base.length).replace(/^\//, '')
    const section = RESTAURANT_SECTIONS.find((s) => s.path === rest)
    if (!section) return
    const label = this.transloco.translate(
      `RESTAURANTS.sections.${section.label}`
    )
    this.announcement.set('')
    afterNextRender(
      () => {
        const heading =
          this.host.nativeElement.parentElement?.querySelector('h2') ?? null
        if (heading) {
          heading.setAttribute('tabindex', '-1')
          heading.focus({ preventScroll: true })
        } else {
          this.announcement.set(label)
        }
        window.scrollTo(0, 0)
      },
      { injector: this.injector }
    )
  }

  protected readonly links = computed(() =>
    RESTAURANT_SECTIONS.map((s) => ({
      ...s,
      commands: s.path ? [...this.base(), s.path] : [...this.base()]
    }))
  )
}

/** The URL path without query string or fragment. */
function pathOf(url: string): string {
  return url.split(/[?#]/)[0]
}
