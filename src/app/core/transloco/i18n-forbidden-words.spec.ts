import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'

// FR-017: the portal never labels revenue as profit, in any language.
// Arabic equivalents: the root of "profit" and its plural forms, also when
// they sit inside a longer word.
const FORBIDDEN = /profit|ربح|أرباح|ارباح/i

/** Every key path and every string value of the tree. */
function texts(node: unknown, path = ''): { where: string; text: string }[] {
  if (node !== null && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) => {
      const here = path ? `${path}.${key}` : key
      return [{ where: `key ${here}`, text: key }, ...texts(value, here)]
    })
  }
  return [{ where: `value ${path}`, text: String(node) }]
}

describe('i18n forbidden words', () => {
  it.each([
    ['ar.json', ar],
    ['en.json', en]
  ])('has no "profit" or Arabic equivalent in %s', (_name, json) => {
    const hits = texts(json)
      .filter(({ text }) => FORBIDDEN.test(text))
      .map(({ where }) => where)
    expect(hits).toEqual([])
  })

  it('detects the forbidden words', () => {
    for (const word of ['Profit', 'profits', 'ربح', 'الأرباح', 'ارباح']) {
      expect(FORBIDDEN.test(word)).toBe(true)
    }
  })
})
