import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  model,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive
} from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { TooltipModule } from 'primeng/tooltip'
import { filter } from 'rxjs'
import { LanguageService } from '@core/transloco/language.service'
import { NAV_ITEMS } from '../nav-items'

/** Overlays that sit above the sidebar: Escape belongs to them first. */
const TOP_LAYER = '.p-popover, .p-menu-overlay, .p-dialog, .p-overlay'

/** At or below this width the sidebar is an overlay (see `_layout.scss`). */
export const MOBILE_QUERY = '(max-width: 768px)'

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, TooltipModule, TranslocoDirective],
  templateUrl: './sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'sa-sidebar-host',
    '[class.is-mobile]': 'isMobile()',
    '[class.is-open]': 'isMobile() && mobileOpen()'
  }
})
export class SidebarComponent {
  private readonly router = inject(Router)
  private readonly language = inject(LanguageService)
  private readonly doc = inject(DOCUMENT)
  private readonly injector = inject(Injector)
  private readonly closeButton =
    viewChild<ElementRef<HTMLButtonElement>>('closeButton')
  private opener: HTMLElement | null = null
  private wasOpen = false

  protected readonly items = NAV_ITEMS

  /** Overlay state on mobile; the header hamburger toggles it. */
  readonly mobileOpen = model(false)

  protected readonly collapsed = signal(false)
  protected readonly isMobile = signal(false)

  /** Icons only: desktop and collapsed. */
  protected readonly iconsOnly = computed(
    () => this.collapsed() && !this.isMobile()
  )
  /** The sidebar is a modal overlay (mobile and open). */
  protected readonly isOverlay = computed(
    () => this.isMobile() && this.mobileOpen()
  )
  protected readonly tooltipPosition = computed(() =>
    this.language.dir() === 'rtl' ? 'left' : 'right'
  )

  /** Points to the inline-start edge to collapse, to the end to expand. */
  protected readonly collapseIcon = computed(() => {
    const rtl = this.language.dir() === 'rtl'
    const towardsStart = rtl ? 'pi-angle-double-right' : 'pi-angle-double-left'
    const towardsEnd = rtl ? 'pi-angle-double-left' : 'pi-angle-double-right'
    return `pi ${this.collapsed() ? towardsEnd : towardsStart}`
  })

  constructor() {
    // Focus moves into the overlay on open and back to the opener on close.
    effect(() => {
      const open = this.isOverlay()
      untracked(() => this.manageFocus(open))
    })
    if (typeof window !== 'undefined' && window.matchMedia) {
      const query = window.matchMedia(MOBILE_QUERY)
      this.isMobile.set(query.matches)
      const onChange = (e: MediaQueryListEvent): void => {
        this.isMobile.set(e.matches)
        // Leaving or entering the overlay layout never keeps it open.
        this.mobileOpen.set(false)
      }
      query.addEventListener('change', onChange)
      inject(DestroyRef).onDestroy(() =>
        query.removeEventListener('change', onChange)
      )
    }
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => this.close())
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v)
  }

  protected close(): void {
    this.mobileOpen.set(false)
  }

  @HostListener('document:keydown.escape', ['$event'])
  protected onEscape(event: Event): void {
    if (!this.isOverlay() || event.defaultPrevented) return
    const target = event.target instanceof Element ? event.target : null
    // A popover, menu or dialog is the top layer: Escape closes that first.
    if (target?.closest(TOP_LAYER) || this.doc.querySelector(TOP_LAYER)) return
    this.close()
  }

  private manageFocus(open: boolean): void {
    if (open) {
      const active = this.doc.activeElement
      this.opener = active instanceof HTMLElement ? active : null
      afterNextRender(() => this.closeButton()?.nativeElement.focus(), {
        injector: this.injector
      })
    } else if (this.wasOpen) {
      const opener = this.opener
      this.opener = null
      afterNextRender(
        () => {
          const target =
            opener && opener.isConnected && opener !== this.doc.body
              ? opener
              : this.doc.querySelector<HTMLElement>('.sa-header__menu')
          target?.focus()
        },
        { injector: this.injector }
      )
    }
    this.wasOpen = open
  }
}
