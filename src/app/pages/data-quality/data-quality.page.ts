import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal
} from '@angular/core'
import { TranslocoDirective } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { TooltipModule } from 'primeng/tooltip'
import { AppDatePipe } from '@shared/pipes/app-date.pipe'
import { DataQualityAboutDialogComponent } from './data-quality-about-dialog/data-quality-about-dialog.component'
import { DataQualityCardComponent } from './data-quality-card/data-quality-card.component'
import { DataQualityStore } from './data-quality.store'

/**
 * Data quality of the platform: payments, payment sessions and add-on
 * purchases. The page has no period (the store sends the last 30 days).
 */
@Component({
  selector: 'app-data-quality-page',
  imports: [
    AppDatePipe,
    ButtonModule,
    DataQualityAboutDialogComponent,
    DataQualityCardComponent,
    TooltipModule,
    TranslocoDirective
  ],
  templateUrl: './data-quality.page.html',
  styleUrl: './data-quality.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityPageComponent {
  protected readonly store = inject(DataQualityStore)
  protected readonly aboutOpen = signal(false)
  private aboutTrigger: HTMLElement | null = null

  protected openAbout(event: Event): void {
    this.aboutTrigger = event.currentTarget as HTMLElement
    this.aboutOpen.set(true)
  }

  /** The dialog is gone: focus goes back to the "?" button. */
  protected returnFocus(): void {
    this.aboutTrigger?.focus()
    this.aboutTrigger = null
  }
}
