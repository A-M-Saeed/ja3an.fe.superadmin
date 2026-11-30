import { By } from '@angular/platform-browser'
import { Select } from 'primeng/select'
import { makeBasics, makeSettings } from '../restaurants-testing'
import {
  SETTINGS_CURRENCIES,
  SettingsEditComponent,
  validateSettings
} from './settings-edit.component'
import {
  okResponse,
  saveBar,
  settle,
  setupEditForm,
  type EditHarness
} from './edit-forms-testing'

const payFirst = makeBasics({
  orderingSettings: {
    offersDelivery: true,
    offersPickup: true,
    paymentTiming: 'PayFirst',
    payFirstHoldMinutes: 30
  }
})

const payLater = makeBasics({
  orderingSettings: {
    offersDelivery: true,
    offersPickup: true,
    paymentTiming: 'PayLater',
    payFirstHoldMinutes: 30
  }
})

function toggle(el: HTMLElement, id: string): void {
  el.querySelector<HTMLInputElement>(`#${id}`)!.click()
}

describe('SettingsEditComponent', () => {
  let h: EditHarness<SettingsEditComponent>
  const el = (): HTMLElement => h.fixture.nativeElement
  const select = (): Select =>
    h.fixture.debugElement.query(By.directive(Select)).componentInstance

  async function setup(
    settings = makeSettings(),
    basics = makeBasics()
  ): Promise<void> {
    h = await setupEditForm(SettingsEditComponent, { settings, basics })
    h.api['updateSettings'].mockReturnValue(okResponse(settings))
  }

  it('offers EGP, USD and SAR and the switches, with the tax rate as text', async () => {
    await setup()
    expect(select().options).toEqual([...SETTINGS_CURRENCIES])
    for (const id of ['se-tax', 'se-online', 'se-cash', 'se-construction']) {
      expect(el().querySelector(`#${id}`)).not.toBeNull()
    }
    expect(el().textContent).toContain('The tax rate is fixed at 14%.')
    expect(el().querySelector('input[type="number"]')).toBeNull()
  })

  it('saves through settings and never sends the tax rate', async () => {
    await setup()
    toggle(el(), 'se-cash')
    toggle(el(), 'se-tax')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(h.save.mock.calls[0].slice(0, 2)).toEqual(['settings', 'settings'])
    const body = h.api['updateSettings'].mock.calls[0][1]
    expect(body).toEqual({
      currency: 'EGP',
      enableTax: false,
      enableOnlinePayment: true,
      enableCashOnDelivery: true,
      restaurantUnderConstruction: true
    })
    expect(body).not.toHaveProperty('taxRatePercent')
  })

  it('blocks turning online payment off while the timing is Pay first', async () => {
    await setup(makeSettings(), payFirst)
    toggle(el(), 'se-online')
    await settle(h.fixture)
    expect(el().textContent).toContain(
      'Online payment cannot be turned off while payment timing is Pay first.'
    )
    expect(saveBar(el()).save.disabled).toBe(true)
    toggle(el(), 'se-online')
    await settle(h.fixture)
    expect(el().textContent).not.toContain('cannot be turned off')
  })

  it('lets online payment go off when the timing is Pay later', async () => {
    await setup(makeSettings(), payLater)
    toggle(el(), 'se-online')
    await settle(h.fixture)
    expect(saveBar(el()).save.disabled).toBe(false)
  })

  it('keeps an unknown stored currency selectable', async () => {
    await setup(makeSettings({ currency: 'AED' }))
    expect(select().options).toEqual(['EGP', 'USD', 'SAR', 'AED'])
  })

  it('registers typed changes as unsaved work', async () => {
    await setup()
    toggle(el(), 'se-cash')
    await settle(h.fixture)
    const [key, info] = h.markDirty.mock.calls.at(-1)!
    expect(key).toBe('settings')
    expect(info.getText()).toContain('enableCashOnDelivery: true')
    saveBar(el()).reset.click()
    await settle(h.fixture)
    expect(h.markPristine).toHaveBeenLastCalledWith('settings')
  })

  it('validateSettings blocks only the on-to-off switch under Pay first', () => {
    const v = {
      currency: 'EGP',
      enableTax: true,
      enableOnlinePayment: false,
      enableCashOnDelivery: false,
      restaurantUnderConstruction: false
    }
    const was = { ...v, enableOnlinePayment: true }
    expect(validateSettings(v, was, 'PayFirst')).toBe(
      'RESTAURANTS.edit.settings.payFirstBlocksOnlineOff'
    )
    expect(validateSettings(v, v, 'PayFirst')).toBeNull()
    expect(validateSettings(v, was, 'PayLater')).toBeNull()
  })

  it('shows the online-payment error with an id for aria-describedby', async () => {
    await setup(makeSettings(), payFirst)
    toggle(el(), 'se-online')
    await settle(h.fixture)
    expect(el().querySelector('#se-online-err')).not.toBeNull()
  })
})
