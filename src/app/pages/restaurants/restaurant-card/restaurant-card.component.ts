import { ChangeDetectionStrategy, Component } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { RestaurantItemBase } from './restaurant-item.base'

/** One restaurant of the list as a card: links to its details page. */
@Component({
  selector: 'app-restaurant-card',
  imports: [RouterLink, TranslocoDirective],
  templateUrl: './restaurant-item.html',
  styleUrl: './restaurant-item.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantCardComponent extends RestaurantItemBase {
  protected readonly layout: 'card' | 'row' = 'card'
}
