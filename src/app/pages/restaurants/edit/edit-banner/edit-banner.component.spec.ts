import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ServerClock } from '@core/time/server-clock.service'
import { render, setupComponent } from '../../restaurants-testing'
import { EditBannerComponent } from './edit-banner.component'

describe('EditBannerComponent', () => {
  let fixture: ComponentFixture<EditBannerComponent>
  let clock: ServerClock
  const el = (): HTMLElement => fixture.nativeElement
  const NOW = Date.parse('2026-01-10T12:00:00Z')

  beforeEach(async () => {
    fixture = await setupComponent(EditBannerComponent)
    clock = TestBed.inject(ServerClock)
    clock.sync(NOW)
  })

  it('shows number, restaurant, message and time remaining', async () => {
    await render(fixture, {
      number: 7,
      restaurantName: 'Pizza',
      message: '<b>fix</b> it',
      // 30 s of slack: the clock keeps running while the test renders
      expiresAt: new Date(NOW + 3 * 86_400_000 + 30_000).toISOString()
    })
    const t = el().textContent ?? ''
    expect(t).toContain('Request 7')
    expect(t).toContain('Pizza')
    expect(t).toContain('3 days left')
    // plain text, never HTML
    expect(el().querySelector('.eb__message b')).toBeNull()
    expect(el().querySelector('.eb__message')?.textContent).toContain(
      '<b>fix</b>'
    )
    expect(el().querySelector('.eb--urgent')).toBeNull()
  })

  it('is red under 1 day and follows the server clock', async () => {
    await render(fixture, {
      number: 1,
      expiresAt: new Date(NOW + 5 * 3_600_000).toISOString()
    })
    expect(el().querySelector('.eb--urgent')).not.toBeNull()
    expect(el().textContent).toContain('5 hours left')
    clock.sync(NOW + 4 * 3_600_000)
    fixture.detectChanges()
    expect(el().textContent).toContain('1 hour left')
  })

  it('collapses a long message until expanded', async () => {
    await render(fixture, { number: 1, message: 'x'.repeat(300) })
    const msg = el().querySelector('.eb__message') as HTMLElement
    expect(msg.classList).toContain('eb__message--collapsed')
    ;(el().querySelector('.eb__toggle') as HTMLElement).click()
    fixture.detectChanges()
    expect(msg.classList).not.toContain('eb__message--collapsed')
  })

  it('emits done and disables the button on request', async () => {
    await render(fixture, { number: 1 })
    const spy = jest.fn()
    fixture.componentInstance.done.subscribe(spy)
    ;(el().querySelector('button') as HTMLButtonElement).click()
    expect(spy).toHaveBeenCalledTimes(1)
    fixture.componentRef.setInput('doneDisabled', true)
    fixture.detectChanges()
    expect((el().querySelector('button') as HTMLButtonElement).disabled).toBe(
      true
    )
  })
})
