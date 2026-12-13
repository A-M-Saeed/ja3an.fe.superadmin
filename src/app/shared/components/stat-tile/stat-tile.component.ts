import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { SkeletonModule } from 'primeng/skeleton'
import type { ResourceStatus } from '@shared/models/resource'
import { CompactNumberPipe } from '@shared/pipes/compact-number.pipe'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import { resolveErrorKey } from '../error-key'

let nextId = 0

/**
 * A headline figure: label, value, optional hint, skeleton while loading and
 * an error with Retry. A number with `currency` is formatted by `money`
 * (`1,234.50 EGP`), a number alone by `compactNumber`, a string as given.
 */
@Component({
  selector: 'app-stat-tile',
  imports: [
    ButtonModule,
    CompactNumberPipe,
    MoneyPipe,
    SkeletonModule,
    TranslocoDirective
  ],
  templateUrl: './stat-tile.component.html',
  styleUrl: './stat-tile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatTileComponent {
  private readonly transloco = inject(TranslocoService)

  readonly label = input.required<string>()
  readonly value = input<number | string | null>(null)
  readonly currency = input<string | null>(null)
  /**
   * Direction of the value. Numbers stay `ltr`; pass `auto` for a sentence
   * such as "4 of 5" that must follow the text language (RTL in Arabic).
   */
  readonly valueDir = input<'ltr' | 'auto'>('ltr')
  readonly hint = input<string | null>(null)
  readonly status = input<ResourceStatus>('ready')
  readonly errorCode = input<string | null>(null)

  readonly retry = output<void>()

  protected readonly labelId = `sa-stat-tile-${nextId++}`
  protected readonly hasValue = computed(() => this.value() !== null)
  protected readonly isNumber = computed(() => typeof this.value() === 'number')
  protected readonly showSkeleton = computed(
    () =>
      !this.hasValue() && this.status() !== 'error' && this.status() !== 'ready'
  )
  protected readonly reloading = computed(
    () => this.status() === 'loading' && this.hasValue()
  )
  protected readonly failed = computed(() => this.status() === 'error')
  protected readonly errorKey = computed(() =>
    resolveErrorKey(this.transloco, this.errorCode())
  )
}
