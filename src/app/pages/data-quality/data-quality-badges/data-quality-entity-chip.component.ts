import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { DataQualityEntity } from '../data-quality-api.types'

/** Small neutral chip with the type of a check (what its rows are), as text. */
@Component({
  selector: 'app-dq-entity-chip',
  imports: [TranslocoDirective],
  template: `<span *transloco="let t" class="dq-chip">{{
    t('DATA_QUALITY.types.' + entity())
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
}
