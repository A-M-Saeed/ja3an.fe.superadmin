import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked
} from '@angular/core'
import { VizFormat, formatViz } from '../viz-format'
import {
  VIZ_MOTION,
  easeOut,
  prefersReducedMotion,
  runFrames
} from '../viz-motion'

/**
 * A number that counts up from 0 to its value (600 ms ease-out, 100 ms after
 * its tile) whenever `play` changes. A new value with the same `play` (a
 * background refresh) is shown at once. Reduced motion: always at once.
 */
@Component({
  selector: 'app-count-up',
  template: `{{ text() }}`,
  styles: `
    :host {
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CountUpComponent {
  readonly value = input<number | null>(null)
  readonly format = input<VizFormat>('count')
  readonly currency = input('')
  /** Animation key: count again when it changes. */
  readonly play = input(0)
  /** Shown for a null value. */
  readonly empty = input('—')

  protected readonly text = signal('')
  private lastPlay: number | null = null
  private cancel: () => void = () => undefined

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel())
    effect(() => {
      const value = this.value()
      const format = this.format()
      const currency = this.currency()
      const play = this.play()
      const empty = this.empty()
      untracked(() => this.render(value, format, currency, play, empty))
    })
  }

  private render(
    value: number | null,
    format: VizFormat,
    currency: string,
    play: number,
    empty: string
  ): void {
    this.cancel()
    if (value === null || !Number.isFinite(value)) {
      this.text.set(empty)
      return
    }
    const animate =
      play !== this.lastPlay && play > 0 && !prefersReducedMotion()
    this.lastPlay = play
    if (!animate) {
      this.text.set(formatViz(value, format, currency))
      return
    }
    const total = VIZ_MOTION.countDelayMs + VIZ_MOTION.countMs
    this.text.set(formatViz(0, format, currency))
    this.cancel = runFrames(total, (elapsed) => {
      const t = (elapsed - VIZ_MOTION.countDelayMs) / VIZ_MOTION.countMs
      const current = elapsed >= total ? value : value * easeOut(t)
      this.text.set(formatViz(current, format, currency))
    })
  }
}
