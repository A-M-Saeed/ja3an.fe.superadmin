import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import { DataQualityCardComponent } from './data-quality-card/data-quality-card.component'
import { DataQualityStore } from './data-quality.store'

/** Data quality of the payments ledger, for a period (own page). */
@Component({
  selector: 'app-data-quality-page',
  imports: [
    DataQualityCardComponent,
    PeriodFilterComponent,
    TranslocoDirective
  ],
  templateUrl: './data-quality.page.html',
  styleUrl: './data-quality.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityPageComponent {
  protected readonly store = inject(DataQualityStore)
}
