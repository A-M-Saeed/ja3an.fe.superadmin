# ja3an.fe.superadmin

Super-admin portal for the Ja3an platform. Angular 20, standalone, zoneless. Package `ja3an-fe-superadmin`. Depends on the backend `ja3an.be.system`.

## Git

- Base branch: `main`.
- Start every feature branch from the latest remote main without tracking it:
  `git fetch origin && git switch -c <branch> --no-track origin/main`.
- Conventional commits with a scope: `feat(auth): add login page`, `fix(dashboard): correct Cairo date range`, `chore(deps): bump primeng`.
- Never commit a stamped `APP_VERSION`; `src/environments/app-version.ts` stays `'dev'` (CI stamps it through `scripts/release-version.mjs`).
- `.specify/` and `.claude/skills/` are local only (listed in `.git/info/exclude`). `specs/` is committed.

## Stack and conventions

- Angular 20: standalone components only, zoneless (`provideZonelessChangeDetection`), signals for state.
- Every component is `ChangeDetectionStrategy.OnPush`; selector prefix `app-`.
- Use `inject()`, not constructor injection. Use `input()` / `output()` / `model()`, not decorators.
- Templates use control-flow blocks (`@if`, `@for` with `track`, `@switch`, `@defer`), not `*ngIf` / `*ngFor`.
- Guards and interceptors are functional (`CanActivateFn`, `HttpInterceptorFn`); register interceptors in `provideHttpClient(withInterceptors([...]))` in `app.config.ts`.
- UI: PrimeNG 20 with the Aura preset in `src/app/core/theme/ja3an-preset.ts` (brand plum `#52194f`, orange `#ef6c33`). Change tokens in the preset before reaching for CSS overrides. No Bootstrap, Material, ngx-toastr or Font Awesome.
- Styles: SCSS in `src/styles/`. Design tokens exist as Sass variables (`_tokens.scss`) and CSS custom properties (`_css-variables.scss`); components use the custom properties. Light theme only, structured so a dark theme can override under `[data-theme='dark']`.
- RTL is the default (`<html lang="ar" dir="rtl">`). Use CSS logical properties (`margin-inline-start`, `padding-block`, `inset-inline-end`, ...). Do not duplicate rules under `[dir='rtl']` unless unavoidable.
- Charts: Chart.js 4 with `chartjs-plugin-datalabels`, both registered once in `shared/components/register-chart.ts`, which only the chart components import so Chart.js stays out of the initial bundle.
- Prettier: no semicolons, single quotes, no trailing commas, width 80. `npm run lint` must pass without `--fix`.
- Tests: Jest 29 + jest-preset-angular, zoneless. `setup-jest.ts` provides HttpClient (testing), Transloco, router and `MessageService` globally.

## Folder structure and aliases

```
src/app/
  core/
    auth/                 session, token + refresh, guards (auth, guest, platform), login helpers, auth API
    http/                 interceptors, Result envelope + paging + error mapping, loading service
    layout/               shell, sidebar, header, profile menu, notification bell, nav-items.ts (the five pages)
    notifications/        inbox store, MQTT realtime (lazy mqtt chunk), notification targets
    restaurant-options/   shared restaurant-options domain (picker data, Arabic-normalised search)
    lookups/              shared lookups domain and store (lookup labels)
    geo/                  Egypt bounds for the map and coordinate checks
    time/                 Cairo-time helpers, ServerClock
    mocks/                mock infrastructure: registry, store, clock, latency, seeds, dev tools, testing helpers
    storage/              sa_* localStorage keys
    theme/, transloco/    PrimeNG preset; language service, locale, i18n guard specs
  shared/
    components/           stat-tile, viz-card, charts, period-filter, paginator, zones-map (Leaflet), restaurant-picker, ...
    models/, pipes/       period model; money, compactNumber, appDate, kmFromMetres pipes (Latin digits)
    services/             toaster, confirm
    unsaved-changes/      leave-page and unsaved-work guard
  pages/                  revenue, restaurants-sales, users, restaurants (list, details, edit), support-requests, login, not-found
                          each page owns its API domain: <page>-api.types.ts, -http.service.ts, mock/, -api.ts (token), -mock-active.ts, store, routes
src/assets/i18n/{ar,en}.json
src/environments/   environment.ts (local), .dev.ts, .prod.ts, app-version.ts
src/styles/         SCSS tokens, base, PrimeNG and viz styles
scripts/            release-version.mjs, verify-no-mocks.mjs
specs/              Spec Kit specs (committed); mock scenarios in specs/001-superadmin-portal/quickstart.md
```

Aliases: `@core/*`, `@shared/*`, `@pages/*` (all under `src/app/`) and `@environment/*` (`src/environments/*`).

## i18n

