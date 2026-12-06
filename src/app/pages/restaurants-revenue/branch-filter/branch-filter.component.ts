import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { MultiSelectModule } from 'primeng/multiselect'
import { displayName } from '@core/restaurant-options/restaurant-name'
import type { BranchOption } from '@core/restaurant-options/restaurant-options-api.types'

/**
 * Multi-select of the branches of the single selected restaurant
 * (`[(selectedIds)]`). The page renders it only while the store says the
 * branch filter applies.
 */
@Component({
  selector: 'app-branch-filter',
  imports: [FormsModule, MultiSelectModule, TranslocoDirective],
  template: `<ng-container *transloco="let t">
    <p-multiselect
      class="bf"
      appendTo="body"
      [style]="{ inlineSize: '100%' }"
      [options]="items()"
      optionLabel="label"
      optionValue="id"
      [filter]="true"
      [showToggleAll]="false"
      [loading]="loading()"
      [maxSelectedLabels]="0"
      [selectedItemsLabel]="t('RESTAURANTS_REVENUE.selected')"
      [placeholder]="t('RESTAURANTS_REVENUE.branchFilter')"
      [ariaLabel]="t('RESTAURANTS_REVENUE.branchFilter')"
      [emptyMessage]="t('RESTAURANTS_REVENUE.noResults')"
      [emptyFilterMessage]="t('RESTAURANTS_REVENUE.noResults')"
      [ngModel]="selectedIds()"
      (ngModelChange)="selectedIds.set($event ?? [])" />
  </ng-container>`,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchFilterComponent {
  private readonly transloco = inject(TranslocoService)

  readonly branches = input<readonly BranchOption[]>([])
  readonly loading = input(false)
  /** The picked branch ids (`[(selectedIds)]`). */
  readonly selectedIds = model<string[]>([])

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  protected readonly items = computed(() =>
    this.branches().map((b) => ({
      id: b.id,
      label: displayName(b, this.lang(), b.id)
    }))
  )
}
