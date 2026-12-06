import { makeBasics, makeSettings } from '../restaurants-testing'
import {
  OrderingSettingsEditComponent,
  validateOrdering
} from './ordering-settings-edit.component'
import {
  okResponse,
  saveBar,
  settle,
  setupEditForm,
  type,
  type EditHarness
} from './edit-forms-testing'

const ordering = (over: object = {}) =>
  makeBasics({
    orderingSettings: {
      offersDelivery: true,
      offersPickup: true,
      paymentTiming: 'PayLater',
      payFirstHoldMinutes: 30,
      ...over
    }
  })

function toggle(el: HTMLElement, id: string): void {
  el.querySelector<HTMLInputElement>(`#${id}`)!.click()
}

describe('OrderingSettingsEditComponent', () => {
  let h: EditHarness<OrderingSettingsEditComponent>
  const el = (): HTMLElement => h.fixture.nativeElement

  async function setup(
    basics = ordering(),
    settings = makeSettings()
  ): Promise<void> {
    h = await setupEditForm(OrderingSettingsEditComponent, {
      basics,
      settings
    })
    h.api['updateOrderingSettings'].mockReturnValue(
      okResponse(basics.orderingSettings)
    )
  }

  it('is prefilled and saves the four values with confirmMenuOnly false', async () => {
    await setup()
    expect(el().querySelector<HTMLInputElement>('#os-hold')!.value).toBe('30')
    type(el(), '#os-hold', '60')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(h.save.mock.calls[0].slice(0, 2)).toEqual([
      'ordering',
      'orderingSettings'
    ])
    expect(h.api['updateOrderingSettings'].mock.calls[0][1]).toEqual({
      offersDelivery: true,
      offersPickup: true,
      paymentTiming: 'PayLater',
      payFirstHoldMinutes: 60,
      confirmMenuOnly: false
    })
    expect(h.confirm).not.toHaveBeenCalled()
  })

  it('asks the menu-only question when both channels are off and sends confirmMenuOnly', async () => {
    await setup()
    toggle(el(), 'os-offersDelivery')
    toggle(el(), 'os-offersPickup')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(h.confirm).toHaveBeenCalledTimes(1)
    expect(h.confirm.mock.calls[0][0].header).toBe(
      'RESTAURANTS.edit.ordering.menuOnlyTitle'
    )
    expect(h.api['updateOrderingSettings'].mock.calls[0][1]).toMatchObject({
      offersDelivery: false,
      offersPickup: false,
      confirmMenuOnly: true
    })
  })

  it('does not save when the menu-only question is declined', async () => {
    await setup()
    h.confirm.mockResolvedValue(false)
    toggle(el(), 'os-offersDelivery')
    toggle(el(), 'os-offersPickup')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(h.api['updateOrderingSettings']).not.toHaveBeenCalled()
  })

  it('rejects hold minutes outside 5..240', async () => {
    await setup()
    for (const bad of ['4', '241', '']) {
      type(el(), '#os-hold', bad)
      await settle(h.fixture)
      expect(el().textContent).toContain('between 5 and 240')
      expect(saveBar(el()).save.disabled).toBe(true)
    }
    type(el(), '#os-hold', '240')
    await settle(h.fixture)
    expect(saveBar(el()).save.disabled).toBe(false)
  })

  it('blocks switching to Pay first while online payment is off', async () => {
    await setup(ordering(), makeSettings({ enableOnlinePayment: false }))
    // The select overlay is not rendered: drive the form control directly.
    const cmp = h.fixture.componentInstance as unknown as {
      form: { controls: { paymentTiming: { setValue(v: string): void } } }
    }
    cmp.form.controls.paymentTiming.setValue('PayFirst')
    await settle(h.fixture)
    expect(el().textContent).toContain(
      'Pay first needs online payment to be on.'
    )
    expect(saveBar(el()).save.disabled).toBe(true)
  })

  it('allows an unchanged legacy Pay first with online payment off', async () => {
    await setup(
      ordering({ paymentTiming: 'PayFirst' }),
      makeSettings({ enableOnlinePayment: false })
    )
    type(el(), '#os-hold', '50')
    await settle(h.fixture)
    expect(el().textContent).not.toContain('needs online payment')
    expect(saveBar(el()).save.disabled).toBe(false)
  })

  it('shows the server field error inline', async () => {
    await setup()
    h.states['ordering'].set({
      status: 'error',
      message: null,
      fieldErrors: { payFirstHoldMinutes: 'Hold minutes must be 5..240.' }
    })
    await settle(h.fixture)
    expect(el().textContent).toContain('Hold minutes must be 5..240.')
  })

  describe('validateOrdering', () => {
    const base = {
      offersDelivery: true,
      offersPickup: true,
      paymentTiming: 'PayLater' as const,
      payFirstHoldMinutes: 30
    }
    it('needs hold minutes 5..240 on every save, the timing rule only when changed', () => {
      expect(
        validateOrdering({ ...base, payFirstHoldMinutes: 1 }, base, true)
      ).toEqual({ payFirstHoldMinutes: 'ERRORS.payFirstHoldMinutes' })
      const legacy = { ...base, payFirstHoldMinutes: 1 }
      expect(validateOrdering(legacy, legacy, true)).toEqual({
        payFirstHoldMinutes: 'ERRORS.payFirstHoldMinutes'
      })
      expect(
        validateOrdering({ ...base, payFirstHoldMinutes: null }, base, true)
      ).toEqual({ payFirstHoldMinutes: 'ERRORS.payFirstHoldMinutes' })
      expect(
        validateOrdering({ ...base, payFirstHoldMinutes: 30.5 }, base, true)
      ).toEqual({ payFirstHoldMinutes: 'ERRORS.payFirstHoldMinutes' })
      expect(validateOrdering(base, base, true)).toEqual({})
      expect(
        validateOrdering({ ...base, paymentTiming: 'PayFirst' }, base, false)
      ).toEqual({
        paymentTiming: 'RESTAURANTS.edit.ordering.payFirstNeedsOnline'
      })
      expect(
        validateOrdering({ ...base, paymentTiming: 'PayFirst' }, base, true)
      ).toEqual({})
    })
  })

  it('a stored null hold time shows empty and blocks saving until a number is typed, never sending null', async () => {
    const basics = ordering()
    const stored = basics.orderingSettings as { payFirstHoldMinutes: unknown }
    stored.payFirstHoldMinutes = null
    await setup(basics)
    expect(el().querySelector<HTMLInputElement>('#os-hold')!.value).toBe('')
    toggle(el(), 'os-offersPickup')
    await settle(h.fixture)
    expect(el().querySelector('.ef__error')).not.toBeNull()
    expect(saveBar(el()).save.disabled).toBe(true)
    type(el(), '#os-hold', '45')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(
      h.api['updateOrderingSettings'].mock.calls[0][1].payFirstHoldMinutes
    ).toBe(45)
  })

  it('links the hold-minutes error to its input (aria-describedby)', async () => {
    await setup()
    type(el(), '#os-hold', '1')
    await settle(h.fixture)
    expect(
      el().querySelector('#os-hold')!.getAttribute('aria-describedby')
    ).toBe('os-hold-err')
    expect(el().querySelector('#os-hold-err')).not.toBeNull()
  })
})
