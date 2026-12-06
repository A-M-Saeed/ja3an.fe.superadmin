import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'

const ARABIC_CHARS = /[؀-ۿ]/

/** Walks the whole tree and returns every leaf as `a.b.c` -> value. */
function flatten(node: unknown, prefix = ''): Map<string, unknown> {
  const leaves = new Map<string, unknown>()
  if (node !== null && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${key}` : key
      for (const [leafPath, leaf] of flatten(value, path)) {
        leaves.set(leafPath, leaf)
      }
    }
  } else {
    leaves.set(prefix, node)
  }
  return leaves
}

describe('i18n parity (ar / en)', () => {
  const arLeaves = flatten(ar)
  const enLeaves = flatten(en)

  it('has every key of en.json in ar.json', () => {
    const missing = [...enLeaves.keys()].filter((k) => !arLeaves.has(k))
    expect(missing).toEqual([])
  })

  it('has every key of ar.json in en.json', () => {
    const missing = [...arLeaves.keys()].filter((k) => !enLeaves.has(k))
    expect(missing).toEqual([])
  })

  it('has only non-empty string values', () => {
    for (const leaves of [arLeaves, enLeaves]) {
      const bad = [...leaves].filter(
        ([, v]) => typeof v !== 'string' || v.trim() === ''
      )
      expect(bad).toEqual([])
    }
  })

  it('contains Arabic characters in every Arabic value', () => {
    const latinOnly = [...arLeaves]
      .filter(([, v]) => !ARABIC_CHARS.test(String(v)))
      .map(([k]) => k)
    expect(latinOnly).toEqual([])
  })

  it('ships no mock namespace or mock sign-in text', () => {
    for (const json of [ar, en]) {
      const auth = (json as unknown as Record<string, Record<string, unknown>>)[
        'AUTH'
      ]
      expect(auth['mock']).toBeUndefined()
      expect(JSON.stringify(json)).not.toMatch(/mock|Sign in as/i)
    }
  })
})
