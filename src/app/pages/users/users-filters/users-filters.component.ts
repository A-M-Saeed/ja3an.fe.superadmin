import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { DatePickerModule } from 'primeng/datepicker'
import { InputTextModule } from 'primeng/inputtext'
import { MultiSelectModule } from 'primeng/multiselect'
import { SelectModule } from 'primeng/select'
import { displayName } from '@core/restaurant-options/restaurant-name'
import type { RestaurantOption } from '@core/restaurant-options/restaurant-options-api.types'
import { todayInCairo } from '@core/time/cairo-time'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import type { ResourceStatus } from '@shared/models/resource'
import {
  USER_PLANS,
  USER_ROLE_CODES,
  USER_TYPES,
  type UserPlan,
  type UserType,
  type UsersQuery
} from '../users-api.types'

/**
 * The filters of the users table: a `UsersQuery` without paging and sort.
 * Absent keys mean "no filter". `q` is trimmed and never blank; the date
 * range is either both ends or none.
 */
export type UsersFilters = Omit<
  UsersQuery,
  'pageNumber' | 'pageSize' | 'sortBy' | 'sortDir'
>

export const USER_SEARCH_MAX_LENGTH = 100

interface Choice<T> {
  label: string
  value: T
}

interface RestaurantChoice {
  id: string
  label: string
}

function toDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}

/** Drops absent, blank and empty values so `{}` means "no filter". */
function clean(filters: UsersFilters): UsersFilters {
  const out: UsersFilters = {}
  const q = filters.q?.trim()
  if (q) out.q = q.slice(0, USER_SEARCH_MAX_LENGTH)
  if (filters.userType) out.userType = filters.userType
  if (filters.roles && filters.roles.length > 0) out.roles = filters.roles
  if (filters.restaurantId) out.restaurantId = filters.restaurantId
  if (filters.plan) out.plan = filters.plan
  if (filters.signedUpFrom && filters.signedUpTo) {
    out.signedUpFrom = filters.signedUpFrom
    out.signedUpTo = filters.signedUpTo
  }
  if (typeof filters.isBlocked === 'boolean') out.isBlocked = filters.isBlocked
  return out
}

/**
 * Filter bar of the users table. Bind `[(filters)]`: every change emits one
 * new cleaned `UsersFilters` object (the page adds paging and resets to page
 * 1; the 400 ms search debounce lives in the store). `clearAll` fires just
 * before the filters are reset to `{}`. The restaurant select lists ALL
 * restaurants (inactive ones labelled) and has its own loading and error with
 * Retry (`retryOptions`) for the Options load.
 */
@Component({
  selector: 'app-users-filters',
  imports: [
    ButtonModule,
    DatePickerModule,
    FormsModule,
    InputTextModule,
    MultiSelectModule,
    SelectModule,
    TranslocoDirective
  ],
  templateUrl: './users-filters.component.html',
  styleUrl: './users-filters.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsersFiltersComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  /** Changes when the language or its loaded text changes. */
  private readonly tick = injectTranslationTick()

  readonly filters = model<UsersFilters>({})
  /** All restaurants, active and inactive. */
  readonly restaurants = input<readonly RestaurantOption[]>([])
  readonly optionsState = input<ResourceStatus>('ready')
  readonly optionsErrorCode = input<string | null>(null)

  readonly retryOptions = output<void>()
  readonly clearAll = output<void>()

  protected readonly searchMaxLength = USER_SEARCH_MAX_LENGTH
  /**
   * The latest pickable day: today in Cairo, never the viewer's zone.
   * Refreshed every time the calendar opens so a page left open past
   * midnight does not keep yesterday as the limit.
   */
  protected readonly maxDate = signal(toDate(todayInCairo()))

  /** The box content (untrimmed while typing). */
  protected readonly typed = signal('')
  /** The datepicker value: `[from, null]` while the range is half picked. */
  protected readonly range = signal<Date[] | null>(null)

  constructor() {
    effect(() => {
      const q = this.filters().q ?? ''
      if (q !== this.typed().trim()) this.typed.set(q)
    })
    effect(() => {
      const { signedUpFrom: from, signedUpTo: to } = this.filters()
      const current = this.range()
      const complete = current !== null && current.length === 2 && !!current[1]
      if (from && to) {
        if (
          !complete ||
          toDay(current[0]) !== from ||
          toDay(current[1]) !== to
        ) {
          this.range.set([toDate(from), toDate(to)])
        }
      } else if (complete) {
        this.range.set(null)
      }
    })
  }

  private text(key: string): string {
    this.tick()
    return translateIfLoaded(this.transloco, key) ?? ''
  }

  protected readonly userTypes = computed<Choice<UserType>[]>(() =>
    USER_TYPES.map((value) => ({
      value,
      label: this.text(`USERS.userType.${value}`)
    }))
  )
  protected readonly roleChoices = computed<Choice<string>[]>(() =>
    USER_ROLE_CODES.map((value) => ({
      value,
      label: this.text(`USERS.roles.${value}`)
    }))
  )
  protected readonly plans = computed<Choice<UserPlan>[]>(() =>
    USER_PLANS.map((value) => ({
      value,
      label: this.text(`USERS.plan.${value}`)
    }))
  )
  protected readonly statuses = computed<Choice<boolean>[]>(() => [
    { value: false, label: this.text('USERS.status.active') },
    { value: true, label: this.text('USERS.status.blocked') }
  ])
  protected readonly restaurantChoices = computed<RestaurantChoice[]>(() => {
    const lang = this.lang()
    const inactive = this.text('COMMON.inactive')
    return this.restaurants().map((o) => {
      const name = displayName(o, lang, o.id)
      return { id: o.id, label: o.isActive ? name : `${name} (${inactive})` }
    })
  })
  protected readonly optionsLoading = computed(
    () => this.optionsState() === 'loading' || this.optionsState() === 'idle'
  )
  protected readonly optionsFailed = computed(
    () => this.optionsState() === 'error'
  )
  protected readonly hasFilters = computed(
    () => Object.keys(this.filters()).length > 0 || this.typed().trim() !== ''
  )
  protected readonly rangePlaceholder = computed(() =>
    this.text('USERS.filters.signUpRange')
  )

  protected patch(change: Partial<UsersFilters>): void {
    this.filters.set(clean({ ...this.filters(), ...change }))
  }

  protected onSearch(value: string): void {
    this.typed.set(value)
    this.patch({ q: value })
  }

  protected onRange(value: Date | Date[] | null | undefined): void {
    const dates = Array.isArray(value) ? value : value ? [value] : []
    this.range.set(dates.length > 0 ? dates : null)
    const [from, to] = dates
    if (from && to) {
      this.patch({ signedUpFrom: toDay(from), signedUpTo: toDay(to) })
    } else if (dates.length === 0) {
      this.patch({ signedUpFrom: undefined, signedUpTo: undefined })
    }
  }

  protected refreshMaxDate(): void {
    const today = toDate(todayInCairo())
    if (today.getTime() !== this.maxDate().getTime()) this.maxDate.set(today)
  }

  /**
   * `clearAll` goes out first: the owner resets everything in one step, so
   * the `filters` change that follows is a no-op for it (one table load).
   */
  protected onClearAll(): void {
    this.typed.set('')
    this.range.set(null)
    this.clearAll.emit()
    this.filters.set({})
  }
}
