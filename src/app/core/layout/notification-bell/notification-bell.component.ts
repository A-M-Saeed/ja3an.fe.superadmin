import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { OverlayBadgeModule } from 'primeng/overlaybadge'
import { Popover, PopoverModule } from 'primeng/popover'
import { filter } from 'rxjs'
import {
  LATEST_NOTIFICATIONS_COUNT,
  NotificationItem
} from '@core/notifications/notifications-api.types'
import { notificationIcon } from '@core/notifications/notification-icons'
import { resolveNotificationTarget } from '@core/notifications/notification-target'
import { NotificationsStore } from '@core/notifications/notifications.store'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { ToasterService } from '@shared/services/toaster.service'

const HEX_COLOR = /^#[0-9a-f]{3,8}$/i
const JUST_NOW_MS = 60_000
const TICK_MS = 30_000

@Component({
  selector: 'app-notification-bell',
  imports: [
    AppDatePipe,
    ButtonModule,
    OverlayBadgeModule,
    PopoverModule,
    TranslocoDirective
  ],
  templateUrl: './notification-bell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotificationBellComponent {
  private readonly router = inject(Router)
  private readonly toaster = inject(ToasterService)
  protected readonly store = inject(NotificationsStore)

  private readonly popover = viewChild.required<Popover>('popover')

  protected readonly isOpen = signal(false)

  /** Badge text is bidi-isolated so `99+` keeps its order in RTL. */
  protected readonly badgeStyle = {
    direction: 'ltr',
    unicodeBidi: 'isolate'
  }

  // "Just now" labels expire while the panel stays open: a cheap tick that
  // only runs while the panel is shown.
  private readonly now = signal(Date.now())
  private tick: ReturnType<typeof setInterval> | null = null

  /** The latest rows, newest first, at most five. */
  protected readonly rows = computed(() =>
    [...this.store.latest()]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, LATEST_NOTIFICATIONS_COUNT)
  )

  protected readonly showLoading = computed(() => {
    const state = this.store.latestState()
    return state === 'idle' || state === 'loading'
  })

  constructor() {
    effect(() => {
      this.rows()
      untracked(() => this.now.set(Date.now()))
    })
    inject(DestroyRef).onDestroy(() => this.stopTick())
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => this.popover().hide())
  }

  protected onShow(): void {
    this.now.set(Date.now())
    this.stopTick()
    this.tick = setInterval(() => this.now.set(Date.now()), TICK_MS)
    this.isOpen.set(true)
  }

  protected onHide(): void {
    this.stopTick()
    this.isOpen.set(false)
  }

  private stopTick(): void {
    if (this.tick === null) return
    clearInterval(this.tick)
    this.tick = null
  }

  protected toggle(event: Event): void {
    this.popover().toggle(event)
  }

  protected iconOf(item: NotificationItem): string {
    return notificationIcon(item.icon)
  }

  protected colorOf(item: NotificationItem): string | null {
    return HEX_COLOR.test(item.color) ? item.color : null
  }

  protected isJustNow(item: NotificationItem): boolean {
    const age = this.now() - Date.parse(item.createdAt)
    return age >= 0 && age < JUST_NOW_MS
  }

  protected retry(): void {
    this.store.refresh()
  }

  protected markAllRead(): void {
    void this.store.markAllRead().then((ok) => {
      if (!ok) this.toaster.error('TOAST.markReadFailed')
    })
  }

  protected markRead(item: NotificationItem): void {
    void this.markReadWithToast(item.id)
  }

  /** Marks the row read (fire and forget) and opens its target. */
  protected open(item: NotificationItem): void {
    void this.markReadWithToast(item.id)
    this.popover().hide()
    if (item.actionLink) {
      void this.router.navigateByUrl(resolveNotificationTarget(item.actionLink))
    }
  }

  private async markReadWithToast(id: string): Promise<void> {
    if (!(await this.store.markRead(id))) {
      this.toaster.error('TOAST.markReadFailed')
    }
  }
}
