import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  MAP_ADAPTER_FACTORY,
  POINT_MAP_ZOOM,
  type MapAdapter,
  type MapPoint,
  type MapZone
} from './map-adapter'

/**
 * The map surface: creates the adapter in its container and mirrors the
 * inputs onto it. Rendered inside the `@defer` block of `app-zones-map`, so
 * this file and the Leaflet adapter load as a lazy chunk. View-only.
 */
@Component({
  selector: 'app-zones-map-canvas',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <div
        #host
        class="canvas"
        dir="ltr"
        [attr.aria-busy]="adapter() ? null : 'true'"></div>
      @if (failed()) {
        <p class="canvas__error" role="alert">
          {{ t('RESTAURANTS.zonesMap.loadError') }}
        </p>
      }
    </ng-container>
  `,
  styles: `
    :host {
      display: block;
    }
    .canvas {
      block-size: 20rem;
      inline-size: 100%;
      border: 1px solid var(--line);
      border-radius: var(--radius-lg);
      overflow: hidden;
      background: var(--gray-100, #f3f3f3);
    }
    .canvas__error {
      margin: 0.5rem 0 0;
      font-size: var(--fs-sm);
      color: var(--danger, #b42318);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ZonesMapCanvasComponent {
  private readonly factory = inject(MAP_ADAPTER_FACTORY)
  private readonly destroyRef = inject(DestroyRef)
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host')

  readonly zones = input<readonly MapZone[]>([])
  readonly latitude = input<number | null>(null)
  readonly longitude = input<number | null>(null)

  protected readonly adapter = signal<MapAdapter | null>(null)
  protected readonly failed = signal(false)
  private destroyed = false

  constructor() {
    afterNextRender(() => {
      this.factory(this.host().nativeElement).then(
        (adapter) => {
          if (this.destroyed) adapter.destroy()
          else this.adapter.set(adapter)
        },
        () => this.failed.set(true)
      )
    })
    effect(() => {
      const adapter = this.adapter()
      if (!adapter) return
      const zones = this.zones()
      const lat = this.latitude()
      const lng = this.longitude()
      const point: MapPoint | null =
        lat === null || lng === null ? null : { latitude: lat, longitude: lng }
      adapter.drawPolygons(zones)
      adapter.setMarker(point)
      const drawn = zones.flatMap((z) => z.coordinates)
      if (drawn.length > 0) adapter.fitBounds(drawn)
      else if (point) adapter.setView(point, POINT_MAP_ZOOM)
      else adapter.setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM)
    })
    this.destroyRef.onDestroy(() => {
      this.destroyed = true
      this.adapter()?.destroy()
    })
  }
}
