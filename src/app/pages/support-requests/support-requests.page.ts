import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject
} from '@angular/core'
import { Router, RouterOutlet } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { PaginatorComponent } from '@shared/components/paginator/paginator.component'
import { RequestsTableComponent } from './requests-table/requests-table.component'
import { GrantTab } from './support-requests-api.types'
import { SupportRequestsStore } from './support-requests.store'

/**
 * Support requests (spec 001 US6): Table 1 "New requests" and Table 2 "All
 * requests" with status tabs and paging. The two tables load and fail
 * independently. A row opens the request in the side panel (child route).
 */
@Component({
  selector: 'app-support-requests-page',
  imports: [
    PaginatorComponent,
    RequestsTableComponent,
    RouterOutlet,
    TranslocoDirective
  ],
  templateUrl: './support-requests.page.html',
  styleUrl: './support-requests.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupportRequestsPageComponent {
  protected readonly store = inject(SupportRequestsStore)
  private readonly router = inject(Router)
  private readonly doc = inject(DOCUMENT)
  private readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  constructor() {
    // The store outlives the page (route provider): reload on every visit.
    this.store.refreshOnEnter()
  }

  protected open(grantId: string): void {
    void this.router.navigate(['/support-requests', grantId], {
      state: { fromList: true }
    })
  }

  protected selectTab(tab: GrantTab): void {
    this.store.setTab(tab)
  }

  /**
   * ARIA tabs keys: Left/Right (swapped in RTL), Home and End select and
   * focus a tab (automatic activation).
   */
  protected onTabKey(event: KeyboardEvent, index: number): void {
    const tabs = this.store.tabs
    const rtl = this.doc.documentElement.dir === 'rtl'
    const step = (forward: boolean): number =>
      (index + (forward ? 1 : -1) + tabs.length) % tabs.length
    let next: number
    switch (event.key) {
      case 'ArrowRight':
        next = step(!rtl)
        break
      case 'ArrowLeft':
        next = step(rtl)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = tabs.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    const tab = tabs[next].tab
    this.store.setTab(tab)
    // The active tab is the only tabbable one once it is re-drawn.
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`#sr-tab-${tab}`)
          ?.focus(),
      { injector: this.injector }
    )
  }
}
