import { TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { TranslocoService } from '@jsverse/transloco'
import { Select } from 'primeng/select'
import { makeBasics } from '../restaurants-testing'
import { BasicsEditComponent, validateBasics } from './basics-edit.component'
import {
  okResponse,
  saveBar,
  settle,
  setupEditForm,
  type EditHarness,
  type
} from './edit-forms-testing'

const OLD_CAFE = makeBasics({
  nameAr: null,
  nameEn: 'A',
  callCenterNumber: '19999',
  facebook: 'http://facebook.com/old',
  cuisine: 'mystery',
  priceRange: '$$'
})

describe('BasicsEditComponent', () => {
  let h: EditHarness<BasicsEditComponent>
  const el = (): HTMLElement => h.fixture.nativeElement

  async function setup(basics = makeBasics()): Promise<void> {
    h = await setupEditForm(BasicsEditComponent, { basics })
    h.api['updateBasics'].mockReturnValue(okResponse(basics))
  }

  it('is prefilled with the current basics and has no domain control', async () => {
    await setup()
    const v = (id: string): string =>
      el().querySelector<HTMLInputElement>(`#${id}`)!.value
    expect(v('be-nameEn')).toBe('Diner')
    expect(v('be-nameAr')).toBe('مطعم')
    expect(v('be-descriptionEn')).toBe('A diner')
    expect(v('be-callCenterNumber')).toBe('19999')
    expect(v('be-facebook')).toBe('http://facebook.com/diner')
    for (const s of ['instagram', 'x', 'youtube', 'snapchat', 'tiktok']) {
      expect(el().querySelector(`#be-${s}`)).not.toBeNull()
    }
    expect(el().querySelector('#be-domain, #be-subdomain')).toBeNull()
    expect(el().textContent).toContain(
      'Domain, subdomain and business type cannot be changed.'
    )
  })

  it('keeps Save disabled until something changed, then sends a full replace', async () => {
    await setup()
    expect(saveBar(el()).save.disabled).toBe(true)
    type(el(), '#be-descriptionEn', 'New text')
    await settle(h.fixture)
    expect(saveBar(el()).save.disabled).toBe(false)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(h.save.mock.calls[0].slice(0, 2)).toEqual(['basics', 'basics'])
    const body = h.api['updateBasics'].mock.calls[0][1]
    expect(body).toEqual({
      nameAr: 'مطعم',
      nameEn: 'Diner',
      descriptionAr: 'وصف',
      descriptionEn: 'New text',
      callCenterNumber: '19999',
      cuisine: 'italian',
      priceRange: '$$',
      socialLinks: {
        facebook: 'http://facebook.com/diner',
        instagram: 'insta_handle',
        x: null,
        youtube: null,
        snapchat: null,
        tiktok: null
      }
    })
    expect(body).not.toHaveProperty('domain')
    expect(body).not.toHaveProperty('subdomain')
    expect(body).not.toHaveProperty('businessType')
    expect(body).not.toHaveProperty('logoUrl')
  })

  it('saves untouched legacy values (short hotline, http link, 1-char name)', async () => {
    await setup(OLD_CAFE)
    type(el(), '#be-descriptionEn', 'Unrelated')
    await settle(h.fixture)
    expect(el().querySelector('.ef__error')).toBeNull()
    expect(saveBar(el()).save.disabled).toBe(false)
    saveBar(el()).save.click()
    await settle(h.fixture)
    const body = h.api['updateBasics'].mock.calls[0][1]
    expect(body.callCenterNumber).toBe('19999')
    expect(body.nameEn).toBe('A')
    expect(body.socialLinks.facebook).toBe('http://facebook.com/old')
  })

  it('rejects a CHANGED bad field and only that field', async () => {
    await setup(OLD_CAFE)
    type(el(), '#be-callCenterNumber', '+201000000000')
    await settle(h.fixture)
    const errors = el().querySelectorAll('.ef__error')
    expect(errors).toHaveLength(1)
    expect(errors[0].textContent).toContain(
      'The call center number must be digits only'
    )
    expect(saveBar(el()).save.disabled).toBe(true)
    type(el(), '#be-callCenterNumber', '201000000000')
    await settle(h.fixture)
    expect(el().querySelector('.ef__error')).toBeNull()
    expect(saveBar(el()).save.disabled).toBe(false)
  })

  it('keeps an unknown stored cuisine as an extra option and re-sends it', async () => {
    await setup(OLD_CAFE)
    const select = h.fixture.debugElement.queryAll(By.directive(Select))[0]
      .componentInstance as Select
    const options = select.options as { code: string; label: string }[]
    expect(options.map((o) => o.code)).toEqual(['italian', 'cafe', 'mystery'])
    expect(options[2].label).toBe('mystery')
    type(el(), '#be-instagram', 'https://instagram.com/x')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    expect(h.api['updateBasics'].mock.calls[0][1].cuisine).toBe('mystery')
  })

  it('shows the server field error inline', async () => {
    await setup()
    h.states['basics'].set({
      status: 'error',
      message: null,
      fieldErrors: { nameEn: 'The English name must be 2 to 100 characters.' }
    })
    await settle(h.fixture)
    expect(el().textContent).toContain(
      'The English name must be 2 to 100 characters.'
    )
  })

  it('registers typed text as unsaved work and Discard restores the values', async () => {
    await setup()
    type(el(), '#be-nameEn', 'Changed')
    await settle(h.fixture)
    expect(h.markDirty).toHaveBeenCalled()
    const [key, info] = h.markDirty.mock.calls.at(-1)!
    expect(key).toBe('basics')
    expect(info.label).toBe('Basic information')
    expect(info.getText()).toContain('Changed')
    saveBar(el()).reset.click()
    await settle(h.fixture)
    expect(el().querySelector<HTMLInputElement>('#be-nameEn')!.value).toBe(
      'Diner'
    )
    expect(h.markPristine).toHaveBeenLastCalledWith('basics')
  })

  it('keeps the typed text when the language is switched', async () => {
    await setup()
    type(el(), '#be-nameEn', 'Typed before switch')
    await settle(h.fixture)
    const transloco = TestBed.inject(TranslocoService)
    transloco.setActiveLang('ar')
    await new Promise((r) => setTimeout(r, 0))
    await settle(h.fixture)
    expect(el().querySelector<HTMLInputElement>('#be-nameEn')!.value).toBe(
      'Typed before switch'
    )
    expect(el().textContent).toContain('الاسم بالإنجليزية')
  })

  describe('validateBasics', () => {
    const base = {
      nameAr: 'مطعم',
      nameEn: 'Diner',
      descriptionAr: '',
      descriptionEn: '',
      callCenterNumber: '',
      cuisine: '',
      priceRange: '',
      facebook: '',
      instagram: '',
      x: '',
      youtube: '',
      snapchat: '',
      tiktok: ''
    }

    it('validates only changed fields', () => {
      const legacy = { ...base, nameEn: 'A', callCenterNumber: '19999' }
      expect(validateBasics(legacy, legacy)).toEqual({})
      expect(validateBasics({ ...legacy, nameEn: 'B' }, legacy)['nameEn']).toBe(
        'ERRORS.nameEn'
      )
    })

    it('applies the length, phone and https rules', () => {
      const errs = validateBasics(
        {
          ...base,
          nameEn: 'x'.repeat(101),
          descriptionEn: 'd'.repeat(1001),
          callCenterNumber: '+123',
          facebook: 'http://f.com',
          x: 'https://x.com/' + 'a'.repeat(300)
        },
        base
      )
      expect(Object.keys(errs).sort()).toEqual(
        ['callCenterNumber', 'descriptionEn', 'facebook', 'nameEn', 'x'].sort()
      )
    })

    it('call center is digits only, 1 to 15, or empty', () => {
      const rule = (v: string) =>
        validateBasics({ ...base, callCenterNumber: v }, base)[
          'callCenterNumber'
        ]
      expect(rule('1')).toBeUndefined()
      expect(rule('123456789012345')).toBeUndefined()
      expect(rule('')).toBeUndefined()
      expect(rule('1234567890123456')).toBe('ERRORS.callCenterNumber')
      expect(rule('+201000000000')).toBe('ERRORS.callCenterNumber')
      expect(rule('+123456')).toBe('ERRORS.callCenterNumber')
      expect(rule('12 34')).toBe('ERRORS.callCenterNumber')
    })

    it('needs at least one name when a name changed, and allows clearing links', () => {
      const none = { ...base, nameAr: '', nameEn: '' }
      expect(validateBasics(none, base)).toEqual({
        nameAr: 'ERRORS.nameAr',
        nameEn: 'ERRORS.nameEn'
      })
      expect(
        validateBasics({ ...base, nameEn: '' }, base)['nameEn']
      ).toBeUndefined()
      expect(
        validateBasics(
          { ...base, facebook: '' },
          { ...base, facebook: 'http://old' }
        )
      ).toEqual({})
    })
  })

  it('sends trimmed names, phone and links', async () => {
    await setup()
    type(el(), '#be-nameEn', '  Diner  ')
    type(el(), '#be-callCenterNumber', ' 201000000000 ')
    type(el(), '#be-facebook', ' https://facebook.com/d ')
    await settle(h.fixture)
    saveBar(el()).save.click()
    await settle(h.fixture)
    const body = h.api['updateBasics'].mock.calls[0][1]
    expect(body.nameEn).toBe('Diner')
    expect(body.callCenterNumber).toBe('201000000000')
    expect(body.socialLinks.facebook).toBe('https://facebook.com/d')
  })

  it('links an error to its input (aria-describedby)', async () => {
    await setup()
    type(el(), '#be-callCenterNumber', '+123')
    await settle(h.fixture)
    const input = el().querySelector('#be-callCenterNumber')!
    expect(input.getAttribute('aria-describedby')).toBe(
      'be-callCenterNumber-err'
    )
    expect(el().querySelector('#be-callCenterNumber-err')).not.toBeNull()
  })
})
