import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { TableModule } from 'primeng/table'
import { displayName } from '@core/restaurant-options/restaurant-name'
import { ServerClock } from '@core/time/server-clock.service'
import { injectTranslationTick } from '@core/transloco/translation-ready'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component'
import type { ResourceStatus } from '@shared/models/resource'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { deriveStatus, isUrgent, remaining } from '../grant-rules'
import { complainTypeKey } from '../complain-type'
import { remainingLabel } from '../remaining-text'
import type { GrantListItem, GrantStatus } from '../support-requests-api.types'

interface RequestRowView {
  row: GrantListItem
  status: GrantStatus
  urgent: boolean
  expired: boolean
  restaurant: string
  typeKey: string
  remainingText: string
}

/**
 * Support requests in a table. The page owns the data, the paging and the
 * open action; this only draws rows. The message is always plain text.
 */
@Component({
  selector: 'app-requests-table',
  imports: [
    AppDatePipe,
    ListStateComponent,
    StatusChipComponent,
    TableModule,
    TranslocoDirective
  ],
  templateUrl: './requests-table.component.html',
  styleUrl: './requests-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequestsTableComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly clock = inject(ServerClock)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  private readonly tick = injectTranslationTick()

  /** `null` until a first load arrived. */
  readonly rows = input<readonly GrantListItem[] | null>(null)
  readonly status = input<ResourceStatus>('ready')
  readonly errorCode = input<string | null>(null)
  /** A grant id to scroll to and mark (arrived from a notification). */
  readonly highlightId = input<string | null>(null)
  /** Text of the empty state; defaults to the generic one. */
  readonly emptyText = input<string | null>(null)

  readonly retry = output<void>()
  /** The grant id of the row the user opened (click, Enter or Space). */
  readonly rowOpen = output<string>()

  protected readonly hasData = computed(() => this.rows() !== null)
  protected readonly isEmpty = computed(() => (this.rows()?.length ?? 0) === 0)

  protected readonly views = computed<RequestRowView[]>(() => {
    const now = this.clock.now()
    const lang = this.lang()
    this.tick()
    return (this.rows() ?? []).map((row) => {
      const status = deriveStatus(row, now)
      return {
        row,
        status,
        urgent: isUrgent(row, now),
        expired: status === 'Expired',
        restaurant:
          displayName(
            { nameAr: row.restaurantNameAr, nameEn: row.restaurantNameEn },
            lang
          ) || '',
        typeKey: complainTypeKey(row.complainType),
        remainingText: remainingLabel(
          this.transloco,
          status,
          remaining(row, now),
          lang
        )
      }
    })
  })

  constructor() {
    effect(() => {
      const id = this.highlightId()
      this.views() // re-run once the rows are drawn
      if (!id) return
      queueMicrotask(() => {
        const el = Array.from(
          this.host.nativeElement.querySelectorAll<HTMLElement>(
            '[data-grant-id]'
          )
        ).find((n) => n.dataset['grantId'] === id)
        el?.scrollIntoView?.({ block: 'center' })
      })
    })
  }

  protected open(id: string): void {
    this.rowOpen.emit(id)
  }

  protected onKey(event: KeyboardEvent, id: string): void {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      this.open(id)
    }
  }
}
