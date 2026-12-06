import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  inject,
  input
} from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ZonesMapComponent } from '@shared/components/zones-map/zones-map.component'
import { KmFromMetresPipe } from '@shared/pipes/km-from-metres.pipe'
import { MoneyPipe } from '@shared/pipes/money.pipe'
import type { Branch } from '../restaurant-details.types'
import {
  branchDisplayName,
  deliveryFeeShown,
  localizedName,
  NAME_DASH,
  localizedNameOrDash
} from '../restaurants.mappers'
import { WorkingHoursViewComponent } from './working-hours-view.component'

/** Context of the per-branch edit template (`$implicit` is the branch). */
export interface BranchEditContext {
  $implicit: Branch
}

/**
 * The branches of a restaurant. `mode="view"` is read-only. In `mode="edit"`
 * each branch keeps ALL its read-only details and renders `branchEditTemplate`
 * (the P6 forms) below them.
 */
@Component({
  selector: 'app-branches-section',
  imports: [
    KmFromMetresPipe,
    MoneyPipe,
    NgTemplateOutlet,
    TranslocoDirective,
    WorkingHoursViewComponent,
    ZonesMapComponent
  ],
  templateUrl: './branches-section.component.html',
  styleUrls: ['./section-common.scss', './branches-section.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchesSectionComponent {
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })

  readonly branches = input<readonly Branch[] | null>(null)
  /** The restaurant currency (`Settings.currency`) for the delivery fee. */
  readonly currency = input<string | null>(null)
  readonly mode = input<'view' | 'edit'>('view')
  /** Per-branch edit slot (edit mode only). */
  readonly branchEditTemplate = input<TemplateRef<BranchEditContext> | null>(
    null
  )

  protected name(branch: Branch): string {
    return branchDisplayName(branch, this.lang()) || NAME_DASH
  }

  protected address(branch: Branch): string {
    return localizedName(branch.addressAr, branch.address, this.lang())
  }

  protected place(
    ar: string | null | undefined,
    en: string | null | undefined
  ): string {
    return localizedNameOrDash(ar, en, this.lang())
  }

  protected fee(branch: Branch): number {
    return deliveryFeeShown(branch.delivery)
  }

  protected flags(branch: Branch): { key: string; on: boolean }[] {
    return [
      { key: 'onlineOrderingDisabled', on: branch.isOnlineOrderingDisabled },
      { key: 'pickupDisabled', on: branch.isPickupDisabled },
      { key: 'deliveryDisabled', on: branch.isDeliveryDisabled },
      { key: 'busy', on: branch.isBusy }
    ]
  }
}
