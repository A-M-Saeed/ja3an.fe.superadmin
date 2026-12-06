import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'

// Every literal dotted key used in the app source must exist in both files.
// Dynamic keys (template strings or concatenation) are not checked here.
const APP_DIR = join(__dirname, '..', '..')
const KEY = /(['"`])([A-Z][A-Z0-9_]*(?:\.[A-Za-z0-9_]+)+)\1/g

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return sources(full)
    const isSource = /\.(ts|html)$/.test(name) && !/\.spec\.ts$/.test(name)
    return isSource ? [full] : []
  })
}

function has(tree: unknown, key: string): boolean {
  let node = tree as Record<string, unknown> | string | undefined
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return false
    node = (node as Record<string, unknown>)[part] as typeof node
    if (node === undefined) return false
  }
  // A string leaf, or an object used as a prefix for a dynamic key.
  return typeof node === 'string' || typeof node === 'object'
}

describe('i18n keys used in source', () => {
  const used = new Map<string, string>()
  for (const file of sources(APP_DIR)) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(KEY)) {
      if (!used.has(match[2])) used.set(match[2], file)
    }
  }

  it('finds literal keys to check', () => {
    expect(used.size).toBeGreaterThan(50)
  })

  it.each([
    ['ar.json', ar],
    ['en.json', en]
  ])('every literal key exists in %s', (_name, json) => {
    const namespaces = new Set(Object.keys(json))
    const missing = [...used]
      .filter(([key]) => namespaces.has(key.split('.')[0]))
      .filter(([key]) => !has(json, key))
      .map(([key, file]) => `${key} (${file})`)
    expect(missing).toEqual([])
  })
})
