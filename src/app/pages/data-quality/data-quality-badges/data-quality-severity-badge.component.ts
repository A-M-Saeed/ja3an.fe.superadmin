import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import type { DataQualitySeverity } from '../data-quality-api.types'
import { SEVERITY_STYLES } from '../data-quality.mappers'

/**
 * Severity of a check as a badge: colour, icon and text (colour is never the
 * only cue). `ok` is the passed state (a check with nothing flagged).
 */
@Component({
  selector: 'app-dq-severity-badge',
  imports: [TranslocoDirective],
  template: `
    <span *transloco="let t" [class]="'dq-sev dq-sev--' + tone()">
      <i [class]="icon()" aria-hidden="true"></i>
      {{
        state() === 'ok'
          ? t('DATA_QUALITY.ok')
          : t('DATA_QUALITY.severity.' + state())
      }}
    </span>
  `,
  styles: `
    .dq-sev {
      display: inline-flex;
      gap: 0.375rem;
      align-items: center;
      padding: 0.125rem 0.5rem;
      font-size: var(--fs-xs);
      font-weight: var(--fw-bold);
      white-space: nowrap;
      border-radius: 999px;
    }
    .dq-sev--danger {
      color: var(--danger-strong);
      background: color-mix(in srgb, var(--danger) 12%, transparent);
    }
    .dq-sev--warning {
      color: var(--gray-800);
      background: color-mix(in srgb, var(--warning) 22%, transparent);
    }
    .dq-sev--info {
      color: var(--gray-700);
      background: color-mix(in srgb, var(--info) 14%, transparent);
    }
    .dq-sev--ok {
      color: var(--success-strong);
      background: color-mix(in srgb, var(--success) 12%, transparent);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualitySeverityBadgeComponent {
  readonly state = input.required<DataQualitySeverity | 'ok'>()

  protected readonly tone = computed(() => {
    const s = this.state()
    return s === 'ok' ? 'ok' : SEVERITY_STYLES[s].tone
  })
  protected readonly icon = computed(() => {
    const s = this.state()
    return s === 'ok' ? 'pi pi-check-circle' : SEVERITY_STYLES[s].icon
  })
}
