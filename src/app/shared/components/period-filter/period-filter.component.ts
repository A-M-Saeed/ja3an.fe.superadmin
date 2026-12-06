import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { DatePickerModule } from 'primeng/datepicker'
import { SelectModule } from 'primeng/select'
import { SelectButtonModule } from 'primeng/selectbutton'
import { todayInCairo } from '@core/time/cairo-time'
import {
  PERIOD_PRESETS,
  Period,
  PeriodPreset,
  RangeError,
  periodFor,
  validateCustomRange
} from '@shared/models/period'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'

let nextId = 0

const PRESET_KEYS: Record<PeriodPreset, string> = {
  today: 'today',
  '7d': 'last7',
  '30d': 'last30',
  month: 'thisMonth',
  custom: 'custom'
}

/** Server `SuperAdmin.Range.*` codes mapped to the inline messages. */
const SERVER_CODES: Record<string, RangeError> = {
  'SuperAdmin.Range.Invalid': 'invalid',
  'SuperAdmin.Range.FutureDate': 'future',
  'SuperAdmin.Range.TooLong': 'tooLong'
}

function toDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}

/**
 * The shared period filter (FR-014). Presets are Cairo days. Custom opens a
 * range picker; the period is committed only on Apply, and an invalid range
 * shows its message inline while the previous period stays applied.
 */
@Component({
  selector: 'app-period-filter',
  imports: [
    AppDatePipe,
    ButtonModule,
    DatePickerModule,
    FormsModule,
    SelectButtonModule,
    SelectModule,
    TranslocoDirective
  ],
  templateUrl: './period-filter.component.html',
  styleUrl: './period-filter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PeriodFilterComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  /** The applied period (two-way: `[(period)]`). */
  readonly period = model.required<Period>()
  /** A `SuperAdmin.Range.*` code the server answered; shown inline. */
  readonly serverErrorCode = input<string | null>(null)

  private readonly id = nextId++
  protected readonly labelId = `sa-period-label-${this.id}`
  protected readonly panelId = `sa-period-panel-${this.id}`
  protected readonly errorId = `sa-period-error-${this.id}`

  protected readonly panelOpen = signal(false)
  protected readonly draft = signal<Date[] | null>(null)
  protected readonly error = signal<RangeError | null>(null)
  /** Cairo today, re-read whenever the panel opens or Apply is pressed. */
  protected readonly today = signal(todayInCairo())

  private readonly text = toSignal(
    this.transloco.selectTranslateObject('PERIOD'),
    { initialValue: {} as Record<string, unknown> }
  )

  protected readonly options = computed(() =>
    PERIOD_PRESETS.map((value) => ({
      value,
      label: String(this.text()[PRESET_KEYS[value]] ?? PRESET_KEYS[value])
    }))
  )
  /** While the panel is open Custom is the highlighted choice. */
  protected readonly shown = computed<PeriodPreset>(() =>
    this.panelOpen() ? 'custom' : this.period().preset
  )
  /**
   * Value of the narrow-screen select. While Custom is applied and the panel is
   * closed it is empty (Custom shows as the placeholder), so choosing Custom
   * again is a real change and reopens the panel.
   */
  protected readonly selectValue = computed<PeriodPreset | null>(() => {
    const shown = this.shown()
    return shown === 'custom' && !this.panelOpen() ? null : shown
  })
  protected readonly customLabel = computed(
    () => this.options().find((o) => o.value === 'custom')?.label ?? ''
  )
  protected readonly maxDate = computed(() => toDate(this.today()))
  protected readonly shownError = computed<RangeError | null>(
    () => this.error() ?? SERVER_CODES[this.serverErrorCode() ?? ''] ?? null
  )

  protected choose(value: PeriodPreset | null | undefined): void {
    if (!value) return
    if (value === 'custom') {
      this.openCustom()
      return
    }
    this.panelOpen.set(false)
    this.error.set(null)
    this.period.set(periodFor(value))
  }

  /**
   * The preset buttons do not report a click on the option that is already
   * selected, so a click (or Enter / Space, which the button turns into a
   * click) on an applied Custom reopens the panel from here.
   */
  protected onPresetsActivate(event: Event): void {
    if (this.panelOpen() || this.period().preset !== 'custom') return
    const button = (event.target as HTMLElement | null)?.closest(
      'p-togglebutton'
    )
    const index = button
      ? Array.from(
          this.host.nativeElement.querySelectorAll(
            '.pf__presets p-togglebutton'
          )
        ).indexOf(button)
      : -1
    if (this.options()[index]?.value === 'custom') this.openCustom()
  }

  protected onDraft(value: Date[] | null): void {
    this.draft.set(value)
    this.error.set(null)
  }

  protected apply(): void {
    const [start, end] = this.draft() ?? []
    const from = start ? toDay(start) : null
    // A single picked date means that one day (from = to). Nothing picked at
    // all is still an error.
    const to = end ? toDay(end) : from
    this.today.set(todayInCairo())
    const err = validateCustomRange(from, to, this.today())
    if (err) {
      this.error.set(err)
      return
    }
    this.error.set(null)
    this.panelOpen.set(false)
    this.period.set(periodFor('custom', { from: from!, to: to! }))
    this.focusCustom()
  }

  protected cancel(): void {
    this.panelOpen.set(false)
    this.error.set(null)
    this.focusCustom()
  }

  private openCustom(): void {
    const { from, to } = this.period().range
    this.today.set(todayInCairo())
    this.draft.set([toDate(from), toDate(to)])
    this.error.set(null)
    this.panelOpen.set(true)
    this.focusPanel()
  }

  /** Moves focus into the datepicker when the panel opens. */
  private focusPanel(): void {
    const focusIn = (): boolean => {
      const target = this.host.nativeElement.querySelector<HTMLElement>(
        '.pf__panel .p-datepicker-day-cell [tabindex="0"], .pf__panel button'
      )
      target?.focus()
      return target !== null
    }
    // The picker renders and settles its own content a tick after the panel
    // appears, so focus moves once that is done.
    afterNextRender(
      () => {
        setTimeout(focusIn)
      },
      { injector: this.injector }
    )
  }

  /** Returns focus to the Custom control once the panel is gone. */
  private focusCustom(): void {
    afterNextRender(
      () => {
        const root = this.host.nativeElement
        const buttons = Array.from(
          root.querySelectorAll<HTMLElement>('.pf__presets p-togglebutton')
        )
        const index = this.options().findIndex((o) => o.value === 'custom')
        const candidates = [
          buttons[index],
          root.querySelector<HTMLElement>('.pf__select [role="combobox"]')
        ]
        // The hidden control (display: none) has no layout box.
        candidates.find((el) => el && el.getClientRects().length > 0)?.focus()
      },
      { injector: this.injector }
    )
  }
}
