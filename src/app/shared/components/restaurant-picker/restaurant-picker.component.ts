import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { AutoComplete, AutoCompleteModule } from 'primeng/autocomplete'
import { MultiSelectModule } from 'primeng/multiselect'
import { displayName } from '@core/restaurant-options/restaurant-name'
import type { RestaurantOption } from '@core/restaurant-options/restaurant-options-api.types'

export interface PickerItem {
  id: string
  label: string
  /** The name in the other language, so the filter matches both. */
  alt: string
  isActive: boolean
}

/**
 * Restaurant search and filter over ONE selected-ids model, so the two stay
 * synchronized by construction. No request is made here: the caller passes
 * the full list of the selected currency (`restaurants`, shown in the filter,
 * inactive ones labelled) and the client-side `suggestions` for the typed
 * query (`searchText`). Branch picks never appear in the search box.
 */
@Component({
  selector: 'app-restaurant-picker',
  imports: [
    AutoCompleteModule,
    FormsModule,
    MultiSelectModule,
    TranslocoDirective
  ],
  templateUrl: './restaurant-picker.component.html',
  styleUrl: './restaurant-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantPickerComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly injector = inject(Injector)
  private readonly search = viewChild(AutoComplete)

  readonly restaurants = input<readonly RestaurantOption[]>([])
  readonly suggestions = input<readonly RestaurantOption[]>([])
  /** The selected restaurant ids (`[(selectedIds)]`). */
  readonly selectedIds = model<string[]>([])
  /** Selection cap; the next pick is blocked and a message is announced. */
  readonly maxSelected = input(Number.POSITIVE_INFINITY)
  protected readonly limitHit = signal(false)
  /** The trimmed typed query (`[(searchText)]`). */
  readonly searchText = model('')

  /** The box content; follows `searchText` when the parent changes it. */
  protected readonly typed = signal('')

  constructor() {
    effect(() => {
      const text = this.searchText()
      if (text !== this.typed().trim()) this.typed.set(text)
    })
  }

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  private toItem(o: RestaurantOption): PickerItem {
    const lang = this.lang()
    return {
      id: o.id,
      label: displayName(o, lang, o.id),
      alt: (lang === 'ar' ? o.nameEn : o.nameAr)?.trim() ?? '',
      isActive: o.isActive
    }
  }

  private readonly texts = toSignal(
    this.transloco.selectTranslateObject('RESTAURANTS_REVENUE'),
    { initialValue: {} as Record<string, unknown> }
  )

  /** The filter's own text: "N selected", or its placeholder when empty. */
  protected readonly filterLabel = computed(() => {
    const texts = this.texts()
    const count = this.selectedIds().length
    const key = count > 0 ? 'selected' : 'filter'
    const text = String(texts[key] ?? key)
    return count > 0 ? text.replace('{0}', String(count)) : text
  })

  protected readonly items = computed(() =>
    this.restaurants().map((o) => this.toItem(o))
  )
  protected readonly suggestionItems = computed(() =>
    this.suggestions().map((o) => this.toItem(o))
  )
  protected readonly selectedItems = computed(() => {
    const byId = new Map(this.items().map((i) => [i.id, i]))
    return this.selectedIds().map(
      (id) => byId.get(id) ?? { id, label: id, alt: '', isActive: true }
    )
  })

  protected onTyped(value: unknown): void {
    if (typeof value !== 'string') return
    this.typed.set(value)
    this.searchText.set(value.trim())
  }

  /**
   * Suggestions are filtered on the client, so they are ready by the time the
   * component asked for them: clear its loading spinner once they are drawn.
   */
  protected onComplete(query: string): void {
    this.onTyped(query)
    afterNextRender(() => this.search()?.handleSuggestionsChange(), {
      injector: this.injector
    })
  }

  protected readonly limitMessage = computed(() => {
    const text = String(this.texts()['maxSelected'] ?? 'maxSelected')
    return text.replace('{0}', String(this.maxSelected()))
  })

  protected onPick(item: PickerItem): void {
    if (!this.selectedIds().includes(item.id)) {
      if (this.selectedIds().length >= this.maxSelected()) {
        this.limitHit.set(true)
      } else {
        this.limitHit.set(false)
        this.selectedIds.set([...this.selectedIds(), item.id])
      }
    }
    this.typed.set('')
    this.searchText.set('')
  }

  protected onFilter(ids: string[] | null): void {
    const next = [...(ids ?? [])]
    const max = this.maxSelected()
    if (next.length > max) {
      // Keep the current selection plus new picks up to the cap.
      const current = new Set(this.selectedIds())
      const kept = next.filter((id) => current.has(id))
      const added = next.filter((id) => !current.has(id))
      this.limitHit.set(true)
      this.selectedIds.set([...kept, ...added].slice(0, max))
      return
    }
    this.limitHit.set(false)
    this.selectedIds.set(next)
  }

  protected remove(id: string): void {
    this.limitHit.set(false)
    this.selectedIds.set(this.selectedIds().filter((x) => x !== id))
  }
}
