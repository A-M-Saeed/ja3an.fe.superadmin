// Build gate: fails when mock-only code leaks into a dev or production bundle.
// Usage: node scripts/verify-no-mocks.mjs <build output directory>
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * String markers carry the guarantee (they survive minification). The names
 * are a best-effort extra check: class names can be mangled by the minifier.
 * MOCK_EMAIL_DOMAIN is the email domain every mock user uses (mock auth data).
 */
const MARKERS = [
  'sa.mock.',
  'MOCK_LOGIN',
  'MOCK_ADMIN_SWITCH',
  'saMockClock',
  'saMockLog',
  '@mock.ja3an.test',
  'MockAdminSwitchComponent',
  'MockAdminService',
  'MOCK_ADMINS',
  'AUTH.mock',
  'offline-recaptcha',
  'mock-admin',
  'Sign in as'
]

/** Every text build file is scanned: scripts, i18n JSON, HTML, CSS, maps. */
const SCANNED_EXTENSIONS = [
  '.js',
  '.mjs',
  '.json',
  '.html',
  '.css',
  '.map',
  '.txt',
  '.webmanifest',
  '.svg'
]

function buildFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...buildFiles(full))
    else if (SCANNED_EXTENSIONS.some((ext) => name.endsWith(ext)))
      out.push(full)
  }
  return out
}

const dirArg = process.argv[2]
if (!dirArg) {
  console.error('verify-no-mocks: missing build output directory argument')
  process.exit(2)
}
const dir = resolve(dirArg)

let files
try {
  files = buildFiles(dir)
} catch (e) {
  console.error(`verify-no-mocks: cannot read ${dir}: ${e.message}`)
  process.exit(2)
}
if (!files.some((f) => f.endsWith('.js'))) {
  console.error(`verify-no-mocks: no .js files found in ${dir}`)
  process.exit(2)
}

let failed = false
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const marker of MARKERS) {
    if (text.includes(marker)) {
      console.error(`verify-no-mocks: marker "${marker}" found in ${file}`)
      failed = true
    }
  }
}

if (failed) process.exit(1)
console.log(
  `verify-no-mocks: ${files.length} files scanned in ${dirArg}, no mock markers`
)
