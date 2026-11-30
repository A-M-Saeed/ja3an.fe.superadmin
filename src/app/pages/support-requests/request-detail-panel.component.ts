import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  signal
} from '@angular/core'
import {
  takeUntilDestroyed,
  toObservable,
  toSignal
} from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { Observable, filter, firstValueFrom, take } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { translateApiError } from '@core/http/translate-api-error'
import { ToasterService } from '@shared/services/toaster.service'
import { GrantDetailStore, GrantErrorReaction } from './grant-detail.store'
import { GrantsChangedService } from './grants-changed.service'
import { RequestDetailComponent } from './request-detail/request-detail.component'
import { GRANTS_API } from './support-requests-api'
import {
  CHANGES_PAGE_SIZE,
  GRANT_ERROR,
  Grant
} from './support-requests-api.types'
import { SupportRequestsStore } from './support-requests.store'
import { TakeoverDialogService } from './takeover-dialog/takeover-dialog.service'

/** Dialogs stacked above the panel (confirm, unsaved work): they own focus. */
const OVERLAY_DIALOG = '.p-dialog, .p-confirmdialog, .p-dialog-mask'

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** Heading of Table 1: where focus goes when the opening row is gone. */
const FALLBACK_HEADING = 'sr-new-title'

/**
 * Side panel of the `:grantId` child route, a modal dialog: it covers the
 * page, keeps Tab inside, closes on Escape, the Close button or a click on the
 * backdrop, and gives focus back to the row that opened it. Opened from the
 * list (router state `fromList`) it only loads; arriving from a notification
 * or a pasted URL it also highlights the row and the newest change.
 */
