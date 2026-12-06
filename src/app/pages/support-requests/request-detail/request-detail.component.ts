import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { displayName } from '@core/restaurant-options/restaurant-name'
import { ServerClock } from '@core/time/server-clock.service'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { ListStateComponent } from '@shared/components/list-state/list-state.component'
import {
  DEFAULT_PAGE_SIZE,
  PaginatorComponent
} from '@shared/components/paginator/paginator.component'
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component'
import type { ResourceStatus } from '@shared/models/resource'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { deriveStatus, isExpired, isUrgent, remaining } from '../grant-rules'
import { complainTypeKey } from '../complain-type'
import { remainingLabel } from '../remaining-text'
import {
  CHANGE_ACTIONS,
  CHANGE_AREAS,
  CHANGE_SUB_AREAS,
  GRANT_ERROR,
  type ChangeEntry,
  type Grant
} from '../support-requests-api.types'

interface ChangeLine {
  entry: ChangeEntry
  text: string
}

/**
 * One support request: its facts, the actions the server allows (hidden as
 * soon as the grant is expired by server time) and its changes list. The
 * page owns loading and the action handlers; this only draws and emits.
 */
@Component({
  selector: 'app-request-detail',
  imports: [
    AppDatePipe,
    ButtonModule,
    ListStateComponent,
    PaginatorComponent,
    StatusChipComponent,
    TranslocoDirective
  ],
  templateUrl: './request-detail.component.html',
  styleUrl: './request-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequestDetailComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly clock = inject(ServerClock)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  private readonly tick = injectTranslationTick()

  readonly grant = input<Grant | null>(null)
  /** Load state of the grant. */
  readonly status = input<ResourceStatus>('ready')
  readonly errorCode = input<string | null>(null)
  /** Changes of the current page, newest first. */
  readonly changes = input<readonly ChangeEntry[] | null>(null)
  readonly changesTotal = input(0)
  readonly changesStatus = input<ResourceStatus>('idle')
  readonly changesErrorCode = input<string | null>(null)
  readonly pageNumber = model(1)
  readonly pageSize = model(DEFAULT_PAGE_SIZE)
  /** A `SUPPORT.*` i18n key (for example a stale message), or null. */
  readonly notice = input<string | null>(null)
  readonly highlightChangeId = input<string | null>(null)
  /** True while an action runs; disables the buttons. */
  readonly busy = input(false)

  // `start` is also a DOM event name; the page binds it on this component.
  // eslint-disable-next-line @angular-eslint/no-output-native
  readonly start = output<void>()
  readonly continueEditing = output<void>()
  readonly takeOver = output<void>()
  readonly retryGrant = output<void>()
  readonly retryChanges = output<void>()
  readonly closed = output<void>()

  protected readonly notFound = computed(
    () =>
      this.grant() === null &&
      this.status() === 'error' &&
      this.errorCode() === GRANT_ERROR.notFound
  )

  protected readonly derived = computed(() => {
    const g = this.grant()
    if (!g) return null
    const now = this.clock.now()
    const status = deriveStatus(g, now)
    this.tick()
    return {
      status,
      urgent: isUrgent(g, now),
      expired: isExpired(g, now),
      remainingText: remainingLabel(
        this.transloco,
        status,
        remaining(g, now),
        this.lang()
      )
    }
  })

  protected readonly complainTypeLabelKey = computed(() =>
    complainTypeKey(this.grant()?.complainType)
  )

  protected readonly restaurantName = computed(() => {
    const r = this.grant()?.restaurant
    return r ? displayName(r, this.lang()) : ''
  })

  /** Server permissions AND not expired by the server clock. */
  protected readonly actions = computed(() => {
    const g = this.grant()
    const d = this.derived()
    if (!g || !d || d.expired || d.status === 'Done') {
      return { start: false, continue: false, takeOver: false }
    }
    const p = g.permissions
    return {
      start: p.canStart && d.status === 'New',
      continue: p.canContinue && d.status === 'InProgress',
      takeOver: p.canTakeOver && !p.canContinue && d.status === 'InProgress'
    }
  })

  protected readonly hasActions = computed(() => {
    const a = this.actions()
    return a.start || a.continue || a.takeOver
  })

  /** The changes list exists for Done and Expired requests only. */
  protected readonly showChanges = computed(() => {
    const s = this.derived()?.status
    return s === 'Done' || s === 'Expired'
  })

  protected readonly changesHasData = computed(() => this.changes() !== null)
  protected readonly changesEmpty = computed(
    () => (this.changes()?.length ?? 0) === 0
  )

  /**
   * Position of the shown entries among all of them, newest first. UI page 1
   * is the last server page, which may be shorter than the others (57 entries
   * of 50: page 1 holds 1-7, page 2 holds 8-57), so the range comes from the
   * entries really shown, not from page x size.
   */
  protected readonly changesRange = computed(() => {
    const shown = this.changes()?.length ?? 0
    const total = this.changesTotal()
    const size = this.pageSize()
    if (shown === 0 || total <= 0 || size <= 0) return null
    const page = Math.max(1, this.pageNumber())
    const pages = Math.max(1, Math.ceil(total / size))
    const firstPageLength = total - (pages - 1) * size
    const start = page === 1 ? 1 : firstPageLength + (page - 2) * size + 1
    return { start, end: Math.min(total, start + shown - 1) }
  })

  protected readonly lines = computed<ChangeLine[]>(() => {
    this.tick()
    const lang = this.lang()
    return (this.changes() ?? []).map((entry) => ({
      entry,
      text: this.describe(entry, lang)
    }))
  })

  /** A known value's label, else the generic fallback label. */
  private label(
    group: 'area' | 'subArea' | 'action',
    value: string | null,
    known: readonly string[]
  ): string {
    const fallback =
      group === 'area'
        ? 'unknownArea'
        : group === 'subArea'
          ? 'unknownSubArea'
          : 'unknownAction'
    const key =
      value && known.includes(value)
        ? `SUPPORT.changes.${group}.${value}`
        : `SUPPORT.changes.${fallback}`
    return translateIfLoaded(this.transloco, key) ?? ''
  }

  private describe(entry: ChangeEntry, lang: string): string {
    const t = (key: string, params: Record<string, unknown>): string =>
      translateIfLoaded(this.transloco, key, params) ?? ''
    const name = entry.actor.name
    switch (entry.kind) {
      case 'Start':
        return t('SUPPORT.changes.start', { name })
      case 'Complete':
        return t('SUPPORT.changes.complete', { name })
      case 'TakeOver': {
        const handover = entry.takeOver
        return t('SUPPORT.changes.takeover', {
          from: handover?.fromName ?? name,
          to: handover?.toName ?? '',
          number: this.grant()?.number ?? ''
        })
      }
      default: {
        const area = this.label('area', entry.area, CHANGE_AREAS)
        const sub = entry.subArea
          ? this.label('subArea', entry.subArea, CHANGE_SUB_AREAS)
          : ''
        const params = {
          name,
          action: this.label('action', entry.action, CHANGE_ACTIONS),
          area: sub ? `${area} / ${sub}` : area,
          target: displayName(
            { nameAr: entry.targetNameAr, nameEn: entry.targetNameEn },
            lang
          )
        }
        return params.target
          ? t('SUPPORT.changes.changeTarget', params)
          : t('SUPPORT.changes.change', params)
      }
    }
  }
}
