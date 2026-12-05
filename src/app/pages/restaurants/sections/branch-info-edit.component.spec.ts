import { ComponentFixture } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import { makeBranch } from '../restaurants-testing'
import {
  buttonByText,
  makeFakeEdit,
  settle,
  setupForm,
  typeInto
} from './edit-form-testing'
import { BranchInfoEditComponent } from './branch-info-edit.component'

describe('BranchInfoEditComponent', () => {
  const api = { updateBranchInfo: jest.fn() }
  let edit: ReturnType<typeof makeFakeEdit>
  let fixture: ComponentFixture<BranchInfoEditComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const field = (f: string): HTMLInputElement =>
    el().querySelector<HTMLInputElement>(`#bi-b1-${f}`)!
  const save = (): HTMLButtonElement => buttonByText(el(), 'Save')

  async function setup(over = {}): Promise<void> {
    jest.clearAllMocks()
    edit = makeFakeEdit(api)
    fixture = await setupForm(BranchInfoEditComponent, edit, {
      branch: makeBranch(over)
    })
  }

  it('is prefilled with the current values and shows the read-only note', async () => {
    await setup()
    expect(field('nameAr').value).toBe('الفرع الرئيسي')
    expect(field('name').value).toBe('Main branch')
    expect(field('address').value).toBe('1 Nile St')
    expect(field('addressAr').value).toBe('شارع النيل')
    expect(field('phoneNumber').value).toBe('0100000000')
    expect(field('alternativePhoneNumber').value).toBe('')
    expect(el().textContent).toContain('cannot be changed')
    expect(save().disabled).toBe(true)
  })

  it('a branch with no name starts with empty name boxes', async () => {
    await setup({ nameAr: null, name: null })
    expect(field('nameAr').value).toBe('')
    expect(field('name').value).toBe('')
    expect(el().textContent).not.toContain('null')
    expect(el().querySelector('.field__error')).toBeNull()
  })

  it("a branch with no name: untouched empty names are sent as '' (the backend answers 400 on the name)", async () => {
    await setup({ nameAr: null, name: null })
    await typeInto(fixture, field('address'), 'New street 1')
    save().click()
    await settle(fixture)
    expect(api.updateBranchInfo).toHaveBeenCalledWith(
      'g1',
      'b1',
      expect.objectContaining({ nameAr: '', name: '' })
    )
  })

  it('validates changed fields only', async () => {
    await setup({ name: 'A' })
    expect(el().querySelector('.field__error')).toBeNull()
    await typeInto(fixture, field('name'), 'B')
    expect(el().textContent).toContain('2 to 100 characters')
    expect(save().disabled).toBe(true)
    await typeInto(fixture, field('name'), 'Bb')
    expect(el().querySelector('.field__error')).toBeNull()
    expect(save().disabled).toBe(false)
  })

  it('rejects a bad phone number and an over-long address', async () => {
    await setup()
    await typeInto(fixture, field('phoneNumber'), '12ab')
    expect(el().textContent).toContain('7 to 16 digits')
    await typeInto(fixture, field('phoneNumber'), '+201000000000')
    await typeInto(fixture, field('address'), 'x'.repeat(301))
    expect(el().textContent).toContain('up to 300 characters')
    expect(save().disabled).toBe(true)
  })

  it('marks the form dirty and saves the trimmed values with all four flags', async () => {
    await setup()
    await typeInto(fixture, field('name'), '  Renamed  ')
    expect(edit.markDirty).toHaveBeenCalled()
    save().click()
    await settle(fixture)
    expect(edit.save).toHaveBeenCalledWith(
      'branch:b1',
      'branch',
      expect.any(Function)
    )
    expect(api.updateBranchInfo).toHaveBeenCalledWith('g1', 'b1', {
      nameAr: 'الفرع الرئيسي',
      name: 'Renamed',
      addressAr: 'شارع النيل',
      address: '1 Nile St',
      phoneNumber: '0100000000',
      alternativePhoneNumber: null,
      isBusy: false
    })
  })

  it('discards the typed changes', async () => {
    await setup()
    await typeInto(fixture, field('name'), 'Other')
    buttonByText(el(), 'Discard').click()
    await settle(fixture)
    expect(field('name').value).toBe('Main branch')
    expect(edit.markPristine).toHaveBeenCalledWith('branch:b1')
  })

  it('keeps the typed text when the language is switched mid-edit', async () => {
    await setup()
    await typeInto(fixture, field('name'), 'Typed text')
    const transloco = fixture.debugElement.injector.get(TranslocoService)
    transloco.setActiveLang('ar')
    await settle(fixture)
    expect(field('name').value).toBe('Typed text')
  })

  it('has no add or delete branch control and no city field', async () => {
    await setup()
    expect(el().textContent).not.toMatch(/delete|add branch/i)
    expect(el().querySelector('#bi-b1-cityName')).toBeNull()
  })

  it('is clean again when the saved branch is the trimmed text', async () => {
    await setup()
    await typeInto(fixture, field('name'), 'Till ')
    expect(save().disabled).toBe(false)
    fixture.componentRef.setInput('branch', makeBranch({ name: 'Till' }))
    await settle(fixture)
    expect(save().disabled).toBe(true)
  })

  it('needs a + and 7 to 16 digits for a CHANGED phone, but saves an untouched one', async () => {
    await setup()
    await typeInto(fixture, field('phoneNumber'), '0123456789')
    expect(el().textContent).toContain('7 to 16 digits')
    expect(field('phoneNumber').getAttribute('aria-describedby')).toBe(
      'bi-b1-phoneNumber-err'
    )
    await typeInto(fixture, field('phoneNumber'), '0100000000')
    await typeInto(fixture, field('address'), '2 Nile St')
    expect(save().disabled).toBe(false)
  })

  it('lists the busy switch in the unsaved text', async () => {
    await setup()
    el().querySelector<HTMLInputElement>('#bi-b1-isBusy')!.click()
    await settle(fixture)
    const text = edit.markDirty.mock.calls.at(-1)![1].getText()
    expect(text).toContain('Busy: On')
    expect(text).not.toContain('Pickup disabled')
    expect(text).not.toContain('Delivery disabled')
  })

  it('has no checkbox for the three disabled switches (read-only above)', async () => {
    await setup()
    for (const f of [
      'isOnlineOrderingDisabled',
      'isPickupDisabled',
      'isDeliveryDisabled'
    ]) {
      expect(el().querySelector(`#bi-b1-${f}`)).toBeNull()
    }
    expect(el().querySelector('#bi-b1-isBusy')).not.toBeNull()
  })
})
