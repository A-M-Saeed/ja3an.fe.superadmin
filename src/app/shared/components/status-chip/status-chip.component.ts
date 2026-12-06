import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'

export type SupportStatus = 'New' | 'InProgress' | 'Done' | 'Expired'

type ChipTone = 'gray' | 'yellow' | 'green' | 'red' | 'expired'

const TONE_LABEL: Record<ChipTone, string> = {
  gray: 'SUPPORT.status.new',
  yellow: 'SUPPORT.status.inProgress',
  green: 'SUPPORT.status.done',
  red: 'SUPPORT.status.expiringSoon',
  expired: 'SUPPORT.status.expired'
}

/**
 * A support request status. Always a coloured chip with a text label, so
 * colour is never the only cue. `urgent` (under 1 day left) turns New and In
 * progress red with the label "Expiring soon"; Done and Expired ignore it.
 */
@Component({
  selector: 'app-status-chip',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <span class="chip" [class]="'chip chip--' + tone()">
        <span class="chip__dot" aria-hidden="true"></span>
        {{ t(labelKey()) }}
      </span>
    </ng-container>
  `,
  styleUrl: './status-chip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatusChipComponent {
  readonly status = input.required<SupportStatus>()
  readonly urgent = input(false)

  protected readonly tone = computed<ChipTone>(() => {
    switch (this.status()) {
      case 'Done':
        return 'green'
      case 'Expired':
        return 'expired'
      case 'InProgress':
        return this.urgent() ? 'red' : 'yellow'
      default:
        return this.urgent() ? 'red' : 'gray'
    }
  })
  protected readonly labelKey = computed(() => TONE_LABEL[this.tone()])
}
