import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')

describe('environment flags (file text)', () => {
  it('useMocks: true only in environment.ts', () => {
    expect(read('src/environments/environment.ts')).toMatch(/useMocks:\s*true/)
    expect(read('src/environments/environment.dev.ts')).toMatch(
      /useMocks:\s*false/
    )
    expect(read('src/environments/environment.dev.ts')).not.toMatch(
      /useMocks:\s*true/
    )
    expect(read('src/environments/environment.prod.ts')).toMatch(
      /useMocks:\s*false/
    )
    expect(read('src/environments/environment.prod.ts')).not.toMatch(
      /useMocks:\s*true/
    )
  })

  it('dev and production builds replace mock-registry.ts by the noop', () => {
    const angular = JSON.parse(read('angular.json'))
    const configs =
      angular.projects['ja3an-fe-superadmin'].architect.build.configurations
    for (const name of ['dev', 'production']) {
      expect(configs[name].fileReplacements).toContainEqual({
        replace: 'src/app/core/mocks/mock-registry.ts',
        with: 'src/app/core/mocks/mock-registry.noop.ts'
      })
    }
  })
})
