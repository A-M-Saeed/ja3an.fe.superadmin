import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { StatTileComponent } from '@shared/components/stat-tile/stat-tile.component'
import type { Resource } from '@shared/models/resource'
import type { RevenueSummary } from '../revenue-api.types'

/**
 * The five revenue figures. Each is a tile that loads and fails with the one
 * summary request; amounts use the currency the server answered with. There is
 * no refund and no net income tile.
 */
@Component({
  selector: 'app-revenue-figures',
  imports: [StatTileComponent, TranslocoDirective],
  templateUrl: './revenue-figures.component.html',
  styleUrl: './revenue-figures.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RevenueFiguresComponent {
  readonly summary = input.required<Resource<RevenueSummary>>()
  readonly retry = output<void>()

  protected readonly data = computed(() => this.summary().data)
}
