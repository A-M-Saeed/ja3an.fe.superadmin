import {
  buildLabelMap,
  buildOptions,
  itemLabel,
  labelOf
} from './lookup-labels'
import { LookupItem } from './lookups-api.types'

const ITEMS: LookupItem[] = [
  { code: 'EGYPTIAN', nameAr: 'مصري', nameEn: 'Egyptian' },
  { code: 'LEBANESE', nameAr: 'لبناني', nameEn: 'Lebanese' },
  { code: 'ONLY_EN', nameAr: '', nameEn: 'Only English' }
]

describe('lookup-labels', () => {
  it('uses the current language first', () => {
    expect(itemLabel(ITEMS[0], 'ar')).toBe('مصري')
    expect(itemLabel(ITEMS[0], 'en')).toBe('Egyptian')
  })

  it('falls back to the other language, then to the code', () => {
    expect(itemLabel(ITEMS[2], 'ar')).toBe('Only English')
    expect(itemLabel({ code: 'X', nameAr: ' ', nameEn: '' }, 'en')).toBe('X')
  })

  it('builds a code-to-label map', () => {
    const map = buildLabelMap(ITEMS, 'en')
    expect(map.get('LEBANESE')).toBe('Lebanese')
    expect(map.size).toBe(3)
    expect(buildLabelMap(null, 'en').size).toBe(0)
  })

  it('shows the RAW CODE for an unknown code and empty for no code', () => {
    expect(labelOf(ITEMS, 'MARTIAN', 'ar')).toBe('MARTIAN')
    expect(labelOf(null, 'MARTIAN', 'ar')).toBe('MARTIAN')
    expect(labelOf(ITEMS, null, 'ar')).toBe('')
    expect(labelOf(ITEMS, undefined, 'ar')).toBe('')
    expect(labelOf(ITEMS, '', 'ar')).toBe('')
  })

  it('keeps list order in options', () => {
    expect(buildOptions(ITEMS, 'en').map((o) => o.code)).toEqual([
      'EGYPTIAN',
      'LEBANESE',
      'ONLY_EN'
    ])
  })

  it('adds an unknown stored code as an extra raw-labelled option', () => {
    const o = buildOptions(ITEMS, 'en', 'MARTIAN')
    expect(o).toHaveLength(4)
    expect(o[3]).toEqual({ code: 'MARTIAN', label: 'MARTIAN' })
  })

  it('does not duplicate a known stored code and ignores an empty one', () => {
    expect(buildOptions(ITEMS, 'en', 'EGYPTIAN')).toHaveLength(3)
    expect(buildOptions(ITEMS, 'en', null)).toHaveLength(3)
    expect(buildOptions(ITEMS, 'en', '')).toHaveLength(3)
  })
})
