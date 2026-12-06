import { ComponentFixture } from '@angular/core/testing'
import { ConfirmService } from '@shared/services/confirm.service'
import { makeDevice } from '../restaurants-testing'
import {
  buttonByText,
  makeFakeEdit,
  settle,
  setupForm,
  typeInto
} from './edit-form-testing'
import { DeviceEditComponent } from './device-edit.component'

describe('DeviceEditComponent', () => {
  const api = { renameDevice: jest.fn(), deactivateDevice: jest.fn() }
  const confirm = { confirm: jest.fn() }
  let edit: ReturnType<typeof makeFakeEdit>
  let fixture: ComponentFixture<DeviceEditComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const name = (): HTMLInputElement =>
    el().querySelector<HTMLInputElement>('#dv-d1-name')!

  async function setup(over = {}): Promise<void> {
    jest.clearAllMocks()
    edit = makeFakeEdit(api)
    fixture = await setupForm(
      DeviceEditComponent,
      edit,
      { device: makeDevice(over) },
      [{ provide: ConfirmService, useValue: confirm }]
    )
  }

  it('is prefilled and has no token, IP or MAC', async () => {
    await setup()
    expect(name().value).toBe('Front POS')
    expect(el().textContent).not.toMatch(/token|\bIP\b|\bMAC\b/i)
  })

  it('a device with no name starts with an empty box and cannot be saved untouched', async () => {
    await setup({ name: null })
    expect(name().value).toBe('')
    expect(el().textContent).not.toContain('null')
    expect(buttonByText(el(), 'Save').disabled).toBe(true)
    await typeInto(fixture, name(), 'Till 2')
    expect(buttonByText(el(), 'Save').disabled).toBe(false)
  })

  it('renames with the trimmed name', async () => {
    await setup()
    await typeInto(fixture, name(), '  Back POS  ')
    buttonByText(el(), 'Save').click()
    await settle(fixture)
    expect(edit.save).toHaveBeenCalledWith(
      'device:d1',
      'device',
      expect.any(Function)
    )
    expect(api.renameDevice).toHaveBeenCalledWith('g1', 'd1', {
      name: 'Back POS'
    })
  })

  it('blocks an empty or over-long name', async () => {
    await setup()
    await typeInto(fixture, name(), '   ')
    expect(el().textContent).toContain('1 to 60 characters')
    expect(buttonByText(el(), 'Save').disabled).toBe(true)
    await typeInto(fixture, name(), 'x'.repeat(61))
    expect(buttonByText(el(), 'Save').disabled).toBe(true)
    await typeInto(fixture, name(), 'x'.repeat(60))
    expect(buttonByText(el(), 'Save').disabled).toBe(false)
  })

  it('asks for confirmation stating the consequences before deactivating', async () => {
    await setup()
    confirm.confirm.mockResolvedValue(true)
    buttonByText(el(), 'Deactivate').click()
    await settle(fixture)
    const opts = confirm.confirm.mock.calls[0][0]
    expect(opts.message).toBe('RESTAURANTS.edit.device.deactivateWarning')
    expect(opts.danger).toBe(true)
    expect(api.deactivateDevice).toHaveBeenCalledWith('g1', 'd1')
  })

  it('shows the warning text with sessions ending and a new activation code', async () => {
    const en = (await import('../../../../assets/i18n/en.json')).default
    const warning = en.RESTAURANTS.edit.device.deactivateWarning
    expect(warning).toContain('Sessions on this device end immediately')
    expect(warning).toContain('new activation code')
  })

  it('does nothing when the confirmation is declined', async () => {
    await setup()
    confirm.confirm.mockResolvedValue(false)
    buttonByText(el(), 'Deactivate').click()
    await settle(fixture)
    expect(api.deactivateDevice).not.toHaveBeenCalled()
  })

  it('shows an inactive device as inactive with no reactivation control', async () => {
    await setup({ isActive: false, deactivatedAt: '2026-06-01T09:00:00+02:00' })
    expect(el().textContent).toContain('This device is inactive.')
    expect(el().textContent).not.toContain('Deactivate')
    expect(el().textContent).not.toMatch(/reactivate|activate again/i)
  })

  it('is clean again when the saved name is the trimmed text', async () => {
    await setup()
    await typeInto(fixture, name(), 'Till ')
    expect(buttonByText(el(), 'Save').disabled).toBe(false)
    fixture.componentRef.setInput('device', makeDevice({ name: 'Till' }))
    await settle(fixture)
    expect(buttonByText(el(), 'Save').disabled).toBe(true)
  })

  it('links the name error to its input (aria-describedby)', async () => {
    await setup()
    await typeInto(fixture, name(), '   ')
    expect(name().getAttribute('aria-describedby')).toBe('dv-d1-name-err')
    expect(el().querySelector('#dv-d1-name-err')).not.toBeNull()
  })
})
