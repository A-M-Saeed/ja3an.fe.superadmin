import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import type { ResourceStatus } from '@shared/models/resource'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { ListStateComponent, listStateView } from './list-state.component'

describe('ListStateComponent', () => {
  let fixture: ComponentFixture<ListStateComponent>
  const host = (): HTMLElement => fixture.nativeElement

  async function render(inputs: Record<string, unknown>): Promise<void> {
    for (const [k, v] of Object.entries(inputs)) {
      fixture.componentRef.setInput(k, v)
    }
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ListStateComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(ListStateComponent)
  })

  it('picks the view from status, data and emptiness', () => {
    const view = (s: ResourceStatus, d: boolean, e: boolean) =>
      listStateView(s, d, e)
    expect(view('idle', false, false)).toBe('skeleton')
    expect(view('loading', false, false)).toBe('skeleton')
    expect(view('error', false, false)).toBe('error')
    expect(view('ready', true, true)).toBe('empty')
    expect(view('ready', true, false)).toBe('content')
    expect(view('loading', true, false)).toBe('content')
    expect(view('error', true, false)).toBe('content')
  })

  it('shows a labelled loading status on the first load', async () => {
    await render({ status: 'loading' })
    const status = host().querySelector('[role="status"]')
    expect(status?.textContent).toContain('Loading')
    expect(host().querySelectorAll('p-skeleton').length).toBe(3)
  })

  it('shows the error text and emits retry', async () => {
    await render({ status: 'error', errorCode: 'Network' })
    expect(host().querySelector('[role="alert"]')?.textContent).toContain(
      'Cannot reach the server'
    )
    const spy = jest.fn()
    fixture.componentInstance.retry.subscribe(spy)
    host().querySelector<HTMLButtonElement>('button')!.click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('falls back to the generic error for an unknown code', async () => {
    await render({ status: 'error', errorCode: 'Nope.Nothing' })
    expect(host().textContent).toContain('Something went wrong')
  })

  it('shows the empty text', async () => {
    await render({ status: 'ready', hasData: true, isEmpty: true })
    expect(host().textContent).toContain('Nothing to show')
    await render({ emptyText: 'No restaurants' })
    expect(host().textContent).toContain('No restaurants')
  })

  it('keeps data dimmed while reloading and flags a failed reload', async () => {
    await render({ status: 'loading', hasData: true })
    const content = host().querySelector('.ls__content')!
    expect(content.classList).toContain('ls__content--reloading')
    expect(content.getAttribute('aria-busy')).toBe('true')
    await render({ status: 'error', hasData: true, errorCode: 'Server' })
    expect(host().querySelector('.ls__content')).not.toBeNull()
    expect(host().querySelector('[role="alert"]')).not.toBeNull()
  })
})
