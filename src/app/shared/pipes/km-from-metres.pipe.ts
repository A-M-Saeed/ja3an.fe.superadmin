import { Pipe, PipeTransform, inject } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'

/** Latin digits in both languages, at most 2 decimals (8000 gives `8`). */
const FORMAT = new Intl.NumberFormat('en-US-u-nu-latn', {
  maximumFractionDigits: 2,
  numberingSystem: 'latn'
})

/** Metres per kilometre. A one-line change if the backend unit differs. */
const METRES_PER_KM = 1000

/**
 * Metres to kilometres: `8 km` (the word from `COMMON.km`, the raw `km` while
 * the language file is not loaded). Latin digits. The component wraps the
 * result in `<bdi dir="ltr">`.
 */
@Pipe({ name: 'kmFromMetres', pure: false })
export class KmFromMetresPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService)
  private readonly tick = injectTranslationTick()

  transform(metres: number | null | undefined): string {
    if (metres == null || !Number.isFinite(metres)) return ''
    this.tick()
    const word = translateIfLoaded(this.transloco, 'COMMON.km') ?? 'km'
    return `${FORMAT.format(metres / METRES_PER_KM)} ${word}`
  }
}
