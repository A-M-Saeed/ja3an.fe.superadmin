import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { DataQualityEntity } from '../data-quality-api.types'
import { isKnownEntity } from '../data-quality.mappers'

/** Small neutral chip with the type of a check (what its rows are), as text. An unknown type shows a neutral label. */
@Component({
  selector: 'app-dq-entity-chip',
  imports: [TranslocoDirective],
  template: `<span *transloco="let t" class="dq-chip">{{
    t('DATA_QUALITY.types.' + typeKey())
  }}</span>`,
  styles: `
    .dq-chip {
      display: inline-block;
      padding: 0.0625rem 0.5rem;
      font-size: var(--fs-xs);
      font-weight: var(--fw-bold);
      white-space: nowrap;
      color: var(--gray-700);
      background: var(--gray-100);
      border: 1px solid var(--line);
      border-radius: 999px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityEntityChipComponent {
  readonly entity = input.required<DataQualityEntity>()

  /** An entity this build does not know gets the neutral `unknown` label. */
  protected readonly typeKey = computed(() =>
    isKnownEntity(this.entity()) ? this.entity() : 'unknown'
  )
}
