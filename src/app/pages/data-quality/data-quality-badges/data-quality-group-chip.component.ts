import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { DataQualityTableGroup } from '../data-quality.mappers'

/** Small neutral chip with the group of a check (financial and integrity, or operations), as text. */
@Component({
  selector: 'app-dq-group-chip',
  imports: [TranslocoDirective],
  template: `<span *transloco="let t" class="dq-chip dq-chip--group">{{
    t('DATA_QUALITY.groups.' + group())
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

    .dq-chip--group {
      background: color-mix(in srgb, var(--primary) 8%, var(--surface));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityGroupChipComponent {
  readonly group = input.required<DataQualityTableGroup>()
}
