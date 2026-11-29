import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { SkeletonModule } from 'primeng/skeleton'
import type { MapZone } from './map-adapter'
import { ZonesMapCanvasComponent } from './zones-map-canvas.component'

/**
 * Read-only delivery zones and branch point (FR-037): main areas as polygons
 * with excluded areas as holes, plus the branch marker. No drawing, vertex
 * editing or zone controls. The map itself sits in an `@defer` block, so
 * Leaflet is a lazy chunk. A text list of the zones is the alternative.
 */
@Component({
  selector: 'app-zones-map',
  imports: [TranslocoDirective, SkeletonModule, ZonesMapCanvasComponent],
  templateUrl: './zones-map.component.html',
  styleUrl: './zones-map.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ZonesMapComponent {
  readonly zones = input<readonly MapZone[]>([])
  readonly latitude = input<number | null>(null)
  readonly longitude = input<number | null>(null)
  /** Overrides the default accessible name of the region. */
  readonly label = input<string | null>(null)

  protected readonly hasZones = computed(() => this.zones().length > 0)
  protected readonly hasLocation = computed(
    () => this.latitude() !== null && this.longitude() !== null
  )
  protected readonly showMap = computed(
    () => this.hasZones() || this.hasLocation()
  )
}
