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
import { TranslocoService } from '@jsverse/transloco'
import { SelectModule } from 'primeng/select'
import { normalizeCurrency } from '@shared/models/currency'

/** Currencies offered until the caller passes its own list. */
const DEFAULT_CURRENCIES: readonly string[] = ['EGP']

/**
 * Currency choice (`[(currency)]`, default `EGP`). The caller builds the list
 * from the distinct currencies of the restaurant options; codes are
 * normalised (`^[A-Z]{3}$`, upper-case) and labelled with the full name
 * `COMMON.currencyName.<code>`, then `COMMON.currency.<code>`, then the code.
 */
@Component({
  selector: 'app-currency-select',
  imports: [FormsModule, SelectModule],
  template: `<p-select
    class="cs"
    appendTo="body"
    [style]="{ inlineSize: '100%' }"
    [options]="options()"
    optionLabel="label"
    optionValue="value"
    [ariaLabel]="ariaLabel() ?? undefined"
    [ngModel]="currency()"
    (ngModelChange)="currency.set($event)" />`,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurrencySelectComponent {
  private readonly transloco = inject(TranslocoService)

  readonly currency = model<string>('EGP')
  /** Real codes only: null, undefined and blank entries are skipped. */
  readonly currencies =
    input<readonly (string | null | undefined)[]>(DEFAULT_CURRENCIES)
  /** The accessible name of the select (the visible "Currency" label). */
  readonly ariaLabel = input<string | null>(null)

  private readonly names = toSignal(
    this.transloco.selectTranslateObject('COMMON.currencyName'),
    { initialValue: {} as Record<string, unknown> }
  )
  private readonly labels = toSignal(
    this.transloco.selectTranslateObject('COMMON.currency'),
    { initialValue: {} as Record<string, unknown> }
  )

  protected readonly options = computed(() => {
    const names = this.names()
    const labels = this.labels()
    const codes = new Set<string>()
    for (const raw of this.currencies()) {
      if (raw == null || !raw.trim()) continue
      codes.add(normalizeCurrency(raw))
    }
    return [...codes].map((value) => {
      const name = names[value]
      const short = labels[value]
      const label =
        typeof name === 'string'
          ? name
          : typeof short === 'string'
            ? short
            : value
      return { value, label }
    })
  })
}
