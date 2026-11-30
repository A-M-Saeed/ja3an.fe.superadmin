import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { CheckboxModule } from 'primeng/checkbox'
import { InputTextModule } from 'primeng/inputtext'
import { EditStore } from '../edit/edit.store'
import { toWorkingHoursRequest } from '../edit/grant-edit-api.mappers'
import {
  Branch,
  WORK_DAY_CODES,
  WorkDay,
  WorkDayCode
} from '../restaurant-details.types'
import { editFormModel } from './edit-form-model'
import { FormSaveBarComponent } from './form-save-bar.component'

/** One typed row: times are text (`HH:mm`), empty when not set. */
interface HoursRow {
  day: WorkDayCode
  is24Hours: boolean
  from: string
  to: string
}
interface HoursValues {
  rows: HoursRow[]
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const ARABIC_DIGITS = /[٠-٩]/g
const PERSIAN_DIGITS = /[۰-۹]/g

/** Latin digits only (Arabic-Indic digits typed on an Arabic keyboard). */
export function toLatinDigits(text: string): string {
  return text
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(PERSIAN_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0))
}

/** Exactly 7 rows Saturday to Friday; a missing day is closed. */
function valuesOf(
  schedule: readonly WorkDay[] | null | undefined
): HoursValues {
  return {
    rows: WORK_DAY_CODES.map((day) => {
      const d = schedule?.find((x) => x.day === day)
      return {
        day,
        is24Hours: d?.is24Hours ?? false,
        from: d?.is24Hours ? '' : (d?.from ?? ''),
        to: d?.is24Hours ? '' : (d?.to ?? '')
      }
    })
  }
}

/** Error key under `RESTAURANTS.edit.hours.errors`, or null. */
export function validateHoursRow(row: HoursRow): string | null {
  const from = row.from.trim()
  const to = row.to.trim()
  if ((from && !TIME.test(from)) || (to && !TIME.test(to))) return 'invalidTime'
  if (row.is24Hours && (from || to)) return 'timesOn24h'
  if (!!from !== !!to) return 'oneTime'
  if (from && from === to) return 'equalTimes'
  return null
}

/**
 * Edit form of the working hours: seven rows Saturday to Friday, each with
 * from and to (`HH:mm`, Latin digits) and a 24-hours flag. A row with no
 * times and no 24-hours flag is closed. Overnight (from later than to) is
 * allowed and labelled. Saving always sends all 7 days.
 */
@Component({
  selector: 'app-working-hours-edit',
  imports: [
    CheckboxModule,
    FormSaveBarComponent,
    FormsModule,
    InputTextModule,
    TranslocoDirective
  ],
  templateUrl: './working-hours-edit.component.html',
  styleUrls: ['./branch-edit-form.scss', './working-hours-edit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkingHoursEditComponent {
  protected readonly edit = inject(EditStore)
  private readonly transloco = inject(TranslocoService)

  readonly branch = input.required<Branch>()

  private readonly key = computed(() => `branch:${this.branch().id}:hours`)
  protected readonly state = computed(() =>
    this.edit.sectionState(this.key())()
  )
  private readonly model = editFormModel(
    () => valuesOf(this.branch().workSchedule),
    (v) => ({
      rows: v.rows.map((r) => ({
        ...r,
        from: r.from.trim(),
        to: r.to.trim()
      }))
    })
  )
  protected readonly rows = computed(() => this.model.values().rows)
  protected readonly changed = this.model.changed

  /** Error key per row (null when valid or unchanged). */
  protected readonly errors = computed<(string | null)[]>(() => {
    const base = this.model.baseline().rows
    return this.rows().map((row, i) =>
      JSON.stringify(row) === JSON.stringify(base[i])
        ? null
        : validateHoursRow(row)
    )
  })
  protected readonly canSave = computed(
    () => this.changed() && this.errors().every((e) => e === null)
  )
  protected readonly overnight = computed(() =>
    this.rows().map((r) => {
      const from = r.from.trim()
      const to = r.to.trim()
      return !r.is24Hours && TIME.test(from) && TIME.test(to) && from > to
    })
  )
  /** Section-level server message for the whole `days` array. */
  protected readonly daysError = computed(() =>
    this.edit.fieldError(this.key(), 'days')()
  )

  constructor() {
    effect(() => {
      const changed = this.changed()
      const key = this.key()
      untracked(() => {
        if (changed) {
          this.edit.markDirty(key, {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.workingHours'
            ),
            getText: () =>
              this.rows()
                .map((r) =>
                  r.is24Hours
                    ? `${r.day} 24h`
                    : `${r.day} ${r.from.trim()} ${r.to.trim()}`.trim()
                )
                .join('\n')
          })
        } else {
          this.edit.markPristine(key)
        }
      })
    })
  }

  protected setRow(index: number, patch: Partial<HoursRow>): void {
    this.model.values.update((v) => ({
      rows: v.rows.map((r, i) => (i === index ? { ...r, ...patch } : r))
    }))
  }

  protected onTime(index: number, field: 'from' | 'to', event: Event): void {
    const value = toLatinDigits((event.target as HTMLInputElement).value)
    this.setRow(index, { [field]: value })
  }

  protected reset(): void {
    this.model.reset()
    this.edit.markPristine(this.key())
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return
    const rows = this.rows()
    const id = this.branch().id
    await this.edit.save(this.key(), 'branch', (api, grantId) =>
      api.updateWorkingHours(
        grantId,
        id,
        toWorkingHoursRequest(
          rows.map((r) => ({
            day: r.day,
            is24Hours: r.is24Hours,
            from: r.from.trim(),
            to: r.to.trim()
          }))
        )
      )
    )
  }
}
