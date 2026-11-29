import { ChangeDetectionStrategy, Component } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { RestaurantItemBase } from '../restaurant-card/restaurant-item.base'

/** One restaurant of the list as a row: links to its details page. */
@Component({
  selector: 'app-restaurant-row',
  imports: [RouterLink, TranslocoDirective],
  templateUrl: '../restaurant-card/restaurant-item.html',
  styleUrl: '../restaurant-card/restaurant-item.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantRowComponent extends RestaurantItemBase {
  protected readonly layout: 'card' | 'row' = 'row'
}
