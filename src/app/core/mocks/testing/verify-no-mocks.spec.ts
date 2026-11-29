import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const root = process.cwd()
const fixtures = join(
  root,
  'src/app/core/mocks/testing/fixtures/verify-no-mocks'
)

function runGate(dir: string) {
  return spawnSync(
    process.execPath,
    [join(root, 'scripts/verify-no-mocks.mjs'), dir],
    { encoding: 'utf8' }
  )
}

describe('verify-no-mocks gate', () => {
  it('exits 0 on a clean directory', () => {
    const r = runGate(join(fixtures, 'clean'))
    expect(r.status).toBe(0)
  })

  it('fails on a string marker and names the file and marker', () => {
    const r = runGate(join(fixtures, 'dirty'))
    expect(r.status).not.toBe(0)
    expect(r.stderr).toContain('sa.mock.')
    expect(r.stderr).toContain('main.js')
  })

  it('fails on mock names and names the file and each marker', () => {
    const r = runGate(join(fixtures, 'dirty-names'))
    expect(r.status).not.toBe(0)
    expect(r.stderr).toContain('MockAdminService')
    expect(r.stderr).toContain('saMockLog')
    expect(r.stderr).toContain('main.js')
  })

  it.each([
    ['dirty-i18n', 'AUTH.mock', 'en.json'],
    ['dirty-i18n', 'Sign in as', 'en.json'],
    ['dirty-html', 'offline-recaptcha', 'index.html'],
    ['dirty-css', 'mock-admin', 'styles.css']
  ])('scans non-js files: %s flags %s in %s', (dir, marker, file) => {
    const r = runGate(join(fixtures, dir))
    expect(r.status).not.toBe(0)
    expect(r.stderr).toContain(marker)
    expect(r.stderr).toContain(file)
  })
})
