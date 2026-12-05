import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  viewChild
} from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import {
  hasEditingControl,
  makeDevice,
  render,
  setupComponent,
  text
} from '../restaurants-testing'
import {
  DevicesSectionComponent,
  type DeviceEditContext
} from './devices-section.component'

@Component({
  imports: [DevicesSectionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #edit let-device
      ><span class="edit-slot">edit {{ device.name }}</span></ng-template
    >
    <app-devices-section
      [devices]="devices"
      mode="edit"
      [deviceEditTemplate]="tpl()" />
  `
})
class HostComponent {
  readonly tpl = viewChild<TemplateRef<DeviceEditContext>>('edit')
  devices = [makeDevice()]
}

describe('DevicesSectionComponent', () => {
  let fixture: ComponentFixture<DevicesSectionComponent>
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    fixture = await setupComponent(DevicesSectionComponent)
  })

  it('shows a dash for a device with no name', async () => {
    await render(fixture, {
      devices: [makeDevice({ name: null }), makeDevice({ id: 'd2', name: ' ' })]
    })
    const names = Array.from(el().querySelectorAll('.devices__name')).map((n) =>
      n.textContent?.trim()
    )
    expect(names).toEqual(['—', '—'])
  })

  it('shows the raw value for an unknown app or device type', async () => {
    await render(fixture, {
      devices: [makeDevice({ appType: 'Tablet', deviceType: 'Watch' } as never)]
    })
    const t = text(el())
    expect(t).toContain('App type Tablet')
    expect(t).toContain('Device type Watch')
    expect(t).not.toContain('RESTAURANTS.')
  })

  it('shows every device field with text labels', async () => {
    await render(fixture, { devices: [makeDevice()] })
    const t = text(el())
    expect(t).toContain('Front POS')
    expect(t).toContain('App type POS')
    expect(t).toContain('Device type PC')
    expect(t).toContain('Model Dell 5')
    expect(t).toContain('Operating system Windows')
    expect(t).toContain('OS version 11')
    expect(t).toContain('App version 2.4.1')
    expect(t).toContain('Last seen 29/11/2026 10:05')
    expect(t).toContain('Active Active')
    expect(t).toContain('Activated 01/01/2026 08:00')
    expect(t).toContain('Deactivated Not available')
  })

  it('shows an inactive device as text with its deactivated time', async () => {
    await render(fixture, {
      devices: [
        makeDevice({
          name: 'Old KDS',
          appType: 'Kds',
          deviceType: 'Mobile',
          isActive: false,
          deactivatedAt: '2026-06-01T09:00:00+02:00'
        })
      ]
    })
    const t = text(el())
    expect(t).toContain('App type KDS')
    expect(t).toContain('Active Inactive')
    expect(t).toContain('Deactivated 01/06/2026 10:00')
  })

  it('shows Not available for missing values', async () => {
    await render(fixture, {
      devices: [
        makeDevice({ model: null, os: null, osVersion: null, lastSeenAt: null })
      ]
    })
    expect(text(el())).toContain('Model Not available')
    expect(text(el())).toContain('Last seen Not available')
  })

  it('shows its own empty state', async () => {
    await render(fixture, { devices: [] })
    expect(text(el())).toContain('This restaurant has no registered devices.')
  })

  it('renders no token, IP or MAC and no editing control in view mode', async () => {
    await render(fixture, { devices: [makeDevice()], mode: 'view' })
    expect(text(el())).not.toMatch(/token|\bIP\b|\bMAC\b/i)
    expect(hasEditingControl(el())).toBe(false)
  })

  it('renders the per-device edit slot in edit mode', async () => {
    TestBed.resetTestingModule()
    const host = await setupComponent(HostComponent)
    await render(host, {})
    expect(host.nativeElement.querySelector('.edit-slot')?.textContent).toBe(
      'edit Front POS'
    )
    // Every detail of view mode stays visible beside the edit slot.
    const t = text(host.nativeElement)
    expect(t).toContain('App type POS')
    expect(t).toContain('Device type PC')
    expect(t).toContain('Model Dell 5')
    expect(t).toContain('Last seen 29/11/2026 10:05')
    expect(t).toContain('Active Active')
    expect(t).toContain('Activated 01/01/2026 08:00')
    expect(t).toContain('Deactivated Not available')
  })
})