- Transloco, languages `ar` and `en`, default and fallback `ar`.
- Every key must exist in both `ar.json` and `en.json`. `src/app/core/transloco/i18n-parity.spec.ts` walks the whole tree and fails on a missing key or an Arabic value without Arabic characters.
- Keys are grouped by uppercase namespace (`COMMON.save`). Shared words go in `COMMON`.

## HTTP pattern

Services are hand-written (no generated clients). They build the URL as `environment.APIUrl + 'Controller/Action'`, call `HttpClient`, and unwrap the response with `map((res) => res.value)`.

This is a company deviation from the standard toolkit, recorded as **D1** in `.specify/memory/constitution.md`. Keep to it until the deviation is lifted.

## Mock pattern (every feature)

Each feature that talks to the backend ships a mock so the UI runs without it. The model is `menu-import` in `ja3an.fe.admin` (branch `feature/set-menu-extraction`, `src/app/pages/menu-import/services/`). The pieces:

1. **Interface** (`<feature>-api.types.ts`): `MenuImportApi` lists every endpoint as an `Observable` of the already-unwrapped value, plus a shared error type (`MenuImportError`) that real and mock calls both reject with.
2. **Real HTTP service** (`<feature>-http.service.ts`): `@Injectable({ providedIn: 'root' })`, `implements` the interface, `apiUrl = environment.APIUrl + '<Controller>/'`, unwraps `res.value`, and maps any failure to the shared error type.
3. **Mock service** (`mock/<feature>-mock.service.ts` plus `mock/<feature>-mock.data.ts`): `implements` the same interface, returns canned data after a short `timer` delay, and keeps its pretend server state in `localStorage`.
4. **InjectionToken with a factory** (`<feature>-api.ts`): `MENU_IMPORT_API = new InjectionToken<MenuImportApi>('...', { providedIn: 'root', factory })` where the factory injects the mock or the HTTP service. Components and stores inject the token, never a concrete class.
5. **Switch flag** (`<feature>-mock-active.ts`): a small token holding the boolean the factory reads. It imports neither implementation, so eager code (guards, sidebar) can read it without pulling the mock into the main bundle. Only code inside the lazy feature chunk imports the token file. Specs override the flag token to pick an implementation.

Difference in this repo: the reference decides with `isDevMode() && !environment.production`. Here the flag is **`environment.useMocks`** (`true` in `environment.ts`, `false` in dev and prod), so the switch is explicit per environment.

Each piece gets a spec; the reference also tests the token wiring (`menu-import-api.token.spec.ts`).

## Other rules

- Storage keys are all prefixed `sa_` and defined in `src/app/core/storage/storage-keys.ts` (`sa_token`, `sa_refresh`, `sa_user`, `sa_lang`, `sa_theme`, `sa_refresh_failed`, `sa_view`; `sa_view` remembers the restaurants list view mode). Token refresh is serialised across tabs with the Web Lock `ja3an-superadmin-token-refresh`.
- Dashboards show time in the **Africa/Cairo** time zone.
- No Firebase push. Real-time notifications are the bell plus MQTT (`mqtt` package, `wsUrl` in the environment).
- Client-side permission checks only hide UI; the backend enforces access.
- Public environment values only (`APIUrl`, `wsUrl`, `reCaptchaSiteKey`); never commit secrets.

## Mock registry and the no-mocks gate

- `src/app/core/mocks/mock-registry.ts` loads the mock dev tools (mock admin switch, `saMockClock`, `saMockLog`) and the mock API implementations. The `dev` and `production` build configurations swap it for `mock-registry.noop.ts` through `fileReplacements` in `angular.json`, so those builds contain no mock code.
- `scripts/verify-no-mocks.mjs <dir>` scans a build output and exits non-zero on any mock marker (`sa.mock.`, `MOCK_LOGIN`, `saMockClock`, ...). `npm run build` and `npm run build:dev` run it on `dist/ja3an-fe-superadmin`. Its fixtures spec is `src/app/core/mocks/testing/verify-no-mocks.spec.ts`; the import boundary is checked by `mock-import-boundary.spec.ts`.
- Mock state lives in `localStorage` under `sa.mock.*` (clear them to reset). Failure flags such as `sa.mock.dashboardFail`, `grantsFail`, `editFail`, `planSummaryFail`, `forceStale`, `unauthenticated` and `forbidden` trigger error paths. Console helpers: `saMockClock.advance('2m')` / `.reset()` and `saMockLog`. The mock admin switch has a "Simulate takeover by another admin" action. Test accounts and every scenario: `specs/001-superadmin-portal/quickstart.md`.
- Guards: `i18n-keys-used.spec.ts` (every literal key exists in both language files) and `core/storage/forbidden-data.spec.ts` (no forbidden fields, no `console.*`, only `sa_` storage keys).

## Switching to real data

Set `useMocks` to `false` in `src/environments/environment.ts` (the dev and production environments already have `false`) and point `APIUrl` and `wsUrl` at the backend. Each feature token then resolves to its HTTP service. Do not commit local API values.
