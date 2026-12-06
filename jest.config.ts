import type { Config } from 'jest'
import { pathsToModuleNameMapper } from 'ts-jest'
import { compilerOptions } from './tsconfig.json'

const config: Config = {
  preset: 'jest-preset-angular',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  moduleNameMapper: {
    // No spec loads real Leaflet under jsdom.
    '^leaflet$': '<rootDir>/src/app/core/mocks/testing/leaflet.stub.ts',
    ...pathsToModuleNameMapper(compilerOptions.paths, {
      prefix: '<rootDir>/'
    })
  },
  transform: {
    '^.+\\.(ts|mjs|js|html)$': [
      'jest-preset-angular',
      {
        tsconfig: '<rootDir>/tsconfig.spec.json',
        stringifyContentPathRegex: '\\.(html|svg)$'
      }
    ]
  },
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/dist/'],
  // Ignore node_modules except .mjs files and the @jsverse package (ESM).
  transformIgnorePatterns: ['node_modules/?!(.*\\.mjs$|@jsverse)'],
  collectCoverageFrom: ['src/app/**/*.ts', '!src/app/**/*.spec.ts']
}

export default config
