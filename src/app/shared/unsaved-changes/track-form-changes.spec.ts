import { TestBed } from '@angular/core/testing'
import { FormControl, FormGroup } from '@angular/forms'
import { serialiseFormValue, trackFormChanges } from './track-form-changes'

describe('trackFormChanges', () => {
  const make = () => {
    const form = new FormGroup({
      name: new FormControl('a'),
      note: new FormControl({ value: 'n', disabled: true })
    })
    const tracker = TestBed.runInInjectionContext(() => trackFormChanges(form))
    return { form, tracker }
  }

  it('compares serialised values, not the dirty flag', () => {
    const { form, tracker } = make()
    expect(tracker.changed()).toBe(false)
    form.controls.name.setValue('b')
    form.markAsDirty()
    expect(tracker.changed()).toBe(true)
    form.controls.name.setValue('a')
    expect(form.dirty).toBe(true)
    expect(tracker.changed()).toBe(false)
  })

  it('is not hidden by markAsPristine', () => {
    const { form, tracker } = make()
    form.controls.name.setValue('b')
    form.markAsPristine()
    expect(tracker.changed()).toBe(true)
  })

  it('includes disabled controls', () => {
    const { form, tracker } = make()
    form.controls.note.setValue('m')
    expect(tracker.changed()).toBe(true)
  })

  it('markClean takes the current or the given value as baseline', () => {
    const { form, tracker } = make()
    form.controls.name.setValue('b')
    tracker.markClean()
    expect(tracker.changed()).toBe(false)
    form.controls.name.setValue('c')
    expect(tracker.changed()).toBe(true)
    tracker.markClean({ name: 'c', note: 'n' })
    expect(tracker.changed()).toBe(false)
  })

  it('serialises key order and dates stably', () => {
    expect(serialiseFormValue({ b: 1, a: undefined })).toBe(
      serialiseFormValue({ a: null, b: 1 })
    )
    expect(serialiseFormValue(new Date(0))).toBe('"1970-01-01T00:00:00.000Z"')
  })
})