@Component({
  selector: 'app-request-detail-panel',
  imports: [ButtonModule, RequestDetailComponent, TranslocoDirective],
  host: {
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'rd-title',
    '[attr.aria-label]': 'label()',
    '(click)': 'onHostClick($event)',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'onFocusIn($event)'
  },
  template: `
    <div class="panel" tabindex="-1">
      <ng-container *transloco="let t">
        <p-button
          class="panel-close"
          icon="pi pi-times"
          severity="secondary"
          [text]="true"
          [rounded]="true"
          [ariaLabel]="t('COMMON.close')"
          (onClick)="close()" />
      </ng-container>
      <app-request-detail
        [grant]="store.grant().data"
        [status]="store.grant().status"
        [errorCode]="store.grant().errorCode"
        [changes]="store.changes().data?.items ?? null"
        [changesTotal]="store.changes().data?.totalCount ?? 0"
        [changesStatus]="store.changes().status"
        [changesErrorCode]="store.changes().errorCode"
        [pageNumber]="store.changesPage()"
        (pageNumberChange)="store.setChangesPage($event)"
        [pageSize]="changesPageSize"
        [notice]="store.notice()"
        [busy]="busy()"
        (start)="onStart()"
        (continueEditing)="onContinue()"
        (takeOver)="onTakeOver()"
        [highlightChangeId]="store.highlightChangeId()"
        (retryGrant)="store.retryGrant()"
        (retryChanges)="store.retryChanges()"
        (closed)="close()" />
    </div>
  `,
  styleUrl: './request-detail-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequestDetailPanelComponent {
  protected readonly store = inject(GrantDetailStore)
  private readonly list = inject(SupportRequestsStore)
  private readonly grantsChanged = inject(GrantsChangedService)
  private readonly router = inject(Router)
  private readonly doc = inject(DOCUMENT)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  private readonly transloco = inject(TranslocoService)
  private readonly api = inject(GRANTS_API)
  private readonly takeoverDialog = inject(TakeoverDialogService)
  /** True while an action (or its dialog) runs: buttons off, one request. */
  protected readonly busy = signal(false)
  protected readonly changesPageSize = CHANGES_PAGE_SIZE
  /** Name of the dialog while its title is not drawn (loading, not found). */
  protected readonly label = toSignal(
    this.transloco.selectTranslate('SUPPORT.detail.panel'),
    { initialValue: '' }
  )

  /** What had focus when the panel opened (normally the row). */
  private readonly opener: HTMLElement | null
  private grantId: string | null = null
  private closing = false
  private initialFocusDone = false
  /** Last control of the panel that had focus. */
  private lastFocused: HTMLElement | null = null

  constructor() {
    const active = this.doc.activeElement
    this.opener =
      active instanceof HTMLElement && active !== this.doc.body ? active : null

    const route = inject(ActivatedRoute)
    const destroyRef = inject(DestroyRef)
    route.paramMap.pipe(takeUntilDestroyed(destroyRef)).subscribe((params) => {
      const id = params.get('grantId')
      if (!id) return
      this.grantId = id
      const state = this.router.getCurrentNavigation()?.extras.state
      const fromNotification = state?.['fromList'] !== true
      this.list.setHighlightGrantId(fromNotification ? id : null)
      this.store.load(id, { fromNotification })
      // Always open at the top: the header must be in view.
      this.afterRender(() => {
        const panel = this.panelEl()
        if (panel) panel.scrollTop = 0
      })
    })
    destroyRef.onDestroy(() => this.list.setHighlightGrantId(null))

    // Focus moves into the panel on open, and stays in it when the control
    // that had it is disabled or replaced by a reload.
    this.afterRender(() => this.ensureFocus())
    effect(() => {
      this.store.grant()
      this.store.changes()
      this.afterRender(() => this.ensureFocus())
    })

    // Focus leaving the dialog (browser chrome, a programmatic call) is pulled
    // back until the panel closes.
    const onDocFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null
      if (this.closing || !target || this.host.nativeElement.contains(target)) {
        return
      }
      // Focus went into a dialog above the panel: let it keep it.
      if (this.inOverlayDialog(target)) return
      this.focusFirst()
    }
    this.doc.addEventListener('focusin', onDocFocusIn)
    destroyRef.onDestroy(() =>
      this.doc.removeEventListener('focusin', onDocFocusIn)
    )
  }

  // ---- own actions (FR-043..FR-046a) ----

  /** Start: on success the edit page opens; the lists refresh once. */
  protected async onStart(): Promise<void> {
    const grant = this.store.grant().data
    if (!grant || this.busy()) return
    this.busy.set(true)
    try {
      await this.run(this.api.start(grant.id, grant.version))
    } catch (err) {
      this.onActionError(err)
    } finally {
      this.busy.set(false)
    }
  }

  /** Continue editing (holder only): the edit page's guard validates. */
  protected onContinue(): void {
    const grant = this.store.grant().data
    if (!grant || this.busy()) return
    this.openEdit(grant)
  }

  /**
   * Take over: ask with the CURRENT holder name; when the server says the
   * holder changed, refetch and ask again with the new name. Cancel changes
   * nothing. No notification is created here (the server tells the previous
   * holder).
   */
  protected async onTakeOver(): Promise<void> {
    if (this.busy()) return
    this.busy.set(true)
    try {
      let grant = this.store.grant().data
      let holderName = grant?.holder?.name ?? null
      while (grant?.holder && holderName !== null) {
        const holder = grant.holder
        if (!(await this.takeoverDialog.confirm(holderName))) return
        try {
          await this.run(this.api.takeOver(grant.id, grant.version, holder.id))
          return
        } catch (err) {
          const reaction = this.onActionError(err)
          if (reaction.code !== GRANT_ERROR.holderChanged) return
          // Wait for the silent refetch, then ask again with the new name.
          grant = await this.settledGrant()
          // The refetched grant may no longer be takeable: the caller now
          // holds it (open edit), or it left InProgress (the refreshed
          // detail shows why). Do not ask again.
          if (!grant) return
          if (grant.status === 'InProgress' && grant.permissions.canContinue) {
            this.openEdit(grant)
            return
          }
          if (grant.status !== 'InProgress' || !grant.permissions.canTakeOver) {
            return
          }
          holderName = reaction.holder?.name ?? grant?.holder?.name ?? null
        }
      }
    } finally {
      this.busy.set(false)
    }
  }

  private async run(call: Observable<Grant>): Promise<void> {
    const grant = await firstValueFrom(call)
    this.store.applyGrant(grant)
    this.grantsChanged.notify()
    this.openEdit(grant)
  }

  private openEdit(grant: Grant): void {
    void this.router.navigate([
      '/restaurants',
      grant.restaurant.id,
      'edit',
      grant.id
    ])
  }

  /** The reaction of the store (silent refetch + notice) or a generic toast. */
  private onActionError(err: unknown): GrantErrorReaction {
    const reaction = this.store.handleActionError(err)
    if (reaction.openEdit) {
      const grant = this.store.grant().data
      if (grant) this.openEdit(grant)
    } else if (!reaction.handled) {
      this.injector
        .get(ToasterService)
        .error(translateApiError(toApiError(err), this.transloco))
    }
    return reaction
  }

  /** The grant once the refetch started by an error answer has finished. */
  private async settledGrant(): Promise<Grant | null> {
    const now = this.store.grant()
    if (now.status !== 'loading') return now.data
    const res = await firstValueFrom(
      toObservable(this.store.grant, { injector: this.injector }).pipe(
        filter((r) => r.status !== 'loading'),
        take(1)
      )
    )
    return res.data
  }

  protected close(): void {
    if (this.closing) return
    this.closing = true
    void this.router.navigate(['/support-requests']).then(() => {
      this.restoreFocus()
    })
  }

  protected onHostClick(event: MouseEvent): void {
    // The backdrop is the host itself; the panel is its child.
    if (event.target === this.host.nativeElement) {
      this.close()
      return
    }
    // A click on a button (paginator) must not lose focus when the button is
    // disabled or re-drawn by the reload it starts.
    if ((event.target as Element).closest('button')) {
      this.afterRender(() => this.ensureFocus())
    }
  }

  protected onFocusIn(event: FocusEvent): void {
    const target = event.target
    if (target instanceof HTMLElement && target !== this.panelEl()) {
      this.lastFocused = target
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    // A dialog above the panel handles its own keys.
    if (this.overlayDialogOpen()) return
    if (event.key === 'Escape') {
      event.preventDefault()
      this.close()
      return
    }
    if (event.key !== 'Tab') return
    const items = this.focusables()
    if (items.length === 0) {
      event.preventDefault()
      this.panelEl()?.focus()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = this.doc.activeElement
    if (event.shiftKey && (active === first || active === this.panelEl())) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  // ---- focus ----

  private afterRender(fn: () => void): void {
    afterNextRender(fn, { injector: this.injector })
  }

  private panelEl(): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>('.panel')
  }

  private closeButton(): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(
      '.panel-close button'
    )
  }

  private focusables(): HTMLElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)
    ).filter((el) => el.getAttribute('aria-hidden') !== 'true')
  }

  private focusFirst(): void {
    ;(this.closeButton() ?? this.focusables()[0] ?? this.panelEl())?.focus()
  }

  /** True when `el` can still take focus inside the panel. */
  private usable(el: HTMLElement | null): boolean {
    return (
      !!el &&
      el.isConnected &&
      this.host.nativeElement.contains(el) &&
      !(el as HTMLButtonElement).disabled
    )
  }

  /** True when `node` is inside a dialog other than the panel itself. */
  private inOverlayDialog(node: Node | null): boolean {
    const el = node instanceof Element ? node : (node?.parentElement ?? null)
    const dialog = el?.closest(OVERLAY_DIALOG)
    return !!dialog && !this.host.nativeElement.contains(dialog)
  }

  /** True while a confirm or other dialog is open above the panel. */
  private overlayDialogOpen(): boolean {
    return Array.from(this.doc.querySelectorAll(OVERLAY_DIALOG)).some(
      (d) => !this.host.nativeElement.contains(d)
    )
  }

  private ensureFocus(): void {
    if (this.closing || this.overlayDialogOpen()) return
    if (!this.initialFocusDone) {
      const close = this.closeButton()
      if (close) {
        close.focus()
        this.initialFocusDone = true
      } else {
        this.panelEl()?.focus()
      }
      return
    }
    const active = this.doc.activeElement as HTMLElement | null
    if (this.usable(active)) return
    const last = this.lastFocused
    if (last && this.usable(last)) {
      last.focus()
      return
    }
    // The control is gone or disabled (a paginator edge): a sibling control.
    const group = last?.closest('.p-paginator, nav')
    const sibling = group
      ? Array.from(group.querySelectorAll<HTMLElement>('button')).find((b) =>
          this.usable(b)
        )
      : undefined
    if (sibling) {
      sibling.focus()
      return
    }
    this.focusFirst()
  }

  /** Back to the same grant's row; else the opener; else the table heading. */
  private restoreFocus(): void {
    const byId = this.grantId
      ? Array.from(
          this.doc.querySelectorAll<HTMLElement>('[data-grant-id]')
        ).find((el) => el.dataset['grantId'] === this.grantId)
      : undefined
    const opener =
      this.opener?.isConnected && !this.host.nativeElement.contains(this.opener)
        ? this.opener
        : null
    const target = byId ?? opener ?? this.doc.getElementById(FALLBACK_HEADING)
    target?.focus()
  }
}
