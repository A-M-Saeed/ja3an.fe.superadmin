# ja3an.fe.superadmin

Super-admin portal for the Ja3an restaurant platform: the web app platform operators use to manage the platform as a whole (as opposed to `ja3an.fe.admin`, which restaurant owners and staff use). Angular 20, standalone, zoneless, PrimeNG 20 (Aura), Transloco (Arabic default, English), RTL first.

This repository is currently a scaffold: tooling, theme, i18n, environments and an empty route table. Auth, layout and pages arrive through Spec Kit specs under `specs/`.

## Requirements

- Node 22 (`.nvmrc`; `engines` allows `^22.12.0 || ^24.0.0`)
- npm

## Run

```bash
npm install
npm start        # http://localhost:4300
```

`npm start` serves the `development` configuration with the local environment (`src/environments/environment.ts`).

## Environments and `useMocks`

| File                  | Used by                         | `useMocks` |
| --------------------- | ------------------------------- | ---------- |
| `environment.ts`      | `ng serve`, `development` build | `true`     |
| `environment.dev.ts`  | `npm run build:dev`             | `false`    |
| `environment.prod.ts` | `npm run build` (production)    | `false`    |

Keys: `production`, `APIUrl`, `wsUrl`, `reCaptchaSiteKey`, `useMocks`.

`useMocks` decides whether each feature's API token resolves to its mock service or to the real HTTP service (see "Mock pattern" in `AGENTS.md`). With `true`, the UI runs without a backend.

The production environment reads `window.K8S_ENV`, which is set by `src/assets/k8s.env.js`. That file is committed empty and loaded from `index.html`; the deployment mounts the real values over it.

## Scripts

| Script                    | What it does                                                     |
| ------------------------- | ---------------------------------------------------------------- |
| `npm start`               | Dev server on port 4300                                          |
| `npm run build`           | Production build into `dist/ja3an-fe-superadmin`                 |
| `npm run build:dev`       | Build with the dev environment                                   |
| `npm run watch`           | Rebuild on change with the dev configuration                     |
| `npm test`                | Jest (zoneless)                                                  |
| `npm run test:watch`      | Jest in watch mode                                               |
| `npm run test:coverage`   | Jest with coverage                                               |
| `npm run lint`            | `ng lint` (ESLint 9 flat config, no auto-fix)                    |
| `npm run format`          | Prettier, write                                                  |
| `npm run format:check`    | Prettier, check only                                             |
| `npm run release:version` | Stamp `src/environments/app-version.ts` (`dev` or `MAJOR.BUILD`) |

A husky pre-commit hook runs `lint-staged` (Prettier + ESLint on staged files).

## Docker

```bash
docker build --build-arg APP_VERSION=1.0 -t ja3an-fe-superadmin .
```

Multi-stage build: `node:22-alpine` builds, `nginx:alpine` serves the result with an SPA fallback (`nginx.conf`).

## Working on it

Read `AGENTS.md` for conventions, structure and the HTTP and mock patterns.
