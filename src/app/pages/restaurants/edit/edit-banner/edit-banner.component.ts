import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { ServerClock } from '@core/time/server-clock.service'
import { URGENT_WINDOW_MS } from '@pages/support-requests/grant-rules'
import { remainingLabel } from '@pages/support-requests/remaining-text'

/** Messages longer than this are collapsed until expanded. */
export const BANNER_LONG_MESSAGE = 160

/**
 * Pinned edit-mode banner: request number, restaurant, the owner's message
 * (plain text, expandable when long) and the live time remaining from
 * `ServerClock` (red under 1 day). The Done button is an output.
 */
@Component({
  selector: 'app-edit-banner',
  imports: [ButtonModule, TranslocoDirective],
  template: `
    <section
      class="eb"
      [class.eb--urgent]="urgent()"
      *transloco="let t"
      [attr.aria-label]="
        t('SUPPORT.edit.requestFor', {
          number: number(),
          restaurant: restaurantName()
        })
      ">
      <div class="eb__main">
        <div class="eb__head">
          <strong class="eb__number">{{
            t('SUPPORT.requestNumber', { number: number() })
          }}</strong>
          <span class="eb__restaurant">{{ restaurantName() }}</span>
          <span class="eb__remaining" data-testid="remaining">{{
            remainingText()
          }}</span>
        </div>
        @if (message()) {
          <p
            class="eb__message"
            [class.eb__message--collapsed]="long() && !expanded()">
            {{ message() }}
          </p>
          @if (long()) {
            <button
              type="button"
              class="eb__toggle"
              [attr.aria-expanded]="expanded()"
              (click)="expanded.set(!expanded())">
              {{
                expanded()
                  ? t('RESTAURANTS.edit.banner.showLess')
                  : t('RESTAURANTS.edit.banner.showMore')
              }}
            </button>
          }
        }
      </div>
      <p-button
        class="eb__done"
        [label]="t('SUPPORT.actions.done')"
        icon="pi pi-check"
        [disabled]="doneDisabled()"
        (onClick)="done.emit()" />
    </section>
  `,
  styleUrl: './edit-banner.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditBannerComponent {
  private readonly clock = inject(ServerClock)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly number = input<number | null>(null)
  readonly restaurantName = input('')
  /** The owner's plain text; never rendered as HTML. */
  readonly message = input('')
  /** Grant expiry instant (ISO). */
  readonly expiresAt = input<string | null>(null)
  readonly doneDisabled = input(false)
  readonly done = output<void>()

  protected readonly expanded = signal(false)
  protected readonly long = computed(
    () => this.message().length > BANNER_LONG_MESSAGE
  )
  private readonly msLeft = computed(() => {
    const at = this.expiresAt()
    if (!at) return null
    return Math.max(0, Date.parse(at) - this.clock.now())
  })
  protected readonly urgent = computed(() => {
    const ms = this.msLeft()
    return ms !== null && ms < URGENT_WINDOW_MS
  })
  protected readonly remainingText = computed(() => {
    const ms = this.msLeft()
    if (ms === null) return ''
    return remainingLabel(
      this.transloco,
      ms === 0 ? 'Expired' : 'InProgress',
      ms,
      this.lang()
    )
  })
}
