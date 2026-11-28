#!/usr/bin/env node
/**
 * Stamps the release version into src/environments/app-version.ts before a
 * release build.
 *
 *   npm run release:version 1.352   # MAJOR.BUILD, what the Dockerfile does in CI
 *   npm run release:version dev     # back to the development version
 *
 * The Docker build runs this; locally you only need it to reproduce a release
 * build. Never commit a stamped value: git keeps `dev`.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const FILE = new URL('../src/environments/app-version.ts', import.meta.url)
// No trailing semicolon: the repo's Prettier config (semi: false) strips it.
const DECLARATION = /export const APP_VERSION = '[^']*'/
// MAJOR.BUILD: two plain non-negative integers, no leading zeros, no "v" prefix.
const RELEASE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/

const version = process.argv[2] ?? ''
if (version !== 'dev' && !RELEASE.test(version)) {
  console.error(
    `Invalid app version "${version}". Expected MAJOR.BUILD (e.g. 1.352) or "dev".`
  )
  process.exit(1)
}

const source = readFileSync(FILE, 'utf8')
if (!DECLARATION.test(source)) {
  console.error(`Cannot find the APP_VERSION declaration in ${FILE.pathname}.`)
  process.exit(1)
}
writeFileSync(
  FILE,
  source.replace(DECLARATION, `export const APP_VERSION = '${version}'`)
)
console.log(`App version: ${version}`)
