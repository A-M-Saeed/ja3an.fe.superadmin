import { ComponentFixture } from '@angular/core/testing'
import { makeBranch } from '../restaurants-testing'
import {
  buttonByText,
  makeFakeEdit,
  settle,
  setupForm,
  typeInto
} from './edit-form-testing'
import { DeliveryEditComponent, parseDecimal } from './delivery-edit.component'

describe('DeliveryEditComponent', () => {
  const api = { updateBranchDelivery: jest.fn() }
  let edit: ReturnType<typeof makeFakeEdit>
  let fixture: ComponentFixture<DeliveryEditComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const fee = (): HTMLInputElement =>
    el().querySelector<HTMLInputElement>('#dl-b1-fee')!
  const distance = (): HTMLInputElement =>
    el().querySelector<HTMLInputElement>('#dl-b1-distance')!
  const toggle = (): HTMLInputElement =>
    el().querySelector<HTMLInputElement>('#dl-b1-on')!
  const save = (): HTMLButtonElement => buttonByText(el(), 'Save')

  async function setup(currency = 'SAR'): Promise<void> {
    jest.clearAllMocks()
    edit = makeFakeEdit(api)
    fixture = await setupForm(DeliveryEditComponent, edit, {
      branch: makeBranch(),
      currency
    })
  }

  it('prefills the fee and shows the distance in km', async () => {
    await setup()
    expect(toggle().checked).toBe(true)
    expect(fee().value).toBe('15')
    expect(distance().value).toBe('8')
  })

  it('previews the fee with the money pipe and the restaurant currency', async () => {
    await setup('SAR')
    expect(el().textContent).toContain('15.00 SAR')
    expect(el().textContent).toContain('Amount in SAR')
    await typeInto(fixture, fee(), '22.5')
    expect(el().textContent).toContain('22.50 SAR')
  })

  it('sends the distance in metres and the typed fee', async () => {
    await setup()
    await typeInto(fixture, distance(), '2.5')
    expect(el().textContent).toContain('2.5 km')
    save().click()
    await settle(fixture)
    expect(edit.save).toHaveBeenCalledWith(
      'branch:b1:delivery',
      'branch',
      expect.any(Function)
    )
    expect(api.updateBranchDelivery).toHaveBeenCalledWith('g1', 'b1', {
      enableDeliveryAmountService: true,
      deliveryServiceAmount: 15,
      maximumDeliveryDistance: 2500
    })
  })

  it('needs an amount above 0 on every save while the fee is on, even untouched', async () => {
    jest.clearAllMocks()
    edit = makeFakeEdit(api)
    fixture = await setupForm(DeliveryEditComponent, edit, {
      branch: makeBranch({
        delivery: {
          enableDeliveryAmountService: true,
          deliveryServiceAmount: 0,
          maximumDeliveryDistance: 8000
        }
      }),
      currency: 'SAR'
    })
    expect(el().querySelector('.field__error')).not.toBeNull()
    await typeInto(fixture, distance(), '9')
    expect(save().disabled).toBe(true)
    toggle().click()
    await settle(fixture)
    expect(el().querySelector('.field__error')).toBeNull()
  })

  it('sends 0 when the fee is turned off', async () => {
    await setup()
    toggle().click()
    await settle(fixture)
    expect(fee().disabled).toBe(true)
    save().click()
    await settle(fixture)
    expect(api.updateBranchDelivery).toHaveBeenCalledWith('g1', 'b1', {
      enableDeliveryAmountService: false,
      deliveryServiceAmount: 0,
      maximumDeliveryDistance: 8000
    })
  })

  it('requires a fee greater than 0 while the fee is on, and a positive distance', async () => {
    await setup()
    await typeInto(fixture, fee(), '0')
    expect(el().textContent).toContain('fee greater than 0')
    expect(save().disabled).toBe(true)
    await typeInto(fixture, fee(), '5')
    await typeInto(fixture, distance(), '0')
    expect(el().textContent).toContain('distance greater than 0')
    expect(save().disabled).toBe(true)
    await typeInto(fixture, distance(), 'abc')
    expect(save().disabled).toBe(true)
  })

  it('parses Latin and Arabic-Indic decimals', () => {
    expect(parseDecimal('12.5')).toBe(12.5)
    expect(parseDecimal('١٢,٥')).toBe(12.5)
    expect(parseDecimal('-1')).toBeNull()
    expect(parseDecimal('')).toBeNull()
  })

  it('is clean again when the saved branch differs only in number format', async () => {
    await setup()
    await typeInto(fixture, fee(), '25.50')
    await typeInto(fixture, distance(), '8,5')
    expect(save().disabled).toBe(false)
    const saved = makeBranch()
    saved.delivery = {
      enableDeliveryAmountService: true,
      deliveryServiceAmount: 25.5,
      maximumDeliveryDistance: 8500
    }
    fixture.componentRef.setInput('branch', saved)
    await settle(fixture)
    expect(save().disabled).toBe(true)
  })

  it('lists the fee flag in the unsaved text', async () => {
    await setup()
    toggle().click()
    await settle(fixture)
    const info = edit.markDirty.mock.calls.at(-1)![1]
    expect(info.getText()).toContain('Charge a delivery fee: Off')
  })

  it('links the amount error to its input (aria-describedby)', async () => {
    await setup()
    await typeInto(fixture, fee(), '0')
    expect(fee().getAttribute('aria-describedby')).toBe('dl-b1-fee-err')
    expect(el().querySelector('#dl-b1-fee-err')).not.toBeNull()
  })
})
