import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { STORAGE_KEYS } from './storage-keys'

// Lightweight static guard (FE-T285): the portal never touches forbidden data
// and never logs to the console.
const APP_DIR = join(__dirname, '..', '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return sources(full)
    const isSource = /\.(ts|html)$/.test(name) && !/\.spec\.ts$/.test(name)
    return isSource ? [full] : []
  })
}

const FILES = sources(APP_DIR).map((file) => ({
  name: relative(APP_DIR, file),
  // Comments may name what is excluded; only code and templates count.
  text: readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}))

function offenders(pattern: RegExp): string[] {
  return FILES.filter(({ text }) => pattern.test(text)).map(({ name }) => name)
}

describe('forbidden data audit', () => {
  it('has no field for credentials, KYC, device tokens, IP/MAC, scripts, PIN or national id', () => {
    const forbidden =
      /\b(kyc|deviceToken|device_token|fcmToken|ipAddress|macAddress|networkInfo|scriptContent|nationalId|national_id|pinCode|lastLogin|last_login|usageTime|providerCredentials?|paymentPayload|rawPayment)\b/i
    expect(offenders(forbidden)).toEqual([])
  })

  it('has no customer phone field (only restaurant contact fields exist)', () => {
    const customerPhone =
      /\b(customerPhone|customerMobile|userPhone|userMobile)\b/i
    expect(offenders(customerPhone)).toEqual([])
  })

  it('the owner details, platform staff and user accounts code has no phone or contact field (FR-040)', () => {
    const contact = /phone|mobile|whatsapp|callCenter|nationalId/i
    const scoped = FILES.filter(({ name }) => {
      const n = name.replace(/\\/g, '/')
      return (
        n.startsWith('pages/platform-staff/') ||
        n.startsWith('pages/users/owner-details/') ||
        /pages\/users\/(mock\/)?user-accounts/.test(n) ||
        n.startsWith('pages/users/password-reset')
      )
    })
    expect(scoped.length).toBeGreaterThan(5)
    expect(
      scoped.filter(({ text }) => contact.test(text)).map(({ name }) => name)
    ).toEqual([])
  })

  it('never calls console.*', () => {
    expect(offenders(/\bconsole\.(log|debug|info|warn|error|trace)\b/)).toEqual(
      []
    )
  })

  it('keeps every localStorage key under the sa_ prefix', () => {
    for (const value of Object.values(STORAGE_KEYS)) {
      expect(value.startsWith('sa_')).toBe(true)
    }
    const literal =
      /(?:localStorage|sessionStorage)\.\w+Item\(\s*['"`]([^'"`]+)['"`]/g
    const keys = FILES.flatMap(({ text }) =>
      [...text.matchAll(literal)].map((m) => m[1])
    )
    expect(keys.filter((k) => !k.startsWith('sa_'))).toEqual([])
  })
})
