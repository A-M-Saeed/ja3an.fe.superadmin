import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const root = join(process.cwd(), 'src/app')

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (name.endsWith('.ts')) out.push(full)
  }
  return out
}

const rel = (f: string): string => relative(root, f).replace(/\\/g, '/')

const REGISTRY = 'core/mocks/mock-registry.ts'
const NOOP = 'core/mocks/mock-registry.noop.ts'

/** Files allowed to import the mock registry (the header may not exist yet). */
const REGISTRY_IMPORTERS = new Set([
  'app.config.ts',
  'core/layout/header/header.component.ts',
  'core/auth/auth-api.ts',
  'core/notifications/notifications-api.ts',
  'core/notifications/notifications-realtime.ts',
  'core/lookups/lookups-api.ts',
  'core/restaurant-options/restaurant-options-api.ts',
  'pages/data-quality/data-quality-api.ts',
  'pages/restaurants-revenue/restaurants-revenue-api.ts',
  'pages/restaurants/edit/grant-edit-api.ts',
  'pages/restaurants/restaurants-api.ts',
  'pages/revenue/revenue-api.ts',
  'pages/support-requests/support-requests-api.ts',
  'pages/users/user-accounts-api.ts',
  'pages/users/users-api.ts'
])

const all = walk(root).map((f) => ({
  path: rel(f),
  text: readFileSync(f, 'utf8')
}))

const isSpec = (p: string): boolean => p.endsWith('.spec.ts')
const isMockTerritory = (p: string): boolean =>
  p.startsWith('core/mocks/') || p.split('/').includes('mock')
/** Production code: outside mock territory, plus both registry files. */
const production = all.filter(
  (f) =>
    !isSpec(f.path) &&
    (!isMockTerritory(f.path) || f.path === REGISTRY || f.path === NOOP)
)

/** Static import and re-export specifiers (dynamic `import()` is ignored). */
function staticSpecifiers(text: string): string[] {
  const out: string[] = []
  const re =
    /(?:^|\n)\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) out.push(m[1] ?? m[2])
  return out
}

/** App-relative path (no extension) of a specifier; aliases are mapped. */
function resolved(from: string, spec: string): string {
  if (spec.startsWith('.')) {
    return rel(resolve(dirname(join(root, from)), spec))
  }
  return spec.replace(/^@core\//, 'core/').replace(/^@app\//, '')
}

const isRegistry = (r: string): boolean =>
  /(^|\/)core\/mocks\/mock-registry$/.test(r)
/** The global switch token imports no mock code; production may read it. */
const isUseMocks = (r: string): boolean =>
  /(^|\/)core\/mocks\/use-mocks$/.test(r)
const isDev = (r: string): boolean => /(^|\/)core\/mocks\/dev(\/|$)/.test(r)
const isMockFolder = (r: string): boolean =>
  r.split('/').includes('mock') || r.split('/').includes('mocks')

describe('mock import boundary', () => {
  it('scans the app sources', () => {
    expect(production.length).toBeGreaterThan(10)
    expect(all.some((f) => f.path === REGISTRY)).toBe(true)
  })

  it('only the allow-listed files import the mock registry', () => {
    const offenders = production
      .filter((f) =>
        staticSpecifiers(f.text).some((s) => isRegistry(resolved(f.path, s)))
      )
      .map((f) => f.path)
      .filter((p) => !REGISTRY_IMPORTERS.has(p))
    expect(offenders).toEqual([])
  })

  it('no production file imports core/mocks/dev or a mock folder statically', () => {
    const offenders: string[] = []
    for (const f of production) {
      for (const s of staticSpecifiers(f.text)) {
        const r = resolved(f.path, s)
        if (isDev(r) || (isMockFolder(r) && !isRegistry(r) && !isUseMocks(r))) {
          offenders.push(`${f.path} -> ${s}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('no production file contains a mock marker', () => {
    const markers =
      /MOCK_ADMIN_SWITCH|MOCK_LOGIN|sa\.mock\.|saMockClock|saMockLog|@mock\.ja3an\.test|\bMockAdmin\w*|MOCK_ADMINS|offline-recaptcha|AUTH\.mock|mock-admin/
    // The real registry is replaced by the noop in dev and prod builds; it
    // names the switch component only in its dynamic import.
    const offenders = production
      .filter((f) => f.path !== REGISTRY)
      .filter((f) => markers.test(f.text))
      .map((f) => f.path)
    expect(offenders).toEqual([])
  })

  it('the noop registry exports exactly the names of the real registry', () => {
    const names = (text: string): string[] =>
      [
        ...text.matchAll(
          /export\s+(?:async\s+)?(?:function|const|class)\s+(\w+)/g
        )
      ]
        .map((m) => m[1])
        .sort()
    const get = (p: string): string => all.find((f) => f.path === p)?.text ?? ''
    expect(names(get(NOOP))).toEqual(names(get(REGISTRY)))
    expect(names(get(NOOP)).length).toBeGreaterThan(0)
  })
})
