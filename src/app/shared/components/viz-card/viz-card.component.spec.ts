import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import type { ResourceStatus } from '@shared/models/resource'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { VizCardComponent } from './viz-card.component'

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VizCardComponent],
  template: `
    <app-viz-card
      title="Revenue over time"
      [status]="status()"
      [hasData]="hasData()"
      [isEmpty]="isEmpty()"
      errorCode="Network"
      (retry)="retries.set(retries() + 1)">
      <div class="chart">chart</div>
      <table vizTable>
        <caption>
          table
        </caption>
      </table>
    </app-viz-card>
  `
})
class HostComponent {
  status = signal<ResourceStatus>('ready')
  hasData = signal(true)
  isEmpty = signal(false)
  retries = signal(0)
}

describe('VizCardComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  const el = (): HTMLElement => fixture.nativeElement

  async function set(patch: {
    status?: ResourceStatus
    hasData?: boolean
    isEmpty?: boolean
  }): Promise<void> {
    const host = fixture.componentInstance
    if (patch.status) host.status.set(patch.status)
    if (patch.hasData !== undefined) host.hasData.set(patch.hasData)
    if (patch.isEmpty !== undefined) host.isEmpty.set(patch.isEmpty)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        HostComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    await set({})
  })

  it('names the card by its title and shows the chart plus a hidden table', () => {
    expect(el().querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      el().querySelector('h2')?.id
    )
    expect(el().querySelector('.chart')).not.toBeNull()
    expect(
      el().querySelector('.sa-visually-hidden table[vizTable]')
    ).not.toBeNull()
  })

  it('shows a loading placeholder instead of the chart on first load', async () => {
    await set({ status: 'loading', hasData: false })
    expect(el().querySelector('.chart')).toBeNull()
    expect(el().querySelector('[role="status"]')?.textContent).toContain(
      'Loading'
    )
  })

  it('shows the empty message', async () => {
    await set({ isEmpty: true })
    expect(el().querySelector('.chart')).toBeNull()
    expect(el().textContent).toContain('Nothing to show')
  })

  it('shows the error and emits retry', async () => {
    await set({ status: 'error', hasData: false })
    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Cannot reach the server'
    )
    el().querySelector<HTMLButtonElement>('button')!.click()
    expect(fixture.componentInstance.retries()).toBe(1)
  })
})
