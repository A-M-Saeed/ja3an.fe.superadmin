/**
 * Release version of this build (MAJOR.BUILD, e.g. `1.352`).
 *
 * Git always keeps `dev`. The Docker build stamps the CI value in with
 * `npm run release:version <version>` before `ng build`: never commit a stamped value.
 */
export const APP_VERSION = 'dev'
