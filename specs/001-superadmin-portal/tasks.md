---
description: 'Task list for the Ja3an Super Admin Portal (spec 001), grouped by user story P1 to P6'
---

# Tasks: Ja3an Super Admin Portal

**Input**: Design documents from `specs/001-superadmin-portal/` (spec.md, plan.md, research.md, data-model.md, quickstart.md, contracts/superadmin-dashboards-api.md, contracts/superadmin-grants-api.md, backend-verification.md)

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (all present). `AGENTS.md` is the project layer for this repo; `.specify/memory/constitution.md` is local and not committed.

**Tests**: included. The constitution (XII, section 12), research R16 and the story acceptance criteria require Jest coverage of stores, mappers, mock services, guards and the business rules, so each story has a "Jest tests" group. Write the tests with or before the code they cover and watch them fail first where practical.

**Organization**: tasks are grouped by user story (P1 to P6) so each story can be implemented, demoed on mocks (`environment.useMocks = true`) and committed on its own. Inside a story the order is: contracts and mock data and mock service, real HTTP service, interface and `InjectionToken`, store, components and routes, i18n keys in BOTH `src/assets/i18n/ar.json` and `en.json`, Jest tests, browser verification, checkpoint. The API interface types file (`*-api.types.ts`) is the first task of its story because the mock and HTTP services both implement it; the `InjectionToken` task stays in its own later group.

## Format: `- [ ] FE-T### [P?] [US?] Description with exact file path(s)`

- **`FE-` prefix**: every task carries the `FE-` workstream prefix. It is required by constitution section V ("Every task MUST carry a platform/workstream prefix declared by the plan") and declared by the plan ("Task prefix for every task: `FE-`", Delivery order).
- **[P]**: can run in parallel (different files, no dependency on an incomplete task).
- **[US1]..[US6]**: the user story the task belongs to; used only inside Phases 3 to 8. Setup, Foundational and Polish tasks have no story label.
- `Entity.field` in backticks cites `data-model.md` for constrained fields (the constraint itself is stated in data-model.md and not repeated here unless this task is where the rule is first implemented).
- A task that names a file means "create or modify exactly that file"; an alias import path is the same file (`@core/*`, `@shared/*`, `@pages/*`, `@environment/*` under `src/app/` and `src/environments/`).

## Path Conventions

Single Angular 20 project (plan "Source Code"): `src/app/core/` (HTTP core, auth, layout, notifications, mocks helper, time), `src/app/shared/` (components, models, pipes, services, unsaved-changes), `src/app/pages/<feature>/` (routes, store, API domain files `<feature>-api.types.ts`, `<feature>-api.ts`, `<feature>-http.service.ts`, `<feature>-mock-active.ts`, `mock/<feature>-mock.service.ts`, `mock/<feature>-mock.data.ts`, specs beside the code), `src/assets/i18n/{ar,en}.json`, `src/styles/`, `scripts/`. Specs sit beside the file they test (`*.spec.ts`).

Deviations from the plan tree that this task list makes explicit (none changes the plan's folders): (1) `LanguageService` lives in the existing `src/app/core/transloco/` folder (the plan labels it `core/i18n/ (existing transloco/)`); (2) the restaurant-options domain (search, options, branches) is a shared domain in `src/app/shared/services/restaurant-options/` because P3 and P4 both use it; (3) shared mock seeds live in `src/app/core/mocks/seed/`; (4) a temporary `src/app/pages/page-stub/` provides the sidebar stub pages and is deleted in Phase 9; (5) `ServerClock` and the confirm dialog service are built in P6 (the first story that needs them), `cairo-time.ts` is in Foundational because the date pipe and the period model need it.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: dependencies, build configuration and guards that every story needs. No story label.

- [ ] FE-T001 Record a green baseline: run `npm run lint`, `npm test`, `npm run format:check` and `npm run build` from the repo root against the scaffold and note the results in the PR description (scripts in `package.json`), so later regressions are attributable
- [ ] FE-T002 Add the icon font dependency: `npm install primeicons` (updates `package.json` and `package-lock.json`); run `npm audit` and record the result for the supply-chain gate (plan Constitution Check, §10)
- [ ] FE-T003 Add the map dependencies: `npm install leaflet` and `npm install -D @types/leaflet` (updates `package.json` and `package-lock.json`); run `npm audit` and record the result; Leaflet is only ever imported from the lazy zones-map chunk
- [ ] FE-T004 Load the icon font globally: add `node_modules/primeicons/primeicons.css` to the `styles` array of the `build` target in `angular.json` (before `src/styles/main.scss`)
- [ ] FE-T005 Wire Leaflet assets without loading them eagerly: in `angular.json` add `node_modules/leaflet/dist/leaflet.css` as a lazy style (`bundleName: "leaflet"`, `inject: false`) and an `assets` glob copying `node_modules/leaflet/dist/images` to `assets/leaflet`, so the lazy zones-map chunk can attach the stylesheet on demand
- [ ] FE-T006 Create the build gate `scripts/verify-no-mocks.mjs`: takes the build output directory as argument (the `outputPath` of `angular.json`), scans every `.js` file in it and exits non-zero, printing the file and the marker, if any marker string occurs (`sa.mock.`, `MOCK_LOGIN`, the mock user email domain from the mock auth data); exits 0 with a one-line summary otherwise
- [ ] FE-T007 Wire the gate into the build scripts in `package.json`: `build` becomes `ng build && node scripts/verify-no-mocks.mjs <outputPath>` and `build:dev` becomes `ng build --configuration dev && node scripts/verify-no-mocks.mjs <outputPath>` (keep `watch` untouched); confirm both fail when a marker string is temporarily added to an eager file
- [ ] FE-T008 Review the bundle budgets in `angular.json` for the production and dev configurations (currently initial 1 MB warning / 1.5 MB error, component style 8 kB / 16 kB): keep the initial budget, add a `anyScript` warning budget so a single lazy chunk (Leaflet, charts) is visible, and note the baseline initial size for the bundle-budget check in the Polish phase
- [ ] FE-T009 Add the guard spec `src/environments/environment-flags.spec.ts`: reads the TEXT of `src/environments/environment.ts`, `environment.dev.ts` and `environment.prod.ts` and asserts `useMocks: true` appears only in `environment.ts` and `useMocks: false` in the other two (reading file text so the test environment cannot mask it)
- [ ] FE-T010 Add the Leaflet test stub: create `src/app/core/mocks/testing/leaflet.stub.ts` (minimal no-op `map`, `tileLayer`, `marker`, `polygon`, `latLngBounds` factory surface) and map `^leaflet$` to it in `moduleNameMapper` of `jest.config.ts` so no spec ever loads real Leaflet under jsdom

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: only what every story needs: the mock switch infrastructure, the real `Result<T>` envelope and `ApiError`, HTTP base helpers, Latin-digit formatting pipes, the shared load-state helper and Jest utilities.

**CRITICAL**: no user story work can begin until this phase is complete. Widgets used by one story (charts, period filter, paginator, map) are NOT here; they belong to the first story that needs them.

### Mock switch infrastructure (research R1, R12)

- [ ] FE-T011 Create the global switch token in `src/app/core/mocks/use-mocks.ts`: `USE_MOCKS = new InjectionToken<boolean>(...)` with `providedIn: 'root'` and factory `() => environment.useMocks` (from `@environment/environment`); it imports no mock or HTTP implementation. Document in a header comment that every domain adds `<feature>-mock-active.ts` reading this token and that the domain token factory then picks the mock or the HTTP service (AGENTS.md "Mock pattern")
- [ ] FE-T012 [P] Create the mock persistence helper `src/app/core/mocks/mock-store.ts`: `mockStore(name)` over `localStorage` with an in-memory fallback when storage throws, keys `sa.mock.<name>`, `get/set/update/remove`, plus `resetSuperAdminMockState()` that removes every `sa.mock.*` key
- [ ] FE-T013 Create the latency token and response wrapper `src/app/core/mocks/mock-latency.ts`: `SA_MOCK_LATENCY` InjectionToken (default random 250..700 ms) and `respond(work, latency)` returning `defer(() => timer(latency).pipe(map(work)))` where thrown values become `ApiError`/HTTP error shapes identical to what the HTTP services reject with
- [ ] FE-T014 [P] Create the mock clock `src/app/core/mocks/mock-clock.ts`: `mockNow()` = `Date.now()` plus a persisted shift in ms (`sa.mock.timeShiftMs`) and `shiftMockClock(ms)` so seeded request ages and expiry can be moved from the console (quickstart "shorten it with the mock helper")
- [ ] FE-T015 [P] Create the seeded generator `src/app/core/mocks/seeded-random.ts`: deterministic PRNG (`mulberry32` style) with `pick`, `int`, `float` helpers so all seed data is reproducible across reloads
- [ ] FE-T016 [P] Create the Arabic search normaliser `src/app/core/mocks/arabic-normalize.ts`: strips tashkeel and tatweel, folds alef variants, ya/alef maqsura, ta marbuta and lowercases Latin, for use by every mock search (restaurants, users); mirrors the backend helper described in plan "Backend work implied" item 11

### Real Result<T> envelope, ApiError and HTTP base helpers (research R5)

- [ ] FE-T017 Create `src/app/core/http/api-result.ts`: `Result<T>` (`value`, `isSuccess`, `isFailure`, `error {code, message}`, `validationErrors [{code, message}]`, `hasValidationErrors`) and `unwrap<T>()` returning `res.value` or throwing the decoded `ApiError` when `isFailure` (success `error` is an empty object, never null)
- [ ] FE-T018 Create `src/app/core/http/api-error.ts`: the `ApiError` class (`status`, `code`, `message?`, `validationErrors`, `holder? {id, name}`, `permission?`; see data-model `ApiError`) and `toApiError(err)` handling: Result body (code from `error.code`, field errors by property name), 401 empty body (code `Unauthenticated`, body never parsed), 403 permission-denial body `{error, permission, message, timestamp}` (code `Forbidden`) versus a Result body, 404/409 Result with `value.holder` kept, 500 ProblemDetails (code `Server`, `detail` never read), status 0 or timeout (`Network`), anything else (`Unknown`); tolerates a ProblemDetails body carrying a `code` extension
- [ ] FE-T019 [P] Create `src/app/core/http/api-paging.ts`: `Paged<T>` (`items`, `pageNumber`, `pageSize`, `totalCount`), `PAGE_SIZES = [10, 20, 50]`, `DEFAULT_PAGE_SIZE = 20` and `toPageParams()` that always sends `pageNumber` and `pageSize` explicitly (the single paging shape, data-model "Formats used everywhere")
- [ ] FE-T020 [P] Create `src/app/core/http/api-formats.ts`: `parseInstant()` (ISO-8601 with explicit offset, parsed offset-aware, accepts `Z` and `+02:00`, never assumes `Z`), `formatCairoDate()` (`yyyy-MM-dd`), `parseHourLabel()`/`parseTime()` for `HH:mm`, and string-enum guards `isEnum(values, v)` with raw fallback for unknown values
- [ ] FE-T021 [P] Create `src/app/core/http/api-url.ts`: `apiUrl(path)` = `environment.APIUrl + path` (the configured `APIUrl` already ends in `/api/`, so paths are `SuperAdmin/Revenue/Summary`, `User/Login`, `Notifications/GetMy`); one place to build every URL (AGENTS.md "HTTP pattern")
- [ ] FE-T022 Create `src/app/core/http/translate-api-error.ts`: `translateApiError(err, transloco)` resolving `ERRORS.<code>` (nested keys, for example `ERRORS.Grant.Expired`) then field errors by property name, then the server `message`, then `ERRORS.Unknown`; never returns a raw dotted key
- [ ] FE-T023 Create `src/app/core/time/cairo-time.ts`: `todayInCairo()` via `Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Cairo'})`, `addDays(date, n)` on `yyyy-MM-dd` strings in UTC arithmetic, `cairoDateOf(instant)`, `cairoTimeOf(instant)` and `diffDays(a, b)`; all values use `numberingSystem: 'latn'` (all periods, "today" and time remaining are Africa/Cairo; the viewer clock is never used)

### Latin-digit formatting pipes (research R14)

- [ ] FE-T024 [P] Create the money pipe `src/app/shared/pipes/money.pipe.ts` (`MoneyPipe`, name `money`, standalone): formats a number with 2 decimals and the currency word from i18n (`COMMON.currency.<code>`), `numberingSystem: 'latn'` in both languages, wraps the result for mixed direction with `<bdi dir="ltr">` semantics (returns a string; the component wraps)
- [ ] FE-T025 [P] Create the compact-number pipe `src/app/shared/pipes/compact-number.pipe.ts` (name `compactNumber`): thousands separators, optional K/M abbreviation for chart axes and tiles, Latin digits in both languages
- [ ] FE-T026 [P] Create the date pipe `src/app/shared/pipes/app-date.pipe.ts` (name `appDate`): formats an instant or a Cairo `yyyy-MM-dd` as `dd/MM/yyyy` with optional 24 h time, in Africa/Cairo, Latin digits, month and day names from the current language only when a long format is requested

### Shared state helper

- [ ] FE-T027 Create `src/app/shared/models/resource.ts`: `Resource<T> = { status: 'idle'|'loading'|'ready'|'error', data, errorCode }` and a `connectResource(resource, source$)` helper that unsubscribes the previous request on a new load (cancellation), keeps old data dimmed while reloading, keeps old data and flags the error after a failed reload over ready data (data-model "Page and card load state"); the error code comes from `ApiError.code`

### Jest utilities

- [ ] FE-T028 [P] Create `src/app/core/mocks/testing/mock-test-providers.ts`: `provideZeroLatencyMocks()` providing `SA_MOCK_LATENCY` as `() => 0`, `useMocksOverride(flag)` overriding `USE_MOCKS`, and `provideApiToken(token, impl)` for specs
- [ ] FE-T029 [P] Create `src/app/core/mocks/testing/reset-mock-state.ts`: `installMockStateReset()` registering a `beforeEach`/`afterEach` that calls `resetSuperAdminMockState()`, clears `sa_*` localStorage keys and resets the mock clock shift

### Foundational i18n

- [ ] FE-T030 Add the base namespaces to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: `COMMON` (save, cancel, close, confirm, retry, loading, empty, notAvailable, notApplicable, yes, no, back, search, clearAll, all, from, to, apply, currency words EGP/USD/SAR, day and month names) and `ERRORS` generic codes (Network, Unknown, Server, Forbidden, Unauthenticated, Validation, NotFound, with nested `SuperAdmin.Range.Invalid`, `.TooLong`, `.FutureDate`); Arabic values contain Arabic characters; keep `i18n-parity.spec.ts` green

### Foundational tests

- [ ] FE-T031 [P] Spec `src/app/core/http/api-error.spec.ts` for `toApiError`: real Result failure with `hasValidationErrors`, empty-body 401, permission-denial 403 body, 403 Result with `value.holder`, 404, 409 Result with `value.holder`, 500 ProblemDetails with `detail` ignored, status 0, timeout, unknown shape, ProblemDetails with a `code` extension
- [ ] FE-T032 [P] Spec `src/app/core/http/api-result.spec.ts` and `src/app/core/http/api-paging.spec.ts` for `unwrap` (success returns `value`, failure throws `ApiError`) and `toPageParams` (always sends `pageNumber` and `pageSize`)
- [ ] FE-T033 [P] Spec `src/app/core/http/api-formats.spec.ts` and `src/app/core/time/cairo-time.spec.ts`: `+00:00` and `+02:00` and `Z` instants parse to the same moment, Cairo day boundaries across midnight, `todayInCairo` in a UTC runner, `addDays` across month and year ends, unknown enum raw fallback
- [ ] FE-T034 [P] Spec `src/app/core/http/translate-api-error.spec.ts`: nested `ERRORS.Grant.Expired`, field error by property name, fallback to server message, fallback to `ERRORS.Unknown`, no raw dotted key ever returned
- [ ] FE-T035 [P] Spec `src/app/core/mocks/mock-store.spec.ts`, `mock-latency.spec.ts`, `mock-clock.spec.ts` and `arabic-normalize.spec.ts`: persistence with and without `localStorage`, reset removes only `sa.mock.*` keys, zero latency override, `respond` turns throws into `ApiError`, clock shift persists, Arabic folds (alef variants, ya, ta marbuta, tashkeel) and Latin lowercase
- [ ] FE-T036 [P] Spec `src/app/shared/pipes/latin-digits.spec.ts` covering `money`, `compactNumber` and `appDate`: output in the `ar` language contains no Arabic-Indic digits (U+0660..U+0669, U+06F0..U+06F9) and equals the `en` digits, 2 decimals, currency word, Cairo date for an instant near midnight (SC-018 guard)
- [ ] FE-T037 [P] Spec `src/app/shared/models/resource.spec.ts`: a new load cancels the in-flight one, old data stays while reloading, failed reload keeps data and sets the error code, cards are independent
- [ ] FE-T038 Delete the placeholder files `src/app/core/.gitkeep`, `src/app/pages/.gitkeep` and `src/app/shared/.gitkeep` now that real files exist in those folders, then run `npm run lint` and `npm test` to confirm the foundation is green

**Checkpoint**: foundation ready, user story work can begin.

---

## Phase 3: User Story 1 - Foundation: sign-in, shell, notifications, language (Priority: P1) MVP

**Goal**: a platform staff member signs in (reCAPTCHA like ja3an.fe.admin), non-platform accounts are refused with token revoke, the shell (sidebar, header, language toggle, bell, profile menu) works in Arabic RTL and English LTR, and notifications arrive live.

**Independent Test**: sign in as a platform user, a customer and a restaurant user (mock buttons), navigate the 5 sidebar entries (placeholder pages), toggle language, trigger sample notifications and interact with the bell (quickstart "P1 Foundation" 1-7). Placeholder pages 1-5 come from sidebar stub entries added here so the story is demoable alone.

### Contracts and mock data

- [ ] FE-T039 [US1] Create `src/app/core/auth/auth-api.types.ts`: `LoginRequest` (`userName`, `password`, `rememberMe`, `recaptchaToken`), `LoginValue` (`accessToken`, `refreshToken`, `expiresIn`, `refreshExpiresIn`, `userId`, `name`, `email`, `imageUrl`, `roles`, `permissions`; the misspelled `restautantDomain` is not modelled), the `AuthApi` interface (`login`, `refreshToken`, `revokeToken` as Observables of unwrapped values rejecting with `ApiError`); fields map to `Session.userId`, `Session.roles`, `Session.permissions`, `Session.displayName`
- [ ] FE-T040 [P] [US1] Create `src/app/core/auth/roles.ts`: `PLATFORM_ROLES = ['SystemOwner', 'SystemAdmin', 'SystemSupport']`, legacy `Admin` mapped to `SystemOwner`, and `isPlatformUser(roles)` (intersects; data-model `Session.roles`)
- [ ] FE-T041 [P] [US1] Create `src/app/core/notifications/notifications-api.types.ts`: `NotificationItem` (`id`, `title`, `body`, `categoryCode`, `categoryName`, `icon`, `color`, `priority` = `Critical`|`ActionNeeded`|`Digest` (`NotificationItem.priority`), `imageUrl`, `actionLink`, `isRead`, `readAt`, `createdAt`), the three portal category codes, and the `NotificationsApi` interface (`getMy` returning `Paged<NotificationItem>`, `getMyLatest`, `getMyUnreadCount`, `markAsRead`, `markAllAsRead`)
- [ ] FE-T042 [P] [US1] Create `src/app/core/transloco/language.service.ts`: `LanguageService` with a `lang` signal read from `sa_lang` (default `ar`), `toggle()`/`set()` that update `<html lang dir>`, call Transloco `setActiveLang` and persist to `sa_lang`; one signal, one toggle (research R13); `index.html` already ships `lang="ar" dir="rtl"`
- [ ] FE-T043 [US1] Create `src/app/core/auth/mock/auth-mock.data.ts`: mock accounts (a SystemOwner, a customer, a restaurant owner as non-platform accounts, one multi-role user), a synthetic unsigned JWT builder (valid structure, long `exp`, claims `sub`, `name`), the marker constant `MOCK_LOGIN` and the mock email domain referenced by `scripts/verify-no-mocks.mjs`
- [ ] FE-T044 [US1] Create `src/app/core/auth/mock/auth-mock.service.ts`: `AuthMockService implements AuthApi` with `respond` latency; login returns the real `LoginValue` shape, failures return 401 with a Result body (`LoginFailed`, `AccountDisabled`, `EmailNotVerified`, `UserNotActive`, `DashboardNotAllowed`); refresh returns new tokens; revoke records the revoked refresh token in `sa.mock.auth.revoked` so a spec can assert the call
- [ ] FE-T045 [US1] Create `src/app/core/notifications/mock/notifications-mock.data.ts`: exported `MOCK_GRANT_IDS` GUID constants (reused by the P6 grants seed), seeded `NotificationItem` rows for the three categories (`support_request_new` ActionNeeded, `support_grant_expiring` Critical, `support_request_taken_over` ActionNeeded) as ar and en title/body pairs, `actionLink` `superadmin:support-requests/{grantId}`, instants with `+02:00`, enough rows to test the "99+" cap via a helper
- [ ] FE-T046 [US1] Create `src/app/core/notifications/mock/notifications-mock.service.ts`: `NotificationsMockService implements NotificationsApi`: `getMy` paged (`{items, pageNumber, pageSize, totalCount}`), `getMyLatest` (newest first), unread count, `markAsRead`, `markAllAsRead` (`{updated}`), state persisted through `mockStore`, and the ar or en text picked from `LanguageService.lang` exactly as the real server picks per `Accept-Language`
- [ ] FE-T047 [US1] Create `src/app/core/notifications/mock/notifications-mock-realtime.ts`: a mock realtime source (a `Subject` ping) that fires when mock actions add notifications, plus a local-only demo timer that creates a "new support request" notification about 30 s after load and pings (SC-004 demonstrable without a backend)

### Real HTTP services and realtime

- [ ] FE-T048 [P] [US1] Create `src/app/core/auth/auth-http.service.ts`: `AuthHttpService implements AuthApi` (`providedIn: 'root'`): `POST User/Login` with a form body `userName`, `password`, `rememberMe`, `recaptchaToken`; `User/refreshToken` and `User/revokeToken` with field `refreshToken`; URLs through `apiUrl()`; `unwrap` the real `Result`; roles and permissions come from the body, not token claims
- [ ] FE-T049 [P] [US1] Create `src/app/core/notifications/notifications-http.service.ts`: `NotificationsHttpService implements NotificationsApi` for `Notifications/GetMy`, `GetMyLatest` (accepts an array or a page object), `GetMyUnreadCount` (`{unreadCount}`), `MarkAsRead/{id}`, `MarkAllAsRead`; sends `Accept-Language` from `LanguageService` on every call and never an `X-Branch-Id` header
- [ ] FE-T050 [P] [US1] Create `src/app/core/notifications/mqtt.service.ts`: `MqttService` wrapping the `mqtt` package: `mqtt.connect(environment.wsUrl)`, MQTT 5, clean session, keepalive 30 s, reconnect 5 s, connect timeout 10 s, username `${tenant}.${sub}` with `tenant` = `00000000-0000-0000-0000-000000000000` and `sub` from the access token, password = access token (renewed when it expires within 30 s and on reconnect), client id `${tenant}.sa-<8 random chars>`, `subscribe(topic)`/`messages$`/`disconnect()`
- [ ] FE-T051 [US1] Create `src/app/core/notifications/notification-inbox-realtime.service.ts`: subscribes to `notificationInboxChanged/00000000-0000-0000-0000-000000000000/{userId}`; the payload is ignored and any message calls `NotificationsStore.refresh()`; also refreshes on tab visibility, on reconnect and on login; `start()`/`stop()` (logout)

### Interfaces and InjectionTokens

- [ ] FE-T052 [US1] Create `src/app/core/auth/auth-mock-active.ts` (boolean token reading `USE_MOCKS`, importing neither implementation) and `src/app/core/auth/auth-api.ts` exporting `AUTH_API = new InjectionToken<AuthApi>(..., { providedIn: 'root', factory })` whose factory injects `AuthMockService` or `AuthHttpService` by the flag
- [ ] FE-T053 [US1] Create `src/app/core/notifications/notifications-mock-active.ts` and `src/app/core/notifications/notifications-api.ts` exporting `NOTIFICATIONS_API` (mock or HTTP by flag), and `src/app/core/notifications/notifications-realtime.ts` exporting `NOTIFICATIONS_REALTIME` choosing the mock realtime source or `NotificationInboxRealtimeService` by the same flag

### HTTP core: context tokens and interceptors (research R3)

- [ ] FE-T054 [US1] Create `src/app/core/http/http-context.ts`: `HttpContextToken`s `KEEP_HTTP_ERROR`, `SKIP_LOADER`, `SKIP_RETRY`, `SHOW_SUCCESS_TOAST` (translation key), `LONG_TIMEOUT` (about 60 s)
- [ ] FE-T055 [P] [US1] Create `src/app/core/http/interceptors/loading.interceptor.ts` and `src/app/core/http/loading.service.ts`: a global counter (signal) driving the shell progress bar, skipped by `SKIP_LOADER`, decremented in `finalize`, no URL-specific rules
- [ ] FE-T056 [US1] Create `src/app/core/http/interceptors/error.interceptor.ts`: on 401 (not on the refresh or login URL; body never parsed) calls the single refresh path and replays with the new token, refresh failure rethrows; 401 on the login URL passes through with its Result body; a 403 permission-denial body signs the user out with the staff-only message; everything else becomes `ApiError` via `toApiError`; shows a generic toast for status 0 or 5xx (never the ProblemDetails `detail`) unless `KEEP_HTTP_ERROR` is set
- [ ] FE-T057 [US1] Create `src/app/core/http/interceptors/retry.interceptor.ts`: `retry({count: 2})` with 1 s delay only for GET and HEAD and status >= 500 or 0, unless `SKIP_RETRY`; state-changing methods are never retried (constitution III)
- [ ] FE-T058 [US1] In `src/app/core/http/interceptors/retry.interceptor.ts` add the `LONG_TIMEOUT` handling: a default request timeout and the about-60 s timeout when the context token is set, producing status 0 / code `Network` on expiry
- [ ] FE-T059 [P] [US1] Create `src/app/core/http/interceptors/auth.interceptor.ts`: adds `Authorization: Bearer <sa_token>`, skips the login and refresh URLs, sits inside retry so each retry carries the current token
- [ ] FE-T060 [P] [US1] Create `src/app/core/http/interceptors/success.interceptor.ts`: opt-in only; shows a success toast through `ToasterService` when the request carries `SHOW_SUCCESS_TOAST` with a translation key (default silent)
- [ ] FE-T061 [US1] Register the interceptors in `src/app/app.config.ts` in the order loading, error, retry, auth, success inside `provideHttpClient(withInterceptors([...]))`, and add `provideAuth()` (defined in `src/app/core/auth/provide-auth.ts`)

### Auth core and guards

- [ ] FE-T062 [P] [US1] Create `src/app/core/auth/token.service.ts`: reads and writes only `sa_token`, `sa_refresh`, `sa_user` (`sa_user` holds the login `value` without the access token), plain values (no encryption), expiry parsing from the JWT, `clearSession()` that keeps `sa_lang` and `sa_theme`; keys come from `src/app/core/storage/storage-keys.ts` so the portal is isolated from ja3an.fe.admin
- [ ] FE-T063 [US1] Create `src/app/core/auth/token-refresh.ts`: module-level single-flight refresh (a `ReplaySubject` in flight), cross-tab Web Lock `TOKEN_REFRESH_LOCK_NAME` with a plain fallback, the "another tab already refreshed" shortcut (compare the stored refresh token with the one the attempt started with), subscription detached from the triggering request, `finalize` always releases; a network failure does NOT end the session, only an auth failure (4xx or missing access token) does
- [ ] FE-T064 [US1] Create `src/app/core/auth/auth.service.ts`: session signals (`isAuthenticated`, `displayName` = `name` then `email`, `roles`, `user`), `login()` via `AUTH_API` with the platform-role gate: if `Session.roles` does not intersect `PLATFORM_ROLES` it calls `revokeToken` (best effort), writes no `sa_*` key, creates no session and surfaces the staff-only error; `logout()` revokes best-effort without blocking, clears the session, closes overlays and navigates to `/login`; `expireSession()` for the session-expired dialog
- [ ] FE-T065 [US1] Create `src/app/core/auth/provide-auth.ts`: `provideAuth()` with an environment initializer that restores the session from `sa_*`, starts `NOTIFICATIONS_REALTIME` and the notifications store when a session exists and stops/resets them on logout
- [ ] FE-T066 [P] [US1] Create `src/app/core/auth/guards/auth.guard.ts`: `authGuard` as `CanMatchFn`, not logged in redirects to `/login` with `returnUrl`
- [ ] FE-T067 [P] [US1] Create `src/app/core/auth/guards/guest.guard.ts`: `guestGuard`, logged in redirects to the `returnUrl` or `/revenue`
- [ ] FE-T068 [P] [US1] Create `src/app/core/auth/guards/platform.guard.ts`: `platformGuard` (platform role present, else logout and the staff-only message; client check only hides UI, the backend enforces)

### Notifications store and target resolver

- [ ] FE-T069 [P] [US1] Create `src/app/core/notifications/notification-target.ts`: `resolveNotificationTarget(actionLink)` accepts only `superadmin:support-requests/{id}` and returns `/support-requests/{id}`; rejects other schemes, `//`, backslashes, `..` and control characters and falls back to `/support-requests`
- [ ] FE-T070 [US1] Create `src/app/core/notifications/notifications.store.ts`: signals `unreadCount`, `latest`, `latestState`; coalesced `refresh()` (busy/dirty flags, no polling) of count and latest; reloads the list when the count changed and the dropdown was loaded; reloads on language change; `markRead(id)` and `markAllRead()` update the badge immediately; `reset()` on logout

### Toaster, session dialog and reCAPTCHA

- [ ] FE-T071 [P] [US1] Create `src/app/shared/services/toaster.service.ts`: `ToasterService` wrapping PrimeNG `MessageService` with `key: 'toast-left'` when Arabic and `'toast-right'` otherwise, life 3 s, `toastText()` rule (never show an untranslated dotted key)
- [ ] FE-T072 [P] [US1] Create the session-expired dialog `src/app/core/auth/session-expired-dialog.component.ts` (PrimeNG `p-dialog`, OnPush, signal driven from `AuthService`) that explains the session ended and sends the user to `/login`
- [ ] FE-T073 [US1] Create `src/app/core/auth/recaptcha/recaptcha-loader.ts` and `src/app/core/auth/recaptcha/recaptcha.component.ts` (`app-recaptcha`): loads the Google script on demand with `environment.reCaptchaSiteKey`, renders the challenge, emits the token, resets after a failed attempt, behaves exactly like ja3an.fe.admin (backend does not enforce it, plan risk R-1); not rendered and no token needed when `environment.useMocks`

### Login, shell, sidebar, header, bell

- [ ] FE-T074 [US1] Create the login page `src/app/pages/login/login.component.ts` + `login.component.html` + `login.component.scss` (PrimeNG `p-password`, `p-inputtext`, `p-button`, signal form): username, password, `app-recaptcha`, translated error messages for each login failure and for the staff-only refusal (`AUTH.*`), disabled while submitting; the two buttons "Sign in as SystemOwner (mock)" and "Sign in as customer (mock)" exist only under `@if (environment.useMocks)`
- [ ] FE-T075 [US1] Review the CSP for the reCAPTCHA script: inspect `nginx.conf` and `src/index.html` for a `Content-Security-Policy`; if one exists add `https://www.google.com/recaptcha/` and `https://www.gstatic.com/recaptcha/` to `script-src`, `frame-src` and `connect-src` as needed; if none exists record that in the PR (supply-chain item, plan Constitution Check)
- [ ] FE-T076 [P] [US1] Create `src/styles/_layout.scss` (shell grid with logical properties: header, sidebar expanded width and collapsed icon width, content area, mobile overlay and backdrop, breakpoint 768 px) and import it from `src/styles/main.scss`; no `[dir='rtl']` duplicates
- [ ] FE-T077 [P] [US1] Create `src/app/core/layout/nav-items.ts`: the five navigation entries (revenue, restaurants-sales, users, restaurants, support-requests) with `labelKey` (`SHELL.nav.*`), PrimeIcons class and route
- [ ] FE-T078 [US1] Create `src/app/core/layout/sidebar/sidebar.component.ts` (`app-sidebar`): lists the five pages, highlights the current one from the router URL, desktop collapsed state (icons only, `pTooltip`), mobile overlay with backdrop that closes after navigation, `matchMedia('(max-width: 768px)')` listener, state in a local signal
- [ ] FE-T079 [P] [US1] Create `src/app/core/layout/profile-menu/profile-menu.component.ts` (`app-profile-menu`): PrimeNG `p-menu` popup showing `displayName`, `email` and an initials avatar when `imageUrl` is null, plus Logout calling `AuthService.logout()`
- [ ] FE-T080 [P] [US1] Create `src/app/core/notifications/notification-icons.ts`: maps the server icon names (Material-style, for example `support_agent`, `timer`, `swap_horiz`) to PrimeIcons with a default fallback for unknown names
- [ ] FE-T081 [US1] Create `src/app/core/layout/notification-bell/notification-bell.component.ts` (`app-notification-bell`): PrimeNG `p-popover` and an overlay badge (exact count up to 99, "99+" above, hidden at zero), list of the latest 5 (type icon, text, time through `appDate`), mark one read and mark all read update the badge immediately, closes on route change, item click marks read (fire and forget with `TOAST.markReadFailed` on error) and navigates through `resolveNotificationTarget`; `p-popover` keyboard accessible
- [ ] FE-T082 [US1] Create `src/app/core/layout/header/header.component.ts` (`app-header`): hamburger (mobile), language toggle bound to `LanguageService`, `app-notification-bell`, `app-profile-menu`
- [ ] FE-T083 [US1] Create `src/app/core/layout/shell/shell.component.ts` (`app-shell`) composing `app-header`, `app-sidebar` and the `router-outlet` host with the `_layout.scss` classes; the PrimeNG progress bar bound to `LoadingService` sits at the top
- [ ] FE-T084 [P] [US1] Create the temporary placeholder page `src/app/pages/page-stub/page-stub.component.ts` (`app-page-stub`, shows the page title key from route `data.titleKey` and an empty-state text) used by the five sidebar stub routes; each later story replaces its stub route and the Polish phase deletes this component
- [ ] FE-T085 [US1] Update `src/app/app.routes.ts`: `/login` (`guestGuard`), shell route `''` with `canMatch: [authGuard]` and `canActivate: [platformGuard]`, redirect `'` to `revenue`, stub child routes `revenue`, `restaurants-sales`, `users`, `restaurants`, `support-requests` (each lazy `loadComponent` of `page-stub` with `data.titleKey`), and `**` not-found; enable router `returnUrl` handling so a direct visit goes to sign-in and then to the requested page
- [ ] FE-T086 [US1] Update `src/app/app.component.ts` and `src/app/app.component.html`: host `router-outlet`, the two `p-toast` outlets with keys `toast-left` and `toast-right`, the session-expired dialog, and call `LanguageService` at startup so `<html lang dir>` is correct on first paint (Arabic default)
- [ ] FE-T087 [P] [US1] Polish `src/app/pages/not-found/not-found.component.ts`: translated title and text (`COMMON` keys) with a link to `/revenue`, logical-property styles

### Story i18n

- [ ] FE-T088 [US1] Add the P1 namespaces to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: `AUTH` (title, username, password, signIn, signingIn, staffOnly "this portal is for platform staff only", sessionExpired, mock buttons, one message per login failure code), `SHELL` (nav.revenue, nav.restaurantsSales, nav.users, nav.restaurants, nav.supportRequests, collapse, expand, openMenu, language, profile, logout), `NOTIFICATIONS` (title, empty, markAllRead, markRead, unread, justNow), `TOAST` (markReadFailed, generic error) and `ERRORS.Auth.*` for the five login codes; Arabic values in Arabic

### Jest tests

- [ ] FE-T089 [P] [US1] Spec `src/app/core/http/interceptors/loading.interceptor.spec.ts`: counter increments and decrements on success and error, `SKIP_LOADER` respected
- [ ] FE-T090 [P] [US1] Spec `src/app/core/http/interceptors/error.interceptor.spec.ts`: 401 triggers one refresh then replays, refresh failure rethrows, 401 on login passes the Result body, 403 permission denial signs out with the staff-only message, no sign-out on status 0, 500 shows a generic toast without `detail`, `KEEP_HTTP_ERROR` suppresses the toast
- [ ] FE-T091 [P] [US1] Spec `src/app/core/http/interceptors/retry.interceptor.spec.ts`: GET retried up to 2 times on 5xx and status 0, POST/PUT never retried, `SKIP_RETRY`, `LONG_TIMEOUT` extends the timeout
- [ ] FE-T092 [P] [US1] Spec `src/app/core/http/interceptors/auth.interceptor.spec.ts` and `success.interceptor.spec.ts`: bearer added, login and refresh URLs skipped, retries use the current token; success toast only when `SHOW_SUCCESS_TOAST` is set; plus an ordering spec asserting `app.config.ts` registers loading, error, retry, auth, success in that order
- [ ] FE-T093 [P] [US1] Spec `src/app/core/auth/token-refresh.spec.ts` and `token.service.spec.ts`: single flight under concurrent calls, Web Lock fallback, other-tab shortcut, network failure keeps the session, auth failure ends it, only `sa_*` keys written, `clearSession` keeps `sa_lang` and `sa_theme`
- [ ] FE-T094 [P] [US1] Spec `src/app/core/auth/auth.service.spec.ts`: platform user gets a session, a customer or restaurant owner is refused, the issued token is revoked, no `sa_token`/`sa_refresh`/`sa_user` exists afterwards, legacy `Admin` maps to `SystemOwner`, each login failure code maps to its `AUTH` key, logout clears `sa_*` session keys and keeps `sa_lang`, protected pages unreachable after logout
- [ ] FE-T095 [P] [US1] Spec `src/app/core/auth/guards/guards.spec.ts`: `authGuard` redirects with `returnUrl`, `guestGuard` redirects a logged-in user, `platformGuard` logs out a non-platform session
- [ ] FE-T096 [P] [US1] Spec `src/app/core/auth/auth-api.token.spec.ts` and `src/app/core/notifications/notifications-api.token.spec.ts` (token wiring): `USE_MOCKS` true yields the mock services, false yields the HTTP services, realtime token picks the matching source
- [ ] FE-T097 [P] [US1] Spec `src/app/core/auth/mock/auth-mock.service.spec.ts` and `src/app/core/notifications/mock/notifications-mock.service.spec.ts`: real login shape and failure shapes, revoke recorded, paging shape, unread count, mark read and mark all, ar or en text per language, instants carry an offset
- [ ] FE-T098 [P] [US1] Spec `src/app/core/notifications/notifications.store.spec.ts`: coalesced refresh, badge cap "99+" and hidden at zero, immediate badge update on mark read, language change reloads the list, `reset()` on logout
- [ ] FE-T099 [P] [US1] Spec `src/app/core/notifications/mqtt.service.spec.ts` and `notification-inbox-realtime.service.spec.ts` (mqtt client mocked): topic, username, client id prefix, password renewal, any message triggers a coalesced refresh, refresh on visibility and reconnect, stop on logout
- [ ] FE-T100 [P] [US1] Spec `src/app/core/notifications/notification-target.spec.ts`: accepts `superadmin:support-requests/{id}`, rejects other schemes, `//`, backslashes, `..` and control characters, falls back to `/support-requests`
- [ ] FE-T101 [P] [US1] Spec `src/app/core/transloco/language.service.spec.ts`: default `ar` on first visit, toggle sets `lang` and `dir` together, persists to `sa_lang`, restores on reload
- [ ] FE-T102 [P] [US1] Component specs `src/app/core/layout/sidebar/sidebar.component.spec.ts`, `header/header.component.spec.ts` and `profile-menu/profile-menu.component.spec.ts`: five entries and active highlight, collapse to icons, overlay opens from the hamburger and closes after navigation, language toggle, logout
- [ ] FE-T103 [P] [US1] Component spec `src/app/core/layout/notification-bell/notification-bell.component.spec.ts`: badge counts and "99+", dropdown order (newest first), mark one and mark all update the badge, click marks read and navigates to `/support-requests/{id}`, text switches language
- [ ] FE-T104 [P] [US1] Component specs `src/app/pages/login/login.component.spec.ts` and `src/app/core/auth/recaptcha/recaptcha.component.spec.ts`: error messages per failure, staff-only message, mock buttons only when the flag is true, recaptcha token emitted, reset after failure
- [ ] FE-T105 [P] [US1] Spec `src/app/core/transloco/i18n-forbidden-words.spec.ts`: reads `src/assets/i18n/ar.json` and `en.json` and fails if the word "profit" or its Arabic equivalent appears in any key or value (FR-017 guard that stays green for every later story)
- [ ] FE-T106 [US1] Add a Playwright MCP journey (evidence recorded in the PR, not a CI gate): open `/` signed out, mock sign-in, language toggle with reload, bell with the demo timer notification, logout, per `specs/001-superadmin-portal/quickstart.md` "P1 Foundation"

### Verification and checkpoint

- [ ] FE-T107 [US1] Verify the story in the browser with the Chrome DevTools MCP against `specs/001-superadmin-portal/quickstart.md` (P1 Foundation scenarios 1-7): console and network clean, redirect to login and back, mock sign-in, customer refusal with no `sa_token` afterwards, language toggle Arabic RTL and English LTR with Latin digits, sidebar collapse and mobile overlay at 375 px, bell badge and dropdown and live demo notification and click-through, session expiry dialog, logout, separate `sa_` keys from ja3an.fe.admin; screenshots in both languages at desktop and mobile width
- [ ] FE-T108 [US1] Checkpoint: story complete and committed (conventional commit with scope, for example `feat(shell): foundation sign-in shell and notifications`) after `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass and the P1 tasks in `specs/001-superadmin-portal/tasks.md` are ticked

---

## Phase 4: User Story 2 - Platform revenue dashboard (Priority: P2)

**Goal**: page 1 shows Ja3an's own income for a chosen period: revenue incl. and excl. VAT, VAT amount, paying restaurants, failed payment attempts, a revenue-over-time chart and a revenue-by-payment-type chart, each with loading, empty and error states.

**Independent Test**: open page 1 on mock data, change periods, verify figures (1,140.00 incl. VAT gives 1,000.00 excl. and 140.00 VAT), both charts, the custom range rules and the per-card states (quickstart "P2 Platform revenue" 1-6). Depends only on Phase 1 and Phase 2. Builds the shared period model, period filter, charts, viz-card, stat tile and list-state that later stories reuse.

### Mock data and mock service

- [ ] FE-T109 [US2] Create `src/app/pages/revenue/revenue-api.types.ts`: `RevenueSummary` (`from`, `to`, `currency`, `totalInclVat`, `totalExclVat`, `vatAmount`, `payingRestaurants`, `failedPaymentAttempts`), `RevenuePoint` (`date`, `inclVat`, `exclVat`, `byPaymentType {newSubscription, renewal, planChange, addOn}`), `RevenueSeries` (`granularity` = `day`|`week`|`month`, `currency`, `points`, `paymentTypeTotals`), the `RevenueQuery {from, to}` and the `RevenueApi` interface (`getSummary`, `getSeries`); no refund, net income or product fields exist anywhere
- [ ] FE-T110 [P] [US2] Create `src/app/core/mocks/mock-range.ts`: shared mock validation of `from`/`to` (Cairo `yyyy-MM-dd`, both inclusive, `to <= today`, length <= 366) returning `SuperAdmin.Range.Invalid`, `SuperAdmin.Range.TooLong` or `SuperAdmin.Range.FutureDate` as 400 Result failures; reused by the sales, users and financials mocks
- [ ] FE-T111 [US2] Create `src/app/pages/revenue/mock/revenue-mock.data.ts`: 12 months of seeded successful payments in EGP across the four payment types (New subscription, Renewal, Plan change, Add-on) for the seeded restaurants, each row storing the VAT-inclusive amount, the exclusive amount as the per-row `Round(amount / 1.14)` and the stored VAT; some zero-amount rows; seeded failed payment sessions (several attempts for one invoice); all dates relative to `mockNow()` and generated with `seeded-random.ts`
- [ ] FE-T112 [US2] Create `src/app/pages/revenue/mock/revenue-mock.service.ts` (summary part): `getSummary` sums only Paid rows, excl. VAT as the sum of the per-row rounded values, `vatAmount` = incl. minus excl. (`RevenueSummary.vatAmount`), `payingRestaurants` ignoring zero-amount rows, `failedPaymentAttempts` counting every failed session and never adding to revenue (`RevenueSummary.failedPaymentAttempts`), range validation through `mock-range.ts`
- [ ] FE-T113 [US2] In `src/app/pages/revenue/mock/revenue-mock.service.ts` implement `getSeries`: server-chosen `granularity` (<= 31 days `day`, <= 120 `week`, else `month`; the client never sends it), zero-filled ascending `points`, the four `byPaymentType` values summing to `exclVat`, `paymentTypeTotals`; add the reserved failure trigger so a card error and Retry can be exercised (a `sa.mock.revenueFail` flag returns a 500)

### Real HTTP service

- [ ] FE-T114 [P] [US2] Create `src/app/pages/revenue/revenue-http.service.ts`: `RevenueHttpService implements RevenueApi` calling `GET SuperAdmin/Revenue/Summary` and `GET SuperAdmin/Revenue/Series` with query `from` and `to` (Cairo `yyyy-MM-dd`), `unwrap` the Result, no granularity parameter
- [ ] FE-T115 [P] [US2] Create `src/app/pages/revenue/revenue.mappers.ts`: pure functions turning `RevenueSeries` into the line chart input (two lines incl. and excl. VAT) and the bar chart input (from `paymentTypeTotals`: New subscription, Renewal, Plan change, Add-on), parsing `date` labels by `granularity`; never recomputes server VAT figures

### Interface and InjectionToken

- [ ] FE-T116 [US2] Create `src/app/pages/revenue/revenue-mock-active.ts` and `src/app/pages/revenue/revenue-api.ts` exporting `REVENUE_API` (mock or HTTP by the flag); only the lazy revenue chunk imports the token file

### Shared widgets built here (reused by P3-P5)

- [ ] FE-T117 [US2] Create `src/app/shared/models/period.ts`: `Period` (`preset` = `today`|`7d`|`30d`|`month`|`custom`, default `30d`; `Period.range` = `{from, to}` Cairo days, `from <= to`, `to <= today`, <= 366 days inclusive), `MAX_RANGE_DAYS = 366`, `rangeForPreset()`, `validateCustomRange()` returning `invalid`|`order`|`future`|`tooLong`|null mapped to `SuperAdmin.Range.*` codes; a single-day range is valid; an invalid custom range never replaces the applied period; "today" re-read on every call
- [ ] FE-T118 [US2] Create `src/app/shared/components/period-filter/period-filter.component.ts` (`app-period-filter`, `model()` for the `Period`): `p-selectbutton` presets at tablet width and up, `p-select` below; Custom opens a panel with `p-datepicker` in range mode (`maxDate` = Cairo today, `dateFormat` `dd/mm/yy`, RTL aware) and Apply/Cancel; commits only on Apply and shows the four error messages inline
- [ ] FE-T119 [P] [US2] Create `src/app/shared/components/stat-tile/stat-tile.component.ts` (`app-stat-tile`): label, value (formatted through the pipes), optional hint, loading skeleton and error-with-Retry state, `aria-label` per tile
- [ ] FE-T120 [P] [US2] Create `src/app/shared/components/list-state/list-state.component.ts` (`app-list-state`): one component for loading, error with a Retry output and empty states, used by every list, table and card
- [ ] FE-T121 [P] [US2] Create `src/app/shared/components/viz-card/viz-card.component.ts` (`app-viz-card`): chart shell with title, loading placeholder, empty message, error with Retry output, and a visually hidden data table fallback slot for accessibility
- [ ] FE-T122 [US2] Create `src/app/shared/components/line-chart/line-chart.config.ts` (pure builder: multi-series line config, one series may be dashed for the "average" line, labels per granularity, colours from `--viz-*` custom properties of `src/styles/_viz.scss`, RTL reversed x axis and right y axis, datalabels off, Latin-digit axis formatting, `prefers-reduced-motion`) and `line-chart.component.ts` (`app-line-chart` using `p-chart`, `aria-label`)
- [ ] FE-T123 [P] [US2] Create `src/app/shared/components/bar-chart/bar-chart.config.ts` (pure builder) and `bar-chart.component.ts` (`app-bar-chart` using `p-chart`): one bar per category with Latin-digit axis, RTL aware, `aria-label`, visually hidden data table

### Store

- [ ] FE-T124 [US2] Create `src/app/pages/revenue/revenue.store.ts`: page-scoped `@Injectable()` with the applied `Period` signal (default `30d`, re-reads Cairo today at the start of every load), one `Resource` for the summary and one for the series (the two charts are fed by the single `Revenue/Series` call, each chart card has its own Retry that reloads it), cancel-on-change via `connectResource`, an invalid custom range keeps the previous period and exposes the error, a server `SuperAdmin.Range.*` error keeps the previous period

### Components and routes

- [ ] FE-T125 [US2] Create `src/app/pages/revenue/revenue-figures/revenue-figures.component.ts` (`app-revenue-figures`): five `app-stat-tile` for total incl. VAT, total excl. VAT, VAT amount, paying restaurants and failed payment attempts, amounts through the `money` pipe in EGP, tile-level loading and error; no refunds and no net income tile
- [ ] FE-T126 [US2] Create `src/app/pages/revenue/revenue.page.ts` + `revenue.page.html` (`app-revenue-page`): `app-period-filter`, `app-revenue-figures`, `app-viz-card` with `app-line-chart` (revenue over time: incl. and excl. VAT) and `app-viz-card` with `app-bar-chart` (revenue by payment type), empty state "no payments" when the period has none, per-card error and Retry
- [ ] FE-T127 [US2] Create `src/app/pages/revenue/revenue.routes.ts` providing `RevenueStore` in route `providers` (state dies with the route) and replace the revenue stub route in `src/app/app.routes.ts` with `loadChildren` of `revenue.routes`

### Story i18n

- [ ] FE-T128 [US2] Add the P2 namespaces to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: `PERIOD` (today, last7, last30, thisMonth, custom, apply, cancel, from, to, and the four range error messages), `CHART` (empty, noData, tableFallback, legend labels), `REVENUE` (title, totalInclVat, totalExclVat, vatAmount, payingRestaurants, failedPayments, revenueOverTime, revenueByPaymentType, payment types New subscription / Renewal / Plan change / Add-on, emptyPeriod); wording never uses the forbidden word and the net amount concept is absent here

### Jest tests

- [ ] FE-T129 [P] [US2] Spec `src/app/shared/models/period.spec.ts`: presets from Cairo today, default `30d`, 366 accepted and 367 rejected, single day accepted, end before start, future end, invalid custom keeps the previous period, `SuperAdmin.Range.*` mapping, preset falls back to `30d` on invalid custom input
- [ ] FE-T130 [P] [US2] Spec `src/app/pages/revenue/mock/revenue-mock.service.spec.ts`: 1,140.00 incl. VAT gives 1,000.00 excl. and 140.00 VAT, `inclVat = exclVat + vatAmount` for every checked period, sum of points equals the summary, only Paid payments count, failed attempts counted per attempt and never in revenue, zero-amount rows not counted as paying restaurants, `byPaymentType` sums to `exclVat`, granularity thresholds 31 and 120 days, empty period gives zeros, range errors, failure flag
- [ ] FE-T131 [P] [US2] Spec `src/app/pages/revenue/revenue.mappers.spec.ts` and `revenue.store.spec.ts`: chart inputs, cancel on period change, per-card errors do not blank the others, empty state, retry reloads only the failed card, no refund/net income/product field exposed by the store
- [ ] FE-T132 [P] [US2] Spec `src/app/pages/revenue/revenue-api.token.spec.ts` (token wiring) and `revenue-http.service.spec.ts` (URLs, query params, no granularity sent, Result unwrapped)
- [ ] FE-T133 [P] [US2] Component specs for `app-period-filter`, `app-stat-tile`, `app-list-state`, `app-viz-card` (files beside each component under `src/app/shared/components/`) and the chart config builders `line-chart.config.spec.ts` and `bar-chart.config.spec.ts` (pure functions, no canvas): inline range errors, Apply-only commit, state rendering, Retry output, status labelled in text
- [ ] FE-T134 [P] [US2] Component spec `src/app/pages/revenue/revenue.page.spec.ts`: renders the five figures and two charts, the word "profit" and any refund or net income label are absent in both languages, per-card error with Retry

### Verification and checkpoint

- [ ] FE-T135 [US2] Verify the story in the browser with the Chrome DevTools MCP against `specs/001-superadmin-portal/quickstart.md` (P2 Platform revenue scenarios 1-6): default Last 30 days, VAT figures, failed attempts, two charts and the payment-type split, custom range rules (end before start, 367 days rejected, 366 and single day accepted), empty period and a failing card with Retry, Arabic RTL and English LTR with Latin digits, 375 px width, Lighthouse accessibility score noted
- [ ] FE-T136 [US2] Checkpoint: story complete and committed (conventional commit with scope, for example `feat(revenue): platform revenue dashboard`) after `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass and the P2 tasks in `specs/001-superadmin-portal/tasks.md` are ticked

---

## Phase 5: User Story 3 - Restaurants sales dashboard (Priority: P3)

**Goal**: page 2 compares sales and net sales across restaurants for a period and a currency (default EGP), with search, a synchronized multi-select filter, a branch filter for a single restaurant, the top-4-plus-average line rules and totals.

**Independent Test**: on sample data with 10+ restaurants (some with branches, some with zero sales, one USD) verify the line rules for 0, 1, 2-4 and 5+ selected restaurants, the currency filter and the hourly chart for Today (quickstart "P3 Restaurants sales" 1-5). Depends only on Phase 1 and Phase 2; reuses the period model and chart widgets from Phase 4 (shared widget tasks: pull them forward if building out of order). Builds the restaurant-options domain, picker and currency select that P4 reuses.

### Mock data and mock service

- [ ] FE-T137 [US3] Create `src/app/shared/services/restaurant-options/restaurant-options-api.types.ts`: `RestaurantOption` (`id`, `nameAr`, `nameEn`, `currency`, `branchCount`; `Restaurants/Search` rows omit `branchCount`), `BranchOption` (`id`, `nameAr`, `nameEn`) and the `RestaurantOptionsApi` interface (`search(q)`, `getOptions()` with ETag/304 semantics, `getBranches(restaurantId)`)
- [ ] FE-T138 [US3] Create the shared restaurant seed `src/app/core/mocks/seed/restaurants-seed.ts`: 40 restaurants with GUID ids, some Arabic-only or English-only names (nullable names), some with and without branches (and branch lists), free and paid, zero-sales restaurants, one or two in USD including "Dollar Diner", plus the reserved names "Failing Grill" and "Empty Kitchen"; deterministic from `seeded-random.ts` and reused by the P4 and P5 mocks
- [ ] FE-T139 [US3] Create `src/app/shared/services/restaurant-options/mock/restaurant-options-mock.service.ts`: `RestaurantOptionsMockService implements RestaurantOptionsApi`: `search` with `arabic-normalize` (min 1 character, at most 10 suggestions, returns `currency`, term `zzz` returns no suggestions), `getOptions` (every active restaurant, simulated ETag so a repeat call can return 304), `getBranches` (404 `Restaurant.NotFound` for unknown ids)
- [ ] FE-T140 [US3] Create `src/app/pages/restaurants-sales/restaurants-sales-api.types.ts`: `SalesRequest` (`from`, `to`, `currency`, `restaurantIds` max 200, `branchIds` max 50), `SalesLine` (`key`, `kind` = `restaurant`|`average`, `restaurantId?`, `nameAr?`, `nameEn?`, `salesPoints`, `netSalesPoints`, `totalSales`, `totalNetSales`), `SalesResult` (`currency`, `granularity` = `day`|`hour`, `labels`, `series`, `averageOf`, `totals {sales, netSales}`) and the `RestaurantsSalesApi` interface (`getSales(request)`)
- [ ] FE-T141 [US3] Create `src/app/pages/restaurants-sales/sales-lines.ts`: the pure line-selection rule (data-model "Sales line selection"): none selected gives top 4 by net sales (only restaurants with sales) plus one average line for the other restaurants with sales; one gives that restaurant only, scoped to the picked branches, shown even with zero sales; 2 to 4 gives one line each, no average; more than 4 gives the top 4 of the selection plus an average of the remaining selected restaurants with sales; ranking by net sales over the whole period, ties by name then id; `SalesResult.averageOf` excludes zero-sales restaurants and no average line when it is 0
- [ ] FE-T142 [P] [US3] Create `src/app/pages/restaurants-sales/mock/restaurants-sales-mock.data.ts`: per restaurant and branch daily and hourly sales, refunds (by processed date) and recorded expenses for 12 months in the restaurant currency from the shared restaurant seed, including zero-sales restaurants, deterministic, relative to `mockNow()`
- [ ] FE-T143 [US3] Create `src/app/pages/restaurants-sales/mock/restaurants-sales-mock.service.ts`: `getSales` filters restaurants by the requested `currency` (a restaurant id of another currency returns 400 `CurrencyMismatch`, never converted), applies `sales-lines.ts`, `granularity` `hour` with 24 labels `00:00..23:00` when `from == to` else `day` Cairo dates, net sales = sales minus refunds minus expenses (may be negative), totals cover the whole selection not only the drawn lines, enforces the 200/50 limits, range validation via `mock-range.ts`, reserved failure trigger

### Real HTTP services

- [ ] FE-T144 [P] [US3] Create `src/app/shared/services/restaurant-options/restaurant-options-http.service.ts`: `GET SuperAdmin/Restaurants/Search`, `GET SuperAdmin/Restaurants/Options` (sends `If-None-Match` and handles 304 by returning the cached list), `GET SuperAdmin/Restaurants/{id}/Branches`
- [ ] FE-T145 [P] [US3] Create `src/app/pages/restaurants-sales/restaurants-sales-http.service.ts`: `POST SuperAdmin/Dashboard/RestaurantsSales` (read-only POST body `SalesRequest`, not auto-retried), `unwrap` the Result, maps `CurrencyMismatch` to `ApiError`

### Interfaces and InjectionTokens

- [ ] FE-T146 [US3] Create `src/app/shared/services/restaurant-options/restaurant-options-mock-active.ts` and `restaurant-options-api.ts` exporting `RESTAURANT_OPTIONS_API` (mock or HTTP by flag)
- [ ] FE-T147 [US3] Create `src/app/pages/restaurants-sales/restaurants-sales-mock-active.ts` and `restaurants-sales-api.ts` exporting `RESTAURANTS_SALES_API` (mock or HTTP by flag)

### Shared widgets built here (reused by P4)

- [ ] FE-T148 [P] [US3] Create `src/app/shared/components/currency-select/currency-select.component.ts` (`app-currency-select`, `model()` currency, `input()` list of currencies): `p-select` with default `EGP`, currencies built by the caller from the distinct values of the options list
- [ ] FE-T149 [US3] Create `src/app/shared/components/restaurant-picker/restaurant-picker.component.ts` (`app-restaurant-picker`): search-as-you-type box (`p-autocomplete`) emitting the typed query and showing suggestions with Arabic and English names, "no results" suggestion state, and a filter button (`p-multiselect` or popover list) with checkboxes over the full restaurant list; both bound to ONE selected-ids `model()` so they stay synchronized by construction; branch picks never appear in the search box

### Store

- [ ] FE-T150 [US3] Create `src/app/pages/restaurants-sales/restaurants-sales.store.ts` (selection part): page-scoped state `SalesSelection` (`currency` default `EGP`, `restaurantIds: Set`, `branchIds: Set`); loads `Restaurants/Options` once per session; derives the currency list and the offered restaurants for the selected currency; changing the currency drops restaurants of another currency and clears branch picks; branch picks exist only while exactly one restaurant is selected and its `branchCount > 0` and are cleared otherwise
- [ ] FE-T151 [US3] In `src/app/pages/restaurants-sales/restaurants-sales.store.ts` add the search stream: 250 ms debounce, minimum 1 character, `switchMap` cancelling stale calls, 10 suggestions, results filtered to the selected currency, empty-suggestions state for no match
- [ ] FE-T152 [US3] In `src/app/pages/restaurants-sales/restaurants-sales.store.ts` add the data load: applied `Period` (default `30d`), `Resource` for the sales result and totals built from selection plus period plus currency, cancel on change, per-card loading and error with Retry, hourly labels when the result `granularity` is `hour`, a `CurrencyMismatch` error drops the offending id and reloads

### Components and routes

- [ ] FE-T153 [P] [US3] Create `src/app/pages/restaurants-sales/branch-filter/branch-filter.component.ts` (`app-branch-filter`): multi-select of the branches of the single selected restaurant, rendered only when the store says it applies
- [ ] FE-T154 [US3] Create `src/app/pages/restaurants-sales/restaurants-sales.page.ts` + `restaurants-sales.page.html`: toolbar with `app-currency-select`, `app-restaurant-picker`, `app-branch-filter` and `app-period-filter`; two `app-viz-card` line charts (Sales and Net sales, average line dashed) from `sales-lines` output; two stat tiles for total sales and total net sales in the selected currency through `money`; empty state for a period without sales; independent loading and Retry per chart and totals
- [ ] FE-T155 [US3] Create `src/app/pages/restaurants-sales/restaurants-sales.routes.ts` providing the store and tokens, and replace the restaurants-sales stub route in `src/app/app.routes.ts` with `loadChildren`

### Story i18n

- [ ] FE-T156 [US3] Add the `SALES` namespace to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: title, currency, searchPlaceholder, filter, selected, noResults, branchFilter, salesChart, netSalesChart, totalSales, totalNetSales, average ("average of the other restaurants"), emptyPeriod, the hourly axis caption; net amount named net sales; the forbidden word never used

### Jest tests

- [ ] FE-T157 [P] [US3] Spec `src/app/pages/restaurants-sales/sales-lines.spec.ts`: 0 selected (top 4 plus average, zero-sales excluded from the average, no average line when none remain), 1 selected (branch scoped, shown with zero sales), 2 to 4 (no average), more than 4 (top 4 of the selection plus average of the rest), ties by name then id, ranking by net sales, negative net sales
- [ ] FE-T158 [P] [US3] Spec `src/app/pages/restaurants-sales/mock/restaurants-sales-mock.service.spec.ts`: currency filter (EGP default lists only EGP restaurants, USD shows "Dollar Diner", no conversion, `CurrencyMismatch`), daily versus hourly labels, net sales formula, totals at least the drawn lines, 200/50 limits, range errors
- [ ] FE-T159 [P] [US3] Spec `src/app/pages/restaurants-sales/restaurants-sales.store.spec.ts`: selection sync between search and filter, branch filter only for one restaurant with branches, picks cleared when the selection changes, currency change drops other-currency restaurants, 250 ms debounce and stale-response cancellation, per-card errors independent, `CurrencyMismatch` drops the id
- [ ] FE-T160 [P] [US3] Spec `src/app/shared/services/restaurant-options/restaurant-options-mock.service.spec.ts` and `restaurant-options-api.token.spec.ts` plus `src/app/pages/restaurants-sales/restaurants-sales-api.token.spec.ts`: Arabic and English match, `zzz` empty, `Options` ETag/304, 10 suggestion cap, token wiring by flag
- [ ] FE-T161 [P] [US3] Component specs `src/app/shared/components/restaurant-picker/restaurant-picker.component.spec.ts`, `currency-select.component.spec.ts`, `src/app/pages/restaurants-sales/branch-filter/branch-filter.component.spec.ts` and `restaurants-sales.page.spec.ts`: two-way sync, no results state, default EGP, totals match chart data, "profit" absent

### Verification and checkpoint

- [ ] FE-T162 [US3] Verify the story in the browser with the Chrome DevTools MCP against `specs/001-superadmin-portal/quickstart.md` (P3 Restaurants sales scenarios 1-5): currency switch EGP/USD, per-letter search in Arabic and English, search to filter sync both ways, branch filter appearance and clearing, line rules for none/one/2-4/5+, both charts and totals, Today gives 24 hourly points, loading/empty/error states, RTL and LTR at 375 px and desktop
- [ ] FE-T163 [US3] Checkpoint: story complete and committed (conventional commit with scope, for example `feat(sales): restaurants sales dashboard`) after `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass and the P3 tasks in `specs/001-superadmin-portal/tasks.md` are ticked

---

## Phase 6: User Story 4 - Users dashboard (Priority: P4)

**Goal**: page 3 shows customer accounts (per restaurant), owners, staff, platform users, new sign-ups, an independent paid/free card, a sign-ups chart and a filterable, paged users table of owners, staff and platform users (never customers).

**Independent Test**: on sample data with multi-role, blocked and null-field users verify the counts, the sign-ups chart, every table filter, that no customer is listed and that a slow or failing paid/free card never delays the rest (quickstart "P4 Users" 1-5). Depends only on Phase 1 and Phase 2; reuses the period model and chart widgets (Phase 4) and the restaurant-options domain (Phase 5) for the restaurant filter: if building out of order, pull those shared tasks forward.

### Mock data and mock service

- [ ] FE-T164 [US4] Create `src/app/pages/users/users-api.types.ts`: `UsersSummary` (`from`, `to`, `counts {customerAccounts, restaurantOwners, restaurantStaff, platformUsers}`, `newSignUps`), `PlanSummary` (`paidRestaurantUsers`, `freeRestaurantUsers`, `asOf`), `SignUpSeries` (`granularity`, `points {date, count}`), `UserRow` (`id`, `name?`, `email?`, `roles`, `restaurantId?`, `restaurantNameAr?`, `restaurantNameEn?`, `signUpDate?`, `isBlocked`), `UsersQuery` (`q`, `userType` never `Customer`, `roles`, `restaurantId`, `plan`, `signedUpFrom`, `signedUpTo`, `isBlocked`, `pageNumber`, `pageSize`, `sortBy`, `sortDir`), the role-code list (`SystemOwner`, `SystemAdmin`, `SystemSupport`, `RestaurantOwner`, `RestaurantManager`, `RestaurantHR`, `RestaurantCashier`, `RestaurantWaiter`, `BranchManager`, `BranchFloorSupervisor`) and the `UsersApi` interface
- [ ] FE-T165 [US4] Create `src/app/pages/users/mock/users-mock.data.ts`: about 300 seeded users linked to the shared restaurant seed in `src/app/core/mocks/seed/restaurants-seed.ts`: owners, staff, platform users (null restaurant fields), a user with three roles (`RestaurantManager`, `RestaurantHR`, `BranchManager`), blocked users, users with really `null` `name`, `email` or `signUpDate`; customer accounts only as an aggregate count per restaurant (no customer rows exist); no phone, mobile, national id, PIN, last login or usage time fields
- [ ] FE-T166 [US4] Create `src/app/pages/users/mock/users-mock.service.ts` (summary and sign-ups): `getSummary` with the four counts and `newSignUps` for the period, `getSignUps` with server-chosen granularity, sum of counts equal to `newSignUps`, range validation through `mock-range.ts`
- [ ] FE-T167 [US4] In `src/app/pages/users/mock/users-mock.service.ts` implement `getPlanSummary`: takes about 6 s through `respond`, fails with 500 while `sa.mock.planSummaryFail` is set, `paid + free = restaurantOwners + restaurantStaff` approximately (paid/free from the restaurant plan, never from the user)
- [ ] FE-T168 [US4] In `src/app/pages/users/mock/users-mock.service.ts` implement `search`: server paging (`{items, pageNumber, pageSize, totalCount}`), search over name and email with `arabic-normalize`, filters by user type (never customers), role (matches users holding that role among others), restaurant, paid or free (the slow path, same ~6 s delay), sign-up date range (both ends or none, `to <= today`, no 366 cap), `isBlocked`, sort by `name` or `signUpDate` with `id` tiebreak

### Real HTTP service

- [ ] FE-T169 [US4] Create `src/app/pages/users/users-http.service.ts`: `UsersHttpService implements UsersApi` for `GET SuperAdmin/Users/Summary`, `Users/PlanSummary` (sets the `LONG_TIMEOUT` context token), `Users/SignUps`, `Users/Search` (query params from `UsersQuery`, `roles` as repeated values, always sends `pageNumber` and `pageSize`)

### Interface and InjectionToken

- [ ] FE-T170 [US4] Create `src/app/pages/users/users-mock-active.ts` and `src/app/pages/users/users-api.ts` exporting `USERS_API` (mock or HTTP by flag)

### Shared widget built here (reused by P5)

- [ ] FE-T171 [US4] Create `src/app/shared/components/paginator/paginator.component.ts` (`app-paginator`): wraps `p-paginator` with `pageNumber`/`pageSize` models, page-size choices `PAGE_SIZES` (10, 20 default, 50), total count, logical-property layout

### Store

- [ ] FE-T172 [US4] Create `src/app/pages/users/users.store.ts` (cards): page-scoped store with the applied `Period`; independent `Resource`s for `UsersSummary` and `SignUpSeries` cancelled on period change; `PlanSummary` is its own `Resource` started in parallel, takes no period, is NOT reloaded by a period change, has its own skeleton, long timeout and Retry, and a slow or failing `PlanSummary` never delays or blocks the other cards or the table (SC-017)
- [ ] FE-T173 [US4] In `src/app/pages/users/users.store.ts` add the table state: `UsersQuery` signals, search with 400 ms debounce, `distinctUntilChanged` and reset to page 1, filters applied immediately (the date range only when both ends are chosen, a clear-all action), cancel of the previous table call on any change, the table waits only on its own plan filter (shows its loading state, previous rows dimmed), `pageSize` default 20, never exposes a customer record

### Components and routes

- [ ] FE-T174 [US4] Create `src/app/pages/users/users-figures/users-figures.component.ts` (`app-users-figures`): stat tiles for customer accounts (labelled "customer accounts" with a per-restaurant hint), restaurant owners, restaurant staff, platform users and new sign-ups in the period; no usage time or last-login tile
- [ ] FE-T175 [US4] Create `src/app/pages/users/plan-summary-card/plan-summary-card.component.ts` (`app-plan-summary-card`): the paid and free restaurant-user counts with the `asOf` time, its own skeleton, error-with-Retry that reloads only this card
- [ ] FE-T176 [US4] Create `src/app/pages/users/users-table/users-table.component.ts` (`app-users-table`, PrimeNG lazy `p-table` + `app-paginator`): columns name, email, roles (every role as a chip, unknown or legacy codes raw), restaurant (localized name, "not applicable" for platform users), sign-up date through `appDate`, status with a text label (Active when not `isBlocked`, Blocked otherwise); `null` name, email or sign-up date shown as "not available"; `app-list-state` for empty, loading, error; horizontally scrollable on mobile
- [ ] FE-T177 [US4] Create `src/app/pages/users/users-filters/users-filters.component.ts` (`app-users-filters`): search box, user type select (owner, staff, platform user; no customer), role multi-select from the role-code list, restaurant select fed by `RESTAURANT_OPTIONS_API`, paid or free select, sign-up date range (`p-datepicker` range, both ends or none), active or blocked select, and a clear-all button
- [ ] FE-T178 [US4] Create `src/app/pages/users/users.page.ts` + `users.page.html` composing `app-period-filter`, `app-users-figures`, `app-plan-summary-card`, a sign-ups `app-viz-card` with `app-line-chart`, `app-users-filters` and `app-users-table`, each section with independent loading, empty and error-with-Retry; and `src/app/pages/users/users.routes.ts` providing the store and replacing the users stub route in `src/app/app.routes.ts`

### Story i18n

- [ ] FE-T179 [US4] Add the `USERS` namespace to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: title, figures (customerAccounts with the per-restaurant note, restaurantOwners, restaurantStaff, platformUsers, newSignUps), paid and free card texts, signUpsChart, table headers, roles (all ten codes), status Active/Blocked, userType choices, plan paid/free, filters, clearAll, notAvailable and notApplicable use `COMMON`, noMatchingUsers; no last-login or usage-time wording

### Jest tests

- [ ] FE-T180 [P] [US4] Spec `src/app/pages/users/mock/users-mock.service.spec.ts`: counts, sign-ups sum equals `newSignUps`, no customer row ever returned, all three roles of the multi-role user, `isBlocked`, null name/email/signUpDate stay `null`, platform users have null restaurant, role filter finds `RestaurantHR` user, plan filter slow path, sort tiebreak, paging shape, no forbidden fields (phone, national id, PIN, last login)
- [ ] FE-T181 [P] [US4] Spec `src/app/pages/users/users.store.spec.ts`: slow and failing `PlanSummary` leaves `UsersSummary`, sign-ups and the table untouched, own Retry, period change does not reload `PlanSummary`, 400 ms debounce and reset to page 1, filters combine, clear-all resets, cancel on change, plan filter waits only the table, no store exposes a customer record
- [ ] FE-T182 [P] [US4] Spec `src/app/pages/users/users-api.token.spec.ts` and `users-http.service.spec.ts`: token wiring by flag, `PlanSummary` sets `LONG_TIMEOUT`, query params, repeated `roles`, always sends paging
- [ ] FE-T183 [P] [US4] Component specs `users-figures.component.spec.ts`, `plan-summary-card.component.spec.ts`, `users-table.component.spec.ts`, `users-filters.component.spec.ts` and `paginator.component.spec.ts` (files beside each component under Â`src/app/pages/users/Â` and Â`src/app/shared/components/paginator/Â`): customer label, own skeleton and Retry, "not available" and "not applicable" cells, every role shown, Blocked label, clear-all, page size choices

### Verification and checkpoint

- [ ] FE-T184 [US4] Verify the story in the browser with the Chrome DevTools MCP against `specs/001-superadmin-portal/quickstart.md` (P4 Users scenarios 1-5): figures, the paid/free card skeleton for about 6 s while the rest loads at once, the failure flag showing Retry in that card only, sign-ups chart follows the period, every table filter and clear-all, multi-role and blocked and null-field users, platform users "not applicable", no customer rows and no last-login column, RTL and LTR at 375 px
- [ ] FE-T185 [US4] Checkpoint: story complete and committed (conventional commit with scope, for example `feat(users): users dashboard`) after `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass and the P4 tasks in `specs/001-superadmin-portal/tasks.md` are ticked

---

## Phase 7: User Story 5 - Restaurants directory (Priority: P5)

**Goal**: page 4 lists restaurants as cards or rows (remembered view, search, paging) and opens one to show its details read-only: Basics, Branches, Settings, Current plan, Menu counts, Devices, Shifts and expenses (own period), with a view-only zones map.

**Independent Test**: browse the sample list in both views, search, page, open restaurants including "Empty Kitchen" and "Failing Grill", review every section and confirm no forbidden data appears (quickstart "P5 Restaurants directory" 1-8). Depends only on Phase 1 and Phase 2; reuses the period model, list-state and paginator (shared widgets from Phases 4 and 6: pull forward if building out of order).

### Contracts, storage key and mock data

- [ ] FE-T186 [US5] Create `src/app/pages/restaurants/restaurants-api.types.ts`: `RestaurantListItem` (`id`, `nameAr?`, `nameEn?`, `logoUrl?`, `planNameAr?`, `planNameEn?`, `isPaid`, `isActive`, `branchCount`), the list query (`q`, `pageNumber`, `pageSize`) and the `RestaurantsApi` interface (`getList`, `getDetails(id)`, `getFinancials(id, period)`)
- [ ] FE-T187 [US5] Create `src/app/pages/restaurants/restaurant-details.types.ts`: `RestaurantDetails`, `Basics` (including the six named social links `facebook`, `instagram`, `x`, `youtube`, `snapchat`, `tiktok`, `cuisine`, `priceRange`, `businessType`, `domain`, `subdomain`), `OrderingSettings` (`paymentTiming` = `PayLater`|`PayFirst`, `payFirstHoldMinutes`), `Settings` (`taxRatePercent` always 14), `Branch` (the four flags, `latitude?`, `longitude?`, `workSchedule[7]`, `delivery`, `deliveryZones` and the contract spelling `governerateName`), `WorkDay` (`day` = `SAT`..`FRI`, `from?`, `to?`, `is24Hours`), `BranchDelivery`, `DeliveryZone`, `CurrentPlan` (`productNameAr`, `productNameEn`, `isPaid`), `MenuCounts`, `Device` (`appType` = `Pos`|`Kds`, `deviceType` = `Mobile`|`Pc`, `isActive`, `activatedAt?`, `deactivatedAt?`); no gallery, plan limits, dine-in, accepting-orders or scheduled-orders flags; no forbidden fields
- [ ] FE-T188 [P] [US5] Create `src/app/pages/restaurants/restaurant-financials.types.ts`: `Financials` (`from`, `to`, `currency`, `shifts`, `expenses`, `totals {shiftCount, totalSales, expensesTotal}`, `isTruncated`), `Shift` (`status` = `Open`|`Closed`|`PendingApproval`, `openedByName`, `openedAt`, `closedAt?`, `openingCash`, `closingCash?`, `expectedCash?`, `difference?`, `differenceNote?`, `cashSales`, `nonCashSales`, `reviewedByName?`; no closer field) and `Expense` (`date`, `categoryName?`, `amount`, `notes?`)
- [ ] FE-T189 [P] [US5] Add `view: 'sa_view'` to `STORAGE_KEYS` in `src/app/core/storage/storage-keys.ts` (cards or rows on the restaurants page; the only new persisted key)
- [ ] FE-T190 [US5] Create `src/app/core/mocks/seed/restaurant-details-seed.ts`: per seeded restaurant (ids from `restaurants-seed.ts`) a details record: basics with all six social links, logo URL or null, ordering settings, settings (currency, `enableTax`, online payment, cash on delivery, under construction), branches with the four flags, a 7-row `workSchedule` (one branch with one 24-hour day, one closed day with null times, one overnight day with `from` later than `to`), delivery fee (0 when off) and `maximumDeliveryDistance` in metres, one branch with one main delivery zone and one excluded area, devices of both app types including "Old KDS" (inactive, `deactivatedAt` set), menu counts, `currentPlan` (product name Ja3an or Ja3an Connect, paid or free, one lapsed restaurant with `isPaid` false), "Empty Kitchen" with no branches, devices or shifts
- [ ] FE-T191 [P] [US5] Create `src/app/core/mocks/seed/restaurant-financials-seed.ts`: shifts in every status (Open, Closed, PendingApproval, one reviewed) with expected cash, difference and note, cash and non-cash sales, and expenses with category, amount and notes per seeded restaurant, dates relative to `mockNow()`, no closer field

### Mock service

- [ ] FE-T192 [US5] Create `src/app/pages/restaurants/mock/restaurants-mock.service.ts` (list): `getList` server paged with `arabic-normalize` search over names, plan product name plus `isPaid` (no subscription gives null names and `isPaid` false), `isActive`, `branchCount`, paging shape
- [ ] FE-T193 [US5] In `src/app/pages/restaurants/mock/restaurants-mock.service.ts` implement `getDetails`: whitelist DTO from the seed (404 `Restaurant.NotFound` for unknown ids), "Failing Grill" fails with 500, never includes provider credentials, KYC, tokens, token hashes, IP or MAC, `networkInfo`, script content, raw payment payloads, PIN codes or customer data
- [ ] FE-T194 [US5] In `src/app/pages/restaurants/mock/restaurants-mock.service.ts` implement `getFinancials`: range validation through `mock-range.ts`, shifts and expenses within the period, `totals`, a 1000-row cap with `isTruncated`, "Failing Grill" fails, "Empty Kitchen" returns empty arrays

### Real HTTP service

- [ ] FE-T195 [P] [US5] Create `src/app/pages/restaurants/restaurants-http.service.ts`: `RestaurantsHttpService implements RestaurantsApi` for `GET SuperAdmin/Restaurants/List` (always sends paging), `GET SuperAdmin/Restaurants/{id}/Details`, `GET SuperAdmin/Restaurants/{id}/Financials` (`from`, `to`)

### Interface and InjectionToken

- [ ] FE-T196 [US5] Create `src/app/pages/restaurants/restaurants-mock-active.ts` and `src/app/pages/restaurants/restaurants-api.ts` exporting `RESTAURANTS_API` (mock or HTTP by flag)

### Mappers, pipe and map widget

- [ ] FE-T197 [P] [US5] Create `src/app/shared/pipes/km-from-metres.pipe.ts` (name `kmFromMetres`): metres to kilometres with Latin digits and the km word from i18n (for example 8000 shows "8 km"; `BranchDelivery.maximumDeliveryDistance` unit is an open question, plan Q1); a one-line change if the unit differs
- [ ] FE-T198 [P] [US5] Create `src/app/pages/restaurants/restaurants.mappers.ts`: pure view-model helpers: working-hours row state (hours, "24 hours" when `WorkDay.is24Hours`, "Closed" when `from` and `to` are null, overnight when `from` is later than `to`), localized-name fallback (show the available value when one language is missing), delivery fee shown as 0 when the fee is off, device active display from the derived `Device.isActive`
- [ ] FE-T199 [P] [US5] Create `src/app/shared/components/zones-map/map-adapter.ts`: the `MapAdapter` interface (create map in a container, set view, draw polygons with excluded areas as holes, set and move a marker, `clicked$` output, destroy) and an `InjectionToken`; specs depend only on this interface
- [ ] FE-T200 [US5] Create `src/app/shared/components/zones-map/leaflet-map.adapter.ts` and `zones-map.component.ts` (`app-zones-map`): the Leaflet implementation, imported only through a dynamic `import('leaflet')` inside an `@defer` block so Leaflet stays in a lazy chunk, attaching the lazy `leaflet` stylesheet and marker images from `assets/leaflet`; read-only delivery-zone polygons and the branch point; empty-state text for a branch without zones; no drawing, no vertex editing, no zone controls

### Store

- [ ] FE-T201 [US5] Create `src/app/pages/restaurants/restaurants-list.store.ts`: page-scoped list state: view mode (`cards` default, `rows`) read and written to `sa_view`, search with 400 ms debounce and reset to page 1, `pageNumber`, `pageSize` (default 12 for cards, 20 for rows, choices from `PAGE_SIZES`), `Resource` with cancel on change, reloads once on a logo image error (a presigned logo URL may expire)
- [ ] FE-T202 [US5] Create `src/app/pages/restaurants/restaurant-details.store.ts`: loads `RestaurantDetails` for `:restaurantId` as one `Resource` with section selectors (basics, branches, settings, plan, menu counts, devices) so each section renders its own empty or error state and Retry (a failed section call shows the error only in that section); `refresh()` for the edit mode of Phase 8
- [ ] FE-T203 [US5] Create `src/app/pages/restaurants/restaurant-financials.store.ts`: `Financials` `Resource` with its OWN `Period` (default `30d`); changing it reloads only this section; exposes `isTruncated` for the "showing the newest" hint

### Components and routes

- [ ] FE-T204 [P] [US5] Create `src/app/pages/restaurants/restaurant-card/restaurant-card.component.ts` (`app-restaurant-card`) and `restaurant-row/restaurant-row.component.ts` (`app-restaurant-row`): logo with a placeholder when missing, name in the current language (fallback to the other), plan = product name plus Paid or Free text label (no plan name when none), active status as text, branch count; both link to `/restaurants/:restaurantId`
- [ ] FE-T205 [US5] Create `src/app/pages/restaurants/restaurants-list.page.ts` + `restaurants-list.page.html`: search box, cards/rows toggle (`p-selectbutton`), the list with `app-list-state` (loading, error with Retry, empty), `app-paginator` with page count and total
- [ ] FE-T206 [US5] Create the details section `src/app/pages/restaurants/sections/basics-section.component.ts` (`app-basics-section`, `mode` input `'view'|'edit'`, read-only here): names, descriptions, one logo, call-center number, the six social links, domain/subdomain, cuisine, price range, business type, ordering settings (offers delivery, offers pickup, payment timing with the pay-first hold minutes, online payment, cash on delivery, under construction)
- [ ] FE-T207 [US5] Create `src/app/pages/restaurants/sections/branches-section.component.ts` (`app-branches-section`): per branch name, address, phone, the four flags (online ordering disabled, pickup disabled, delivery disabled, busy) as labelled text, city/governorate/country, main and disabled, delivery fee and maximum distance through `kmFromMetres`, and `app-zones-map`; hosts the working-hours view below
- [ ] FE-T208 [P] [US5] Create `src/app/pages/restaurants/sections/working-hours-view.component.ts` (`app-working-hours-view`): seven rows Saturday to Friday using the mapper (from/to, "24 hours", "Closed", overnight label), times with Latin digits
- [ ] FE-T209 [P] [US5] Create `src/app/pages/restaurants/sections/settings-section.component.ts` (`app-settings-section`): currency, the fixed 14% tax rate read-only text and the tax on/off state (no "tax included" option); and `plan-section.component.ts` (`app-plan-section`): product name plus Paid or Free, none shown as Free with no plan name
- [ ] FE-T210 [P] [US5] Create `src/app/pages/restaurants/sections/menu-counts-section.component.ts` (`app-menu-counts-section`: items and categories) and `devices-section.component.ts` (`app-devices-section`: name, app type POS/KDS, device type Mobile/PC, model, OS, app version, last seen, active state label, activated at, deactivated at; no token, IP or MAC)
- [ ] FE-T211 [US5] Create `src/app/pages/restaurants/sections/financials-section.component.ts` (`app-financials-section`): its own `app-period-filter`, shifts table (status label, opened by, opened at, closed at, opening cash, closing cash, expected cash, difference and its note, cash sales, non-cash sales, reviewer; never a "closed by"), expenses table (date, category, amount, notes), the "showing the newest" hint when `isTruncated`, per-section empty and error-with-Retry
- [ ] FE-T212 [US5] Create `src/app/pages/restaurants/restaurant-details.page.ts` + `restaurant-details.page.html`: header with the restaurant name and back link, the seven sections in order (Basics, Branches, Settings, Current plan, Menu counts, Devices, Shifts and expenses), read-only (no editing control anywhere), section anchors, per-section state
- [ ] FE-T213 [US5] Create `src/app/pages/restaurants/restaurants.routes.ts` with `''` (list) and `':restaurantId'` (details) providing the stores and `RESTAURANTS_API`, and replace the restaurants stub route in `src/app/app.routes.ts` with `loadChildren`

### Story i18n

- [ ] FE-T214 [US5] Add the `RESTAURANTS` namespace to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: title, view toggle, search, plan labels (paid, free, none), active/inactive, branchCount, section titles, Basics labels (callCenter, six social networks, cuisine, price range, business type, ordering settings, payment timing PayLater/PayFirst, hold minutes), branch flags, working days SAT..FRI, "24 hours", "Closed", overnight, zones empty, delivery fee and max distance (km), Settings (currency, tax 14%, tax on/off), device fields and app/device types, shift statuses Open/Closed/Pending approval, shift and expense fields, truncated hint

### Jest tests

- [ ] FE-T215 [P] [US5] Spec `src/app/pages/restaurants/mock/restaurants-mock.service.spec.ts`: plan product name plus paid/free, no subscription means free with null names, whitelist details (a recursive forbidden-field walk over mock output: credentials, KYC, device tokens and hashes, IP, MAC, `networkInfo`, script content, raw payloads, PIN, phone, mobile, `national_id`, customer data), no gallery, plan-limit, dine-in or accepting flags, 7 work-schedule rows in `SAT..FRI` order, financials period and `isTruncated`, "Failing Grill" errors, "Empty Kitchen" empty
- [ ] FE-T216 [P] [US5] Spec `src/app/pages/restaurants/restaurants.mappers.spec.ts` and `src/app/shared/pipes/km-from-metres.pipe.spec.ts`: 24 hours, closed, overnight (`from` later than `to`), fee 0 when off, 8000 m shows 8 km, derived device active, name fallback when one language is missing
- [ ] FE-T217 [P] [US5] Specs for the stores `restaurants-list.store.spec.ts`, `restaurant-details.store.spec.ts` and `restaurant-financials.store.spec.ts` beside each store under Â`src/app/pages/restaurants/Â`: view persisted in `sa_view` and default cards, 400 ms debounce and reset to page 1, one failed section does not blank the others, financials period independent of other sections
- [ ] FE-T218 [P] [US5] Specs `src/app/pages/restaurants/restaurants-api.token.spec.ts` (wiring by flag), `restaurants-http.service.spec.ts` (URLs and params) and `src/app/shared/components/zones-map/zones-map.component.spec.ts` (uses a fake `MapAdapter`, no real Leaflet; empty state, read-only, polygons passed through)
- [ ] FE-T219 [P] [US5] Component specs for `restaurant-card`, `restaurant-row`, `restaurants-list.page`, `basics-section`, `branches-section`, `financials-section` and `restaurant-details.page` (beside each component under `src/app/pages/restaurants/`): placeholder logo, plan text label, no editing control in read-only mode, no "closed by" column, every section shows its own empty or error state, no forbidden data rendered

### Verification and checkpoint

- [ ] FE-T220 [US5] Verify the story in the browser with the Chrome DevTools MCP against `specs/001-superadmin-portal/quickstart.md` (P5 Restaurants directory scenarios 1-8): cards/rows toggle remembered after reload, search and paging, every details section, working hours (24 hours, Closed, overnight), delivery fee and km distance, zones map view-only, "Old KDS" inactive, shifts and expenses with their own period, "Empty Kitchen" and "Failing Grill" states, no forbidden data anywhere, RTL and LTR at 375 px
- [ ] FE-T221 [US5] Checkpoint: story complete and committed (conventional commit with scope, for example `feat(restaurants): restaurants directory and details`) after `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass and the P5 tasks in `specs/001-superadmin-portal/tasks.md` are ticked

---

## Phase 8: User Story 6 - Support requests and edit grants (Priority: P6)

**Goal**: page 5 lists support requests (the grant is the request) in two tables with status colours, tabs and counts; a super admin starts, continues or takes over a request, edits the restaurant on its behalf in edit mode within strict limits, and marks it done; changes and takeovers are listed.

**Independent Test**: with seeded requests in every status and age verify the status and colour rules, both tables, tabs and counts; run a full Start, edit, Done cycle; the takeover with a stale holder; expiry; location outside Egypt; a lapsed subscription still editable (quickstart "P6 Support requests and edit grants" 1-10).

**Dependency**: **P6 depends on P5**: edit mode reuses the restaurant details page, its section components, stores and the zones map (Phase 7), as well as Phase 1 (notifications) and Phase 2. P2 to P5 depend only on P1 and Foundational; P6 is the only story with a cross-story dependency.

### Contracts and pure rules

- [ ] FE-T222 [US6] Create `src/app/pages/support-requests/support-requests-api.types.ts`: `Grant` (`id`, `number`, restaurant fields flat on list items and a `restaurant {id, nameAr, nameEn}` object on the detail, `message`, `createdAt`, `expiresAt`, `status` = `New`|`InProgress`|`Done`|`Expired`, `isUrgent`, `holder {id, name}?`, `startedAt?`, `completedAt?`, `version`, `permissions {canStart, canContinue, canTakeOver, canComplete}` on the detail, `serverNow`), `GrantsNew` (`{serverNow, items}`), `GrantsAllPage` (paging shape plus `tabCounts {all, red, expired, new, inProgress, done}` and `serverNow`), `ChangeEntry` (`kind` = `Change`|`Start`|`TakeOver`|`Complete`, `area?`, `subArea?`, `action?`, `targetNameAr?`, `targetNameEn?`, `actor`, `at`, `takeOver {fromId, fromName, toId, toName}?`; no before/after values) and the `GrantsApi` interface (`getNew`, `getAll(query)`, `getGrant(id)`, `start(id, version)`, `takeOver(id, version, expectedHolderId)`, `complete(id, version)`, `getChanges(id)`)
- [ ] FE-T223 [P] [US6] Create `src/app/pages/restaurants/edit/grant-edit-api.types.ts`: `EditResponse<T>` (`{section, expiresAt}`), the request payloads for Basics (all fields, read-only members never sent), OrderingSettings (`confirmMenuOnly`), Logo (multipart file, returns `{logoUrl}`), Settings (`currency`, `enableTax`, `enableOnlinePayment`, `enableCashOnDelivery`, `restaurantUnderConstruction`; the tax rate never sent), Branch Info, WorkingHours (`days[7]`), Location (`latitude`, `longitude`, current `address` and `addressAr`), Delivery (`deliveryServiceAmount`, `maximumDeliveryDistance` in metres), Device name, and the `GrantEditApi` interface whose every method takes `grantId` and never a `restaurantId`
- [ ] FE-T224 [US6] Create `src/app/pages/support-requests/grant-rules.ts` (pure, no Angular imports): `deriveStatus(grant, now)`, `isUrgent(grant, now)` (New or InProgress, not expired, under 24 h left), `remaining(grant, now)`, `tableOf(grant, now)` (`new` when created under 72 h ago and New/InProgress, else `all`), `colourOf`, `compareForAllTable` (red soonest expiry first, Expired, New, InProgress, Done, ties newest first then id), `tabOf`, `tabCounts`; the 3-day table rule and the 7-day validity are independent functions; Done never red; Expired derived from `expiresAt` (`expiresAt = createdAt + 168 h`)
- [ ] FE-T225 [US6] Create `src/app/core/time/server-clock.service.ts`: `ServerClock` holds `offset = serverNow - Date.now()` updated from every response carrying `serverNow` and exposes a `now` signal ticking every 15 s that drives time-remaining labels and row moves between tables and tabs without a refresh; the viewer clock is never trusted for grant rules

### Mock data and mock services

- [ ] FE-T226 [US6] Create `src/app/pages/support-requests/mock/grants-mock.data.ts`: seeded grants using the `MOCK_GRANT_IDS` from `src/app/core/notifications/mock/notifications-mock.data.ts` and restaurants from the shared seed, relative to `mockNow()`: new 2 hours old, new 2.3 days old, new 6.2 days old (urgent, with its "1 day left" notification), new 3.5 days old (All table), in progress held by the mock user, in progress held by someone else, done, expired, a seeded lapsed-subscription restaurant request; messages in Arabic and English; `version` on each
- [ ] FE-T227 [US6] Create `src/app/pages/support-requests/mock/grants-mock.service.ts` (reads): `getNew` (unpaged, `serverNow`), `getAll` (server paged, ordered by `grant-rules`, `tabCounts` covering Table 2 members only, tab filter), `getGrant` with the caller `permissions`, 404 `Grant.NotFound`, `getChanges` (what, who, when, request number, no before/after values); expiry derived from time via the mock clock
- [ ] FE-T228 [US6] In `src/app/pages/support-requests/mock/grants-mock.service.ts` implement `start`: compare-and-set on `version` (a second Start from another mock session returns `Grant.StaleVersion`, an already started grant `Grant.AlreadyStarted` with `value.holder`, expired `Grant.Expired`, done `Grant.AlreadyDone`), replay by the holder returns the current detail with no new entry, writes a `Start` change entry carrying the request number and actor
- [ ] FE-T229 [US6] In `src/app/pages/support-requests/mock/grants-mock.service.ts` implement `takeOver`: requires `expectedHolderId` and `version` to match, the seeded request "held by someone else" reports `Grant.HolderChanged` (with `value.holder`) once via a per-grant flag then succeeds, `Grant.AlreadyHolder`, `Grant.NotInProgress` for Gray/Green/Expired, `Grant.Expired`, writes a `TakeOver` entry (from, to, when, request number), does not extend validity, creates the "request taken over" notification for the previous holder ONLY and pings the mock realtime source
- [ ] FE-T230 [US6] In `src/app/pages/support-requests/mock/grants-mock.service.ts` implement `complete` (holder only, compare-and-set on `version`, closes the grant, replay returns Done, a non-holder gets `Grant.NotHolder` as 403 with `value.holder`) and extend the local demo timer from `notifications-mock-realtime.ts` so it also creates a real new "New" grant that appears in Table 1
- [ ] FE-T231 [US6] Create `src/app/pages/restaurants/edit/mock/grant-edit-mock.service.ts` (guards and Basics group): shared check (holder, status InProgress, not expired, never the restaurant subscription) before every write; `updateBasics` full replace with the validators (`nameAr` and `nameEn` 2..100 with one required, descriptions <= 1000, `callCenterNumber` `+` and 7..16 digits, social links https <= 300, `Grant.ReadOnlyField` when `domain`, `subdomain` or `businessType` is sent), `updateOrderingSettings` (`payFirstHoldMinutes` 5..240, field error on `paymentTiming` for PayFirst with online payment off, field error on `confirmMenuOnly` when both channels are off), mutating the details seed and appending a `Change` entry with area, actor and request number (no values)
- [ ] FE-T232 [US6] In `src/app/pages/restaurants/edit/mock/grant-edit-mock.service.ts` implement `uploadLogo` (JPG or PNG only, at most 2 MB, otherwise 400 `Error.Restaurant.Logo.*`; returns `{logoUrl}`) and `updateSettings` (currency one of EGP, USD, SAR, tax on/off only, online payment, cash on delivery, under construction, field error when online payment is turned off while the timing is PayFirst, the tax rate never accepted)
- [ ] FE-T233 [US6] In `src/app/pages/restaurants/edit/mock/grant-edit-mock.service.ts` implement the branch group: `updateBranchInfo` (names 2..100, addresses <= 300, phones, the four flags always sent, city/governorate/country/main/disabled never accepted), `updateWorkingHours` (exactly 7 rows `SAT..FRI` each once, `from` and `to` both set or both empty, rejects times on a 24-hour or closed row and `from == to`, allows `from > to` overnight), `updateLocation` (latitude -90..90, longitude -180..180, rejects a point outside Egypt with `OutsideEgypt`, keeps the re-sent addresses), `updateDelivery` (amount >= 0 and > 0 when the fee is on, distance > 0), `Grant.TargetNotFound` for a branch that does not belong to the grant restaurant
- [ ] FE-T234 [US6] In `src/app/pages/restaurants/edit/mock/grant-edit-mock.service.ts` implement the device group: `renameDevice` (trimmed name 1..60) and `deactivateDevice` (the device becomes inactive with `deactivatedAt` set, no reactivation, an already deactivated device is a harmless no-op, `Grant.TargetNotFound` for a foreign device id)

### Real HTTP services

- [ ] FE-T235 [P] [US6] Create `src/app/pages/support-requests/support-requests-http.service.ts`: `GrantsHttpService implements GrantsApi`: `GET SuperAdmin/Grants/New`, `Grants/All` (`tab`, paging), `Grants/{id}`, `POST Grants/{id}/Start` (body `version`), `POST Grants/{id}/TakeOver` (`version`, `expectedHolderId`), `POST Grants/{id}/Complete` (`version`), `GET Grants/{id}/Changes`; no `Idempotency-Key` header anywhere; keeps `value.holder` on the `ApiError` for 403/409
- [ ] FE-T236 [P] [US6] Create `src/app/pages/restaurants/edit/grant-edit-http.service.ts`: `GrantEditHttpService implements GrantEditApi`: `PUT SuperAdmin/Grants/{grantId}/Restaurant/Basics`, `OrderingSettings`, `Settings`, `POST .../Restaurant/Logo` (multipart), `PUT .../Branches/{branchId}/Info`, `WorkingHours`, `Location`, `Delivery`, `PUT .../Devices/{deviceId}/Name`, `POST .../Devices/{deviceId}/Deactivate`; every call carries the `grantId` and never a restaurant id; never auto-retried

### Interfaces and InjectionTokens

- [ ] FE-T237 [US6] Create `src/app/pages/support-requests/support-requests-mock-active.ts` and `support-requests-api.ts` exporting `GRANTS_API` (mock or HTTP by flag)
- [ ] FE-T238 [US6] Create `src/app/pages/restaurants/edit/grant-edit-mock-active.ts` and `grant-edit-api.ts` exporting `GRANT_EDIT_API` (mock or HTTP by flag)

### Shared widgets and edit infrastructure

- [ ] FE-T239 [P] [US6] Create `src/app/shared/components/status-chip/status-chip.component.ts` (`app-status-chip`): colour plus a text label always (Gray New, Yellow In progress, Green Done, Red Expiring, Expired in red), so colour is never the only cue
- [ ] FE-T240 [P] [US6] Create `src/app/shared/services/confirm.service.ts`: `ConfirmService` over PrimeNG `ConfirmationService` and `p-confirmdialog` returning `Promise<boolean>`, direction follows the language, custom header/message/accept/reject text; add the `p-confirmdialog` outlet to `src/app/app.component.html`
- [ ] FE-T241 [US6] Create `src/app/shared/unsaved-changes/unsaved-changes.service.ts` (registered dirty or saving forms, in-flight saves count as unsaved), `track-form-changes.ts` (compares serialised values, not the dirty flag), `unsaved-changes.guard.ts` (`CanDeactivateFn`, Stay or Leave) and a `beforeunload` listener for tab close
- [ ] FE-T242 [US6] Create `src/app/pages/restaurants/edit/edit-grant.guard.ts`: `editGrantGuard` allows `/restaurants/:restaurantId/edit/:grantId` only when the grant is InProgress, the caller is the holder and it is not expired, otherwise redirects to the read-only details with a message
- [ ] FE-T243 [P] [US6] Create `src/app/pages/restaurants/edit/egypt-bounds.ts`: `isInsideEgypt(lat, lng)` with the courtesy bounding box (about lat 22.0..31.7, lng 24.7..36.9; the server `OutsideEgypt` stays authoritative) and range checks -90..90 / -180..180
- [ ] FE-T244 [US6] Extend `src/app/shared/components/zones-map/zones-map.component.ts` and the `MapAdapter` with an edit option: `pointEditable` input, a `pointClicked` output and a movable marker; zones stay read-only; the host decides whether to accept the point

### Stores

- [ ] FE-T245 [US6] Create `src/app/pages/support-requests/support-requests.store.ts` (lists): page-scoped; `Resource` for the New table and for the All table (page, page size 20, active tab, server `tabCounts`); uses `ServerClock` and `grant-rules` so rows move between tables and tabs, turn red at 1 day, move at 3 days and expire at 7 days without a reload; independent loading, empty and error-with-Retry per table
- [ ] FE-T246 [US6] Create `src/app/pages/support-requests/grant-detail.store.ts`: loads one grant and its changes list for `:grantId`, brings the row into view and highlights it when arriving from a notification, "request not found" state on 404, and the action methods `start`, `takeOver`, `complete` sending the last seen `version`; on `Grant.StaleVersion`, `Grant.HolderChanged` or `Grant.AlreadyStarted` it refetches the grant, updates the dialog or row with `value.holder` and lets the user decide again; Start opens edit mode, a losing Start or takeover shows who holds it
- [ ] FE-T247 [US6] Create `src/app/pages/restaurants/edit/edit.store.ts`: edit-mode state machine `idle` to `editing` to `ended` (Done, expiry, takeover by someone else, leaving) and per-section `pristine` to `dirty` to `saving` to `saved` or `error`; every call goes through `GRANT_EDIT_API` with `grantId`; updates the section from the `{section, expiresAt}` response; `Grant.Expired`, `Grant.NotHolder` and `Grant.NotInProgress` end edit mode with a blocking dialog (names the new holder, offers copying typed text) and navigate to read-only details; `Grant.TargetNotFound` refreshes the section; 400 field errors stay inline; a dirty or saving section blocks leaving

### Support requests page, request detail and dialogs

- [ ] FE-T248 [US6] Create `src/app/pages/support-requests/requests-table/requests-table.component.ts` (`app-requests-table`): columns restaurant, message (plain text, never HTML), sent at, time remaining, status (colour via `app-status-chip` plus text label); red highlight for the urgent ones, stacked or scrollable on mobile without hiding status or time remaining; row click opens `/support-requests/:grantId`
- [ ] FE-T249 [US6] Create `src/app/pages/support-requests/support-requests.page.ts` + `support-requests.page.html` (`app-support-requests-page`): Table 1 "New requests" (unpaged), Table 2 "All requests" with the tabs All, Red, Expired, Gray, Yellow, Green each showing its count, `app-paginator`, and a detail panel for the `:grantId` child route
- [ ] FE-T250 [US6] Create `src/app/pages/support-requests/request-detail/request-detail.component.ts` (`app-request-detail`): number, restaurant, message, status chip, holder, time remaining, actions by server `permissions` (Start for Gray, "Continue editing" only for the holder, "Take over" for others on Yellow, never for the holder), the changes list (what, who, when, takeovers with from and to; no before/after values) for Green and Expired, "request not found" state
- [ ] FE-T251 [US6] Create `src/app/pages/support-requests/takeover-dialog/takeover-dialog.component.ts` (`app-takeover-dialog` using `ConfirmService`): "This request is being handled by X. Take it over?" with Confirm and Cancel, refreshes the holder name when the server reports a stale holder, Cancel changes nothing; on success opens edit mode
- [ ] FE-T252 [US6] Create `src/app/pages/support-requests/support-requests.routes.ts` with `''` and `':grantId'` providing the stores, `GRANTS_API` and `GRANT_EDIT_API`, and replace the support-requests stub route in `src/app/app.routes.ts` with `loadChildren`

### Edit mode UI (reusing the Phase 7 sections with mode = edit)

- [ ] FE-T253 [US6] Create `src/app/pages/restaurants/edit/edit-banner/edit-banner.component.ts` (`app-edit-banner`): pinned banner with request number, restaurant, the owner message and live time remaining from `ServerClock`, red under 1 day
- [ ] FE-T254 [US6] Create `src/app/pages/restaurants/edit/restaurant-edit.page.ts` + `restaurant-edit.page.html`: the details page in edit mode for `/restaurants/:restaurantId/edit/:grantId`: banner, the Phase 7 sections with `mode="edit"` for editable ones and read-only reasons for plan, menu counts, shifts and expenses, domain, business type, tax rate, branch city/governorate/country, main-branch and disabled state and delivery zones; no add or delete branch, device or zone control; Done button; add the route with `editGrantGuard` and `canDeactivate: [unsavedChangesGuard]` to `src/app/pages/restaurants/restaurants.routes.ts`
- [ ] FE-T255 [US6] Create `src/app/pages/restaurants/edit/done-flow.ts` (or a method of `edit.store.ts` plus dialog text): pressing Done asks "Did you finish all the changes requested in the message?" through `ConfirmService`, Yes calls `complete`, turns the request Green, ends edit mode and moves it to the All table at once; No returns to editing
- [ ] FE-T256 [US6] Create the edit form for Basics in `src/app/pages/restaurants/sections/basics-edit.component.ts` (`app-basics-edit`): names, descriptions, call-center number, cuisine, price range, the six social links (Facebook, Instagram, X, YouTube, Snapchat, TikTok), full-replace save with the validators of `Basics.nameAr`, `Basics.nameEn`, `Basics.callCenterNumber` and social links; domain, subdomain and business type shown read-only and never sent; own Save and inline saved/error state; uses `trackFormChanges`
- [ ] FE-T257 [P] [US6] Create `src/app/pages/restaurants/sections/logo-edit.component.ts` (`app-logo-edit`): one image only, client-side check JPG or PNG (no webp) and at most 2 MB before the multipart upload with clear messages, shows the returned URL with `?v=<timestamp>`, refetches the section on an image error; no gallery
- [ ] FE-T258 [P] [US6] Create `src/app/pages/restaurants/sections/ordering-settings-edit.component.ts` (`app-ordering-settings-edit`): offers delivery, offers pickup, payment timing (`PayLater`/`PayFirst`) with `OrderingSettings.payFirstHoldMinutes` 5..240, the "menu only" confirmation when both channels are off (`confirmMenuOnly`), PayFirst blocked while online payment is off, inline field errors
- [ ] FE-T259 [P] [US6] Create `src/app/pages/restaurants/sections/settings-edit.component.ts` (`app-settings-edit`): currency (EGP, USD, SAR), tax on/off toggle only with the 14% rate read-only (`Settings.taxRatePercent` never sent), online payment, cash on delivery, restaurant under construction, blocks turning online payment off while the timing is PayFirst
- [ ] FE-T260 [P] [US6] Create `src/app/pages/restaurants/sections/branch-info-edit.component.ts` (`app-branch-info-edit`): `Branch.nameAr` and `Branch.name` (2..100), address and `addressAr` (<= 300), phone and alternative phone (`+` and 7..16 digits or empty), the four branch flags always sent; city, governorate, country, main and disabled shown read-only
- [ ] FE-T261 [P] [US6] Create `src/app/pages/restaurants/sections/working-hours-edit.component.ts` (`app-working-hours-edit`): seven rows Saturday to Friday with from/to (`HH:mm`) and a 24-hours flag, closed = no hours; blocks the save for one time only, equal times, or times on a 24-hour row; overnight (`from` later than `to`) allowed and labelled; saving always sends all 7 days
- [ ] FE-T262 [US6] Create `src/app/pages/restaurants/sections/location-edit.component.ts` (`app-location-edit`): a map click moves the marker and fills latitude and longitude, typing a valid latitude or longitude moves the marker (each updates the other); a clicked or typed point outside Egypt (via `isInsideEgypt`) is rejected with a clear message, the marker and fields keep the last valid point and no request is sent; the server `OutsideEgypt` rejection is shown inline; the save re-sends the branch's current `address` and `addressAr`
- [ ] FE-T263 [P] [US6] Create `src/app/pages/restaurants/sections/delivery-edit.component.ts` (`app-delivery-edit`): fee on or off, fee amount (>= 0 and > 0 when on, sends 0 when off), `BranchDelivery.maximumDeliveryDistance` entered in km and sent in metres
- [ ] FE-T264 [P] [US6] Create `src/app/pages/restaurants/sections/device-edit.component.ts` (`app-device-edit`): rename (trimmed 1..60) and Deactivate with a confirmation stating that sessions end immediately and the device can only be used again with a new activation code (no reactivation); the device then shows inactive

### Story i18n

- [ ] FE-T265 [US6] Add the `SUPPORT` namespace (list and detail part) to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: page title, Table 1 and Table 2 titles, tabs (All, Red, Expired, Gray, Yellow, Green), columns, status labels (New, In progress, Done, Expired, Expiring soon), time remaining wording, actions (Start, Continue editing, Take over, Done), holder text, takeover dialog "This request is being handled by {name}. Take it over?", requestNotFound, changes list texts (areas, sub-areas, actions, takeover from/to, Start, Complete)
- [ ] FE-T266 [US6] Add the edit-mode keys to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json` under `RESTAURANTS.edit` and `SUPPORT.edit`: banner, Done question "Did you finish all the changes requested in the message?", leave-page warning, saved/saving/error states, section titles and field labels, read-only reasons, logo rules and errors, "menu only" confirmation, device deactivation warning, location outside Egypt message, edit-ended dialog (expired, taken over by {name}, not in progress), unsaved text copy
- [ ] FE-T267 [US6] Add the `ERRORS.Grant.*` and edit error keys to BOTH `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: `Grant.AlreadyStarted`, `AlreadyDone`, `Expired`, `HolderChanged`, `AlreadyHolder`, `NotInProgress`, `StaleVersion`, `NotHolder`, `NotFound`, `TargetNotFound`, `ReadOnlyField`, `Restaurant.NotFound`, `OutsideEgypt`, `Error.Restaurant.Logo.*` and `Device.NotFound` (generic wording until the backend confirms the exact code strings, plan Q7), field error keys (`nameAr`, `paymentTiming`, `confirmMenuOnly`, ...)

### Jest tests

- [ ] FE-T268 [P] [US6] Spec `src/app/pages/support-requests/grant-rules.spec.ts` (exhaustive table tests): status, urgency exactly at 1 day, table placement exactly at 3 days, expiry exactly at 7 days, All-table ordering, tab counts, the 3-day versus 7-day independence (a 4-day-old Gray request is in Table 2 yet startable, a 2-day-old one is in Table 1 with 5 days left), Done never red, "1 day left" boundary
- [ ] FE-T269 [P] [US6] Spec `src/app/core/time/server-clock.service.spec.ts`: offset from `serverNow`, 15 s tick, viewer clock skew ignored, rows crossing 1/3/7 day boundaries after a tick
- [ ] FE-T270 [P] [US6] Spec `src/app/pages/support-requests/mock/grants-mock.service.spec.ts`: Start race by `version` with one winner, replay by the holder adds no entry, `Grant.StaleVersion`, `Grant.AlreadyStarted` with holder, takeover with stale holder (first confirm `HolderChanged` then success), notification only to the previous holder, takeover not extending validity, `AlreadyHolder`, complete and replay, expiry mid-edit, change list entries carry request number and actor and no values, every status and age band seeded
- [ ] FE-T271 [P] [US6] Spec `src/app/pages/restaurants/edit/mock/grant-edit-mock.service.spec.ts`: every edit rejected for non-holder, expired and not-in-progress grants; allowed with a lapsed subscription; `Grant.ReadOnlyField`; `OutsideEgypt`; 7-row working hours with closed, 24-hour and overnight shapes and rejection of times on closed or 24-hour rows and of `from == to`; logo JPG/PNG up to 2 MB only; PayFirst with online payment off; menu-only confirmation; location keeps addresses; device deactivate no-op and `TargetNotFound`; each save appends a change entry
- [ ] FE-T272 [P] [US6] Specs `src/app/pages/support-requests/support-requests.store.spec.ts` and `grant-detail.store.spec.ts`: rows move without refresh, per-table independent states, notification highlight, stale-version and holder-changed refetch and dialog refresh, losing Start shows the holder
- [ ] FE-T273 [P] [US6] Spec `src/app/pages/restaurants/edit/edit.store.spec.ts`: expiry, `NotHolder` and `NotInProgress` end edit mode with the dialog and read-only redirect, field errors stay inline, `TargetNotFound` refreshes the section, every call carries `grantId` and never `restaurantId`, Basics full replace never sends read-only members, location call re-sends addresses, a dirty or saving section blocks leaving
- [ ] FE-T274 [P] [US6] Specs for the guards and helpers `edit-grant.guard.spec.ts`, `unsaved-changes.guard.spec.ts`, `egypt-bounds.spec.ts` and `src/app/pages/restaurants/edit/grant-edit-http.service.spec.ts`, `src/app/pages/support-requests/support-requests-http.service.spec.ts` (no `Idempotency-Key`, bodies carry `version` and `expectedHolderId`), plus token wiring `support-requests-api.token.spec.ts` and `grant-edit-api.token.spec.ts`
- [ ] FE-T275 [P] [US6] Component specs `requests-table.component.spec.ts`, `support-requests.page.spec.ts`, `request-detail.component.spec.ts`, `takeover-dialog.component.spec.ts` and `status-chip.component.spec.ts` (beside each component under Â`src/app/pages/support-requests/Â` and Â`src/app/shared/components/status-chip/Â`): status always has a text label, tab counts, holder-only Continue, Take over text and cancel, Done question, request not found
- [ ] FE-T276 [P] [US6] Component specs for the edit forms `basics-edit`, `ordering-settings-edit`, `settings-edit`, `branch-info-edit`, `working-hours-edit`, `location-edit`, `delivery-edit`, `device-edit`, `logo-edit` and `edit-banner` (beside each under `src/app/pages/restaurants/`): validators, working-hours shapes (exactly 7 rows), map click and typed point sync, outside-Egypt message with no request, deactivation warning text, banner live time remaining
- [ ] FE-T277 [US6] Add Playwright MCP journeys (acceptance evidence recorded in the PR, not a CI gate): a full Start, edit, Done cycle; takeover between two browser profiles (the previous holder's next save is rejected with `Grant.NotHolder` and edit mode ends); expiry of the seeded expired request, per `specs/001-superadmin-portal/quickstart.md` "P6 Support requests and edit grants" steps 2-9

### Verification and checkpoint

- [ ] FE-T278 [US6] Verify the story in the browser with the Chrome DevTools MCP against `specs/001-superadmin-portal/quickstart.md` (P6 Support requests and edit grants scenarios 1-10): both tables, order and tabs, Start and banner, every editable section saving into the changes list, read-only items and no add/delete controls, lapsed-subscription edit, leave warning, Done to Green, takeover with stale holder then success and the previous-holder notification only, expiry, boundary crossing at 1, 3 and 7 days without refresh, location outside Egypt rejection, RTL and LTR at 375 px
- [ ] FE-T279 [US6] Checkpoint: story complete and committed (conventional commit with scope, for example `feat(support): support requests and edit grants`) after `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass and the P6 tasks in `specs/001-superadmin-portal/tasks.md` are ticked

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: cross-story verification and cleanup. Depends on all desired stories being complete. No story label.

- [ ] FE-T280 Remove the temporary placeholder `src/app/pages/page-stub/` (`page-stub.component.ts` and its spec) once no stub route remains in `src/app/app.routes.ts`, and confirm every sidebar entry opens its real page
- [ ] FE-T281 Accessibility pass across all five pages and edit mode: keyboard path for the period filter, bell, dialogs and tables, focus order, labels and roles via the Chrome DevTools MCP `take_snapshot`, status never by colour alone, Lighthouse accessibility score recorded per page in the PR (files under `src/app/`)
- [ ] FE-T282 RTL and LTR visual audit of every page at desktop and 375 px width with the Chrome DevTools MCP: screenshots in Arabic and English, no physical-direction CSS left (search `src/styles/` and component styles for `margin-left`, `padding-right`, `left:`, `right:`), chart axes and mixed-direction text correct
- [ ] FE-T283 Latin-digit audit: scan every page in Arabic for Arabic-Indic digits (the `src/app/shared/pipes/latin-digits.spec.ts` guard plus a manual browser pass including chart axes, date pickers and the map), and verify month and day names are Arabic words
- [ ] FE-T284 Run the i18n guards over the final files `src/assets/i18n/ar.json` and `src/assets/i18n/en.json`: `i18n-parity.spec.ts` and `i18n-forbidden-words.spec.ts` green, no untranslated dotted key shown in either language on any page
- [ ] FE-T285 Forbidden-data audit: search `src/app/` for any DTO, mock, template or log that touches provider credentials, KYC, device tokens or hashes, IP or MAC addresses, `networkInfo`, script content, raw payment payloads, PIN codes, user phone or national id, or customer personal data; confirm the recursive whitelist specs cover the final mocks
- [ ] FE-T286 Bundle-budget check: run `npm run build` and compare the initial bundle against the baseline noted in the Setup budget task and the `angular.json` budgets; confirm Leaflet, charts and each page are lazy chunks and no mock code is in the initial chunk; record the sizes in the PR
- [ ] FE-T287 Run `npm run build` (production, includes `scripts/verify-no-mocks.mjs`) and fix any warning or error
- [ ] FE-T288 Run `npm run build:dev` (dev configuration, includes `scripts/verify-no-mocks.mjs`) and fix any warning or error
- [ ] FE-T289 Run `npm run lint` (script in `package.json`, must pass without `--fix`) and fix every finding
- [ ] FE-T290 Run `npm test` (Jest; locally also `npm test -- --runInBand --shard=1/3`, `2/3`, `3/3` on Node 24) and fix every failure
- [ ] FE-T291 Run `npm run format:check` (Prettier: no semicolons, single quotes, no trailing commas, width 80) and fix any file reported under `src/` or `specs/`
- [ ] FE-T292 Run the no-mocks-in-build check explicitly: `node scripts/verify-no-mocks.mjs` against both build outputs and confirm it fails when a marker is injected and passes on the clean build
- [ ] FE-T293 Run the switch-to-real-data check: set `useMocks` to false locally in `src/environments/environment.ts` (do not commit), start against a missing backend and confirm every page renders its error-with-Retry states without layout change, then restore `true`; confirms the UI does not depend on mock-only behaviour
- [ ] FE-T294 Update `AGENTS.md` and `README.md`: document the final folder layout actually used (`core/mocks`, `core/http`, `core/auth`, `core/notifications`, `core/layout`, `shared/`, per-page API domain files), the mock scenario triggers from `specs/001-superadmin-portal/quickstart.md`, the `verify-no-mocks` gate, and the new `sa_view` storage key; record in the PR the constitution D1 additions (the new hand-written HTTP services) for the next merge of the local `.specify/memory/constitution.md`, which is not committed
- [ ] FE-T295 Run the final quickstart pass: walk every scenario of `specs/001-superadmin-portal/quickstart.md` (P1 to P6) once more on mocks and record the result in the PR with the Playwright MCP and Chrome DevTools MCP evidence

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies; can start immediately.
- **Foundational (Phase 2)**: depends on Setup; BLOCKS every user story.
- **P1 Foundation (Phase 3)**: depends on Foundational. It is the MVP and also gives every later story the shell, sign-in, HTTP interceptors, sidebar stub pages and the bell.
- **P2 Revenue, P3 Restaurants sales, P4 Users, P5 Directory (Phases 4 to 7)**: each depends **only on P1 and Foundational**. They do not depend on another story's page, store, API domain or routes and can be built in any order or in parallel once P1 is done.
- **P6 Support requests and edit grants (Phase 8)**: **depends on P5's restaurant details page** (edit mode reuses the details page, its section components, stores, the `RESTAURANTS_API` domain and the zones map), plus P1 (notifications, shell) and Foundational. It is the only story with a story-to-story dependency.
- **Polish (Phase 9)**: depends on all desired stories being complete.

### Shared widgets (built once, in the first story that needs them)

"P2..P5 depend only on P1 + Foundational" means no story needs another story's feature code. Shared UI widgets are created by the first story that needs them and reused by later ones; if you build stories out of order, pull the widget task forward (it has no dependency on its story's page):

- Period model, period filter, stat tile, list-state, viz-card, line and bar charts: built in P2 (FE-T117 to FE-T123); reused by P3, P4, P5 (period, list-state).
- Restaurant-options domain, restaurant picker, currency select: built in P3 (FE-T137); the restaurant filter of the P4 users table reuses the domain.
- Paginator: built in P4 (FE-T171); reused by P5 and P6.
- Zones map: read-only in P5 (FE-T199), click-to-set point added in P6.
- Notification mock grant ids: P1 defines `MOCK_GRANT_IDS` (FE-T045) which the P6 grants seed (FE-T226) reuses.
- Mock seeds: the shared restaurant seed is created in P3 (FE-T138) and reused by the P4, P5 and P6 mocks.

### Within Each User Story

- API types file first (the mock and the HTTP service implement it), then mock data and mock service, HTTP service, `InjectionToken`, store, components and routes, i18n, Jest tests, browser verification, checkpoint.
- A story is complete when its checkpoint task is done: lint, tests, format check and build are green and the story is committed with a conventional commit with scope (AGENTS.md "Git").
- Edit mode (P6) never sends a restaurant id; every call carries the `grantId`.

### Story order and dependency graph

```text
Setup (1) -> Foundational (2) -> P1 Foundation (3) -+-> P2 Revenue (4) ----------------+
                                                    +-> P3 Restaurants sales (5) -------+
                                                    +-> P4 Users (6) -----------------+-> Polish (9)
                                                    +-> P5 Directory (7) -> P6 Support requests + edit grants (8)
```

Priority order for a single developer: P1, P2, P3, P4, P5, P6.

### Parallel Opportunities

- Setup tasks marked [P] and all Foundational tasks marked [P] (different files) can run together.
- After P1, stories P2, P3, P4 and P5 can be staffed in parallel; P6 starts after P5.
- Inside a story, tasks marked [P] touch different files and depend only on earlier completed tasks.
- `src/assets/i18n/ar.json` and `en.json` are shared files: each story edits them in its own i18n task, so do not run two stories' i18n tasks at the same time without merging.
- `src/app/app.routes.ts` is edited by P1 and by each story's routes task (replacing its stub route): merge those one at a time.

## Parallel Execution Examples

**Foundational (after the mock and HTTP base tasks start)**

```text
Task: FE-T012 mock-store
Task: FE-T014 mock-clock
Task: FE-T019 api-paging
Task: FE-T024 money pipe
Task: FE-T026 app-date pipe
```

**User Story 1**

```text
Task: FE-T040 roles.ts
Task: FE-T041 notifications types
Task: FE-T042 language service
Task: FE-T048 auth HTTP service
Task: FE-T049 notifications HTTP service
Task: FE-T050 MQTT service
```

**User Story 2**

```text
Task: FE-T114 revenue HTTP service
Task: FE-T115 revenue mappers
Task: FE-T119 stat tile
Task: FE-T120 list-state
Task: FE-T121 viz-card
Task: FE-T123 bar chart
```

**User Story 3**

```text
Task: FE-T144 options HTTP service
Task: FE-T145 sales HTTP service
Task: FE-T148 currency select
Task: FE-T153 branch filter
```

**User Story 4**

```text
Task: FE-T169 users HTTP service
Task: FE-T171 paginator
```

**User Story 5**

```text
Task: FE-T195 directory HTTP service
Task: FE-T197 km pipe
Task: FE-T198 mappers
Task: FE-T199 map adapter
Task: FE-T208 working-hours view
```

**User Story 6**

```text
Task: FE-T223 edit types
Task: FE-T235 grants HTTP service
Task: FE-T236 grant edit HTTP service
Task: FE-T239 status chip
Task: FE-T243 Egypt bounds
Task: FE-T257 logo edit
Task: FE-T263 delivery edit
Task: FE-T264 device edit
```

## Implementation Strategy

### MVP first (P1 only)

1. Complete Phase 1 Setup (FE-T001 to FE-T010) and Phase 2 Foundational (FE-T011 to FE-T038).
2. Complete Phase 3, User Story 1 (FE-T039 to FE-T108).
3. **STOP and VALIDATE**: sign in (mock), customer refusal with token revoke, navigation through the five stub pages, language and RTL, the bell, session expiry (quickstart "P1 Foundation").
4. Demo; the MVP is the secure, bilingual shell with live notifications.

### Incremental delivery

1. Setup + Foundational, then P1 (MVP).
2. P2 Revenue (also builds the period, chart and card widgets), then P3, P4 and P5 in priority order or in parallel; each is demoed alone on mocks.
3. P6 after P5 (edit mode reuses the details page).
4. Phase 9 Polish: accessibility, RTL/LTR, bundle budget, builds, lint, tests, format, no-mocks check, docs.

### Parallel team strategy

After P1: Developer A P2, B P3, C P4, D P5; then P6 once P5 is merged. Rebase the shared files (`ar.json`, `en.json`, `app.routes.ts`) before each story's i18n and routes tasks.

### Per-story definition of done

`npm run lint`, `npm test`, `npm run format:check`, `npm run build` green (CLAUDE.md), the Chrome DevTools MCP verification task done against `specs/001-superadmin-portal/quickstart.md`, a conventional commit with scope, branch started from `origin/main` with `--no-track` (AGENTS.md "Git").

## Backend-dependent notes

Open questions and backend work do **not** block any task here: every API domain has a mock that reproduces the real contract (`Result<T>` envelope, status table, offset instants, string enums, the single paging shape), and `environment.useMocks` switches to the real services later without UI change (FR-016, SC-015). Items to confirm with the team or the backend, tracked in plan.md "Backend work implied" and research R18:

- **Audit without before/after values (PD-6)**: product decision that deviates from constitution section 8; if the team lead requires values, add a diff view as a new task group in Phase 8 and extend the changes-list mock.
- **reCAPTCHA not enforced by the backend (R-1) and the frontend-only platform-role check (R-2)**: handled as in ja3an.fe.admin; the revoke-on-refusal task (FE-T064) is the portal side of R-2.
- **Delivery distance unit (Q1)**: metres assumed and shown in km; a unit change is a one-line change in `src/app/shared/pipes/km-from-metres.pipe.ts` and the delivery edit conversion (FE-T263).
- **Exact backend error code strings (Q7)**: `Error.Restaurant.Logo.*`, `OutsideEgypt`, `Device.NotFound`; keys use generic wording until confirmed (FE-T267).
- **MQTT client id and topic ACL (A3)**, the three notification categories and the 5-minute expiry sweeper (A4), the grant `version` compare-and-set (A9), the 200-restaurant assumption (Q2) and zone `name` / menu-count filters (Q10): backend work; the mocks follow the contract, the realtime service and `notification-target.ts` follow the documented topic and link scheme.
- **Paid/free via Kill Bill may be slow when cold (Q6)**: already isolated in its own card with a long timeout (FE-T175).
- **Deferred by decision**: subscription refunds and net income, product split of revenue, delivery-zone editing, business-type editing, local subscription mirror (plan "Proposed, pending team decision"): no tasks, and no UI for them anywhere.
- **Out of scope**: the restaurant-side "send support request" button, all backend work, push notifications, a notification centre page, plan limits in edit mode, an image gallery.

## Functional requirement coverage

Every functional requirement of `spec.md` (FR-001 to FR-065 with the sub-requirements FR-046a to FR-046d; FR-050 was removed) maps to the tasks that implement or verify it. Tasks listed are the implementing tasks, their tests and the story verification task.

| FR      | Tasks                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-001  | FE-T039, FE-T043, FE-T044, FE-T048, FE-T064, FE-T073, FE-T074, FE-T075, FE-T088, FE-T104, FE-T106, FE-T107                                                                                                                                                                                                                                                                                                                                     |
| FR-002  | FE-T039, FE-T040, FE-T043, FE-T064, FE-T068, FE-T074, FE-T094, FE-T095, FE-T107                                                                                                                                                                                                                                                                                                                                                                |
| FR-003  | FE-T039, FE-T043, FE-T044, FE-T048, FE-T064, FE-T068, FE-T074, FE-T088, FE-T094, FE-T104, FE-T107                                                                                                                                                                                                                                                                                                                                              |
| FR-004  | FE-T064, FE-T065, FE-T066, FE-T067, FE-T085, FE-T094, FE-T095, FE-T107                                                                                                                                                                                                                                                                                                                                                                         |
| FR-005  | FE-T044, FE-T048, FE-T056, FE-T059, FE-T061, FE-T063, FE-T072, FE-T086, FE-T088, FE-T090, FE-T092, FE-T093, FE-T107                                                                                                                                                                                                                                                                                                                            |
| FR-006  | FE-T064, FE-T079, FE-T094, FE-T102, FE-T106, FE-T107                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-007  | FE-T062, FE-T063, FE-T093, FE-T094, FE-T107, FE-T189                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-008  | FE-T077, FE-T078, FE-T083, FE-T084, FE-T085, FE-T088, FE-T102, FE-T107, FE-T280                                                                                                                                                                                                                                                                                                                                                                |
| FR-009  | FE-T079, FE-T082, FE-T083, FE-T088, FE-T102, FE-T107                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-010  | FE-T042, FE-T082, FE-T086, FE-T088, FE-T101, FE-T102, FE-T106, FE-T107, FE-T282                                                                                                                                                                                                                                                                                                                                                                |
| FR-011  | FE-T024, FE-T025, FE-T026, FE-T030, FE-T036, FE-T088, FE-T107, FE-T122, FE-T123, FE-T128, FE-T156, FE-T179, FE-T214, FE-T265, FE-T266, FE-T267, FE-T282, FE-T283, FE-T284                                                                                                                                                                                                                                                                      |
| FR-012  | FE-T041, FE-T045, FE-T046, FE-T047, FE-T049, FE-T050, FE-T051, FE-T065, FE-T070, FE-T080, FE-T081, FE-T088, FE-T097, FE-T098, FE-T099, FE-T103, FE-T106, FE-T107                                                                                                                                                                                                                                                                               |
| FR-013  | FE-T041, FE-T045, FE-T069, FE-T070, FE-T081, FE-T100, FE-T103, FE-T107, FE-T246, FE-T252                                                                                                                                                                                                                                                                                                                                                       |
| FR-014  | FE-T023, FE-T026, FE-T033, FE-T046, FE-T097, FE-T110, FE-T117, FE-T118, FE-T124, FE-T128, FE-T129, FE-T130, FE-T133, FE-T135, FE-T194, FE-T203, FE-T211, FE-T217, FE-T225, FE-T269                                                                                                                                                                                                                                                             |
| FR-015  | FE-T017, FE-T018, FE-T022, FE-T027, FE-T030, FE-T031, FE-T034, FE-T037, FE-T054, FE-T055, FE-T056, FE-T057, FE-T058, FE-T071, FE-T089, FE-T090, FE-T091, FE-T113, FE-T119, FE-T120, FE-T121, FE-T124, FE-T126, FE-T131, FE-T133, FE-T135, FE-T152, FE-T154, FE-T159, FE-T162, FE-T172, FE-T173, FE-T175, FE-T178, FE-T181, FE-T184, FE-T201, FE-T202, FE-T205, FE-T211, FE-T212, FE-T217, FE-T220, FE-T245, FE-T249, FE-T267, FE-T272, FE-T293 |
| FR-016  | FE-T001, FE-T006, FE-T007, FE-T009, FE-T011, FE-T012, FE-T013, FE-T014, FE-T028, FE-T035, FE-T047, FE-T052, FE-T053, FE-T096, FE-T116, FE-T127, FE-T132, FE-T138, FE-T146, FE-T147, FE-T155, FE-T160, FE-T170, FE-T182, FE-T196, FE-T213, FE-T218, FE-T237, FE-T238, FE-T252, FE-T274, FE-T286, FE-T287, FE-T288, FE-T292, FE-T293, FE-T295                                                                                                    |
| FR-017  | FE-T105, FE-T128, FE-T134, FE-T135, FE-T156, FE-T161, FE-T284                                                                                                                                                                                                                                                                                                                                                                                  |
| FR-018  | FE-T024, FE-T036, FE-T119, FE-T125                                                                                                                                                                                                                                                                                                                                                                                                             |
| FR-019  | FE-T121, FE-T133, FE-T176, FE-T204, FE-T239, FE-T248, FE-T265, FE-T275, FE-T278, FE-T281                                                                                                                                                                                                                                                                                                                                                       |
| FR-020  | FE-T008, FE-T076, FE-T078, FE-T083, FE-T107, FE-T126, FE-T135, FE-T154, FE-T162, FE-T176, FE-T178, FE-T184, FE-T205, FE-T212, FE-T220, FE-T248, FE-T278, FE-T281, FE-T282, FE-T286                                                                                                                                                                                                                                                             |
| FR-021  | FE-T109, FE-T111, FE-T112, FE-T114, FE-T124, FE-T125, FE-T126, FE-T128, FE-T130, FE-T131, FE-T134, FE-T135                                                                                                                                                                                                                                                                                                                                     |
| FR-022  | FE-T111, FE-T112, FE-T115, FE-T125, FE-T130, FE-T135                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-023  | FE-T111, FE-T112, FE-T125, FE-T128, FE-T130, FE-T135                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-024  | FE-T109, FE-T113, FE-T114, FE-T115, FE-T122, FE-T123, FE-T124, FE-T126, FE-T128, FE-T130, FE-T131, FE-T135                                                                                                                                                                                                                                                                                                                                     |
| FR-025  | FE-T137, FE-T139, FE-T144, FE-T149, FE-T151, FE-T156, FE-T159, FE-T160, FE-T161, FE-T162                                                                                                                                                                                                                                                                                                                                                       |
| FR-026  | FE-T137, FE-T139, FE-T144, FE-T149, FE-T150, FE-T156, FE-T159, FE-T161, FE-T162                                                                                                                                                                                                                                                                                                                                                                |
| FR-027  | FE-T137, FE-T139, FE-T144, FE-T149, FE-T150, FE-T153, FE-T156, FE-T159, FE-T161, FE-T162                                                                                                                                                                                                                                                                                                                                                       |
| FR-028  | FE-T140, FE-T142, FE-T143, FE-T145, FE-T152, FE-T154, FE-T156, FE-T158, FE-T162, FE-T242, FE-T254, FE-T274                                                                                                                                                                                                                                                                                                                                     |
| FR-029  | FE-T140, FE-T141, FE-T143, FE-T145, FE-T152, FE-T154, FE-T157, FE-T162                                                                                                                                                                                                                                                                                                                                                                         |
| FR-030  | FE-T140, FE-T143, FE-T145, FE-T152, FE-T154, FE-T156, FE-T158, FE-T161, FE-T162                                                                                                                                                                                                                                                                                                                                                                |
| FR-031  | FE-T164, FE-T165, FE-T166, FE-T167, FE-T169, FE-T172, FE-T174, FE-T175, FE-T178, FE-T179, FE-T180, FE-T181, FE-T183, FE-T184                                                                                                                                                                                                                                                                                                                   |
| FR-032  | FE-T166, FE-T169, FE-T172, FE-T178, FE-T184                                                                                                                                                                                                                                                                                                                                                                                                    |
| FR-033  | FE-T164, FE-T168, FE-T169, FE-T171, FE-T173, FE-T176, FE-T177, FE-T178, FE-T179, FE-T180, FE-T181, FE-T183, FE-T184                                                                                                                                                                                                                                                                                                                            |
| FR-034  | FE-T164, FE-T165, FE-T168, FE-T173, FE-T180, FE-T181, FE-T184, FE-T285                                                                                                                                                                                                                                                                                                                                                                         |
| FR-035  | FE-T165, FE-T174, FE-T179, FE-T180, FE-T184, FE-T285                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-036  | FE-T171, FE-T186, FE-T189, FE-T192, FE-T195, FE-T201, FE-T204, FE-T205, FE-T213, FE-T214, FE-T215, FE-T217, FE-T219, FE-T220                                                                                                                                                                                                                                                                                                                   |
| FR-037  | FE-T187, FE-T190, FE-T193, FE-T194, FE-T195, FE-T202, FE-T203, FE-T206, FE-T207, FE-T209, FE-T210, FE-T211, FE-T212, FE-T214, FE-T215, FE-T217, FE-T219, FE-T220                                                                                                                                                                                                                                                                               |
| FR-038  | FE-T187, FE-T193, FE-T215, FE-T219, FE-T220, FE-T285                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-039  | FE-T222, FE-T224, FE-T226, FE-T268, FE-T270, FE-T278                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-040  | FE-T222, FE-T224, FE-T226, FE-T239, FE-T245, FE-T265, FE-T268, FE-T270, FE-T278                                                                                                                                                                                                                                                                                                                                                                |
| FR-041  | FE-T226, FE-T230, FE-T270, FE-T278                                                                                                                                                                                                                                                                                                                                                                                                             |
| FR-042  | FE-T222, FE-T224, FE-T226, FE-T227, FE-T245, FE-T248, FE-T249, FE-T265, FE-T268, FE-T272, FE-T275, FE-T278                                                                                                                                                                                                                                                                                                                                     |
| FR-043  | FE-T224, FE-T227, FE-T245, FE-T248, FE-T249, FE-T265, FE-T268, FE-T272, FE-T275, FE-T278                                                                                                                                                                                                                                                                                                                                                       |
| FR-044  | FE-T225, FE-T245, FE-T268, FE-T269, FE-T272, FE-T278                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-045  | FE-T222, FE-T228, FE-T235, FE-T242, FE-T246, FE-T250, FE-T267, FE-T270, FE-T272, FE-T274, FE-T277, FE-T278                                                                                                                                                                                                                                                                                                                                     |
| FR-046  | FE-T222, FE-T229, FE-T235, FE-T242, FE-T246, FE-T250, FE-T265, FE-T270, FE-T275, FE-T278                                                                                                                                                                                                                                                                                                                                                       |
| FR-046a | FE-T229, FE-T235, FE-T240, FE-T246, FE-T250, FE-T251, FE-T265, FE-T270, FE-T274, FE-T275, FE-T277, FE-T278                                                                                                                                                                                                                                                                                                                                     |
| FR-046b | FE-T229, FE-T250, FE-T270, FE-T278                                                                                                                                                                                                                                                                                                                                                                                                             |
| FR-046c | FE-T229, FE-T246, FE-T247, FE-T251, FE-T267, FE-T270, FE-T272, FE-T273, FE-T277, FE-T278                                                                                                                                                                                                                                                                                                                                                       |
| FR-046d | FE-T229, FE-T270, FE-T278                                                                                                                                                                                                                                                                                                                                                                                                                      |
| FR-047  | FE-T253, FE-T254, FE-T266, FE-T276, FE-T278                                                                                                                                                                                                                                                                                                                                                                                                    |
| FR-048  | FE-T223, FE-T231, FE-T232, FE-T233, FE-T234, FE-T236, FE-T247, FE-T254, FE-T256, FE-T258, FE-T259, FE-T260, FE-T261, FE-T262, FE-T263, FE-T264, FE-T266, FE-T271, FE-T273, FE-T276, FE-T278                                                                                                                                                                                                                                                    |
| FR-049  | FE-T223, FE-T228, FE-T231, FE-T232, FE-T233, FE-T234, FE-T236, FE-T247, FE-T270, FE-T271, FE-T273, FE-T278                                                                                                                                                                                                                                                                                                                                     |
| FR-051  | FE-T241, FE-T247, FE-T254, FE-T266, FE-T273, FE-T274, FE-T278                                                                                                                                                                                                                                                                                                                                                                                  |
| FR-052  | FE-T230, FE-T235, FE-T240, FE-T254, FE-T255, FE-T266, FE-T270, FE-T275, FE-T277, FE-T278                                                                                                                                                                                                                                                                                                                                                       |
| FR-053  | FE-T230, FE-T231, FE-T247, FE-T266, FE-T267, FE-T271, FE-T273, FE-T277, FE-T278                                                                                                                                                                                                                                                                                                                                                                |
| FR-054  | FE-T222, FE-T227, FE-T235, FE-T250, FE-T265, FE-T270, FE-T278                                                                                                                                                                                                                                                                                                                                                                                  |
| FR-055  | FE-T138, FE-T143, FE-T148, FE-T150, FE-T154, FE-T156, FE-T158, FE-T159, FE-T162                                                                                                                                                                                                                                                                                                                                                                |
| FR-056  | FE-T167, FE-T169, FE-T172, FE-T175, FE-T181, FE-T182, FE-T183, FE-T184                                                                                                                                                                                                                                                                                                                                                                         |
| FR-057  | FE-T165, FE-T168, FE-T176, FE-T179, FE-T180, FE-T183, FE-T184                                                                                                                                                                                                                                                                                                                                                                                  |
| FR-058  | FE-T165, FE-T174, FE-T179, FE-T183, FE-T184                                                                                                                                                                                                                                                                                                                                                                                                    |
| FR-059  | FE-T187, FE-T188, FE-T190, FE-T191, FE-T194, FE-T195, FE-T210, FE-T211, FE-T214, FE-T215, FE-T219, FE-T220                                                                                                                                                                                                                                                                                                                                     |
| FR-060  | FE-T187, FE-T190, FE-T206, FE-T214, FE-T220, FE-T223, FE-T231, FE-T232, FE-T256, FE-T257, FE-T258, FE-T259, FE-T266, FE-T271, FE-T276, FE-T278                                                                                                                                                                                                                                                                                                 |
| FR-061  | FE-T190, FE-T198, FE-T208, FE-T214, FE-T215, FE-T216, FE-T220, FE-T223, FE-T233, FE-T261, FE-T266, FE-T271, FE-T276, FE-T278                                                                                                                                                                                                                                                                                                                   |
| FR-062  | FE-T190, FE-T197, FE-T199, FE-T200, FE-T207, FE-T214, FE-T216, FE-T218, FE-T220, FE-T223, FE-T233, FE-T243, FE-T244, FE-T262, FE-T266, FE-T271, FE-T274, FE-T276, FE-T278                                                                                                                                                                                                                                                                      |
| FR-063  | FE-T226, FE-T231, FE-T247, FE-T271, FE-T278                                                                                                                                                                                                                                                                                                                                                                                                    |
| FR-064  | FE-T020, FE-T024, FE-T025, FE-T026, FE-T036, FE-T283                                                                                                                                                                                                                                                                                                                                                                                           |
| FR-065  | FE-T187, FE-T190, FE-T197, FE-T198, FE-T207, FE-T209, FE-T214, FE-T216, FE-T220, FE-T223, FE-T232, FE-T233, FE-T259, FE-T260, FE-T263, FE-T266, FE-T271, FE-T276, FE-T278                                                                                                                                                                                                                                                                      |

**FRs without a task**: none. All 68 functional requirements are covered; FR-050 is removed from the spec. No FR is backend-only: the backend work implied by the contracts (grants table, sweeper, SuperAdmin controllers) is out of scope of this repo, and the portal side of each backend-dependent FR is covered above through its mock and HTTP service tasks.

## Notes

- [P] tasks = different files, no dependency on an incomplete task.
- [Story] label maps a task to its user story for traceability; Setup, Foundational and Polish tasks have none.
- Each user story is independently completable and testable on mocks (SC-014).
- Never write the word "profit" (or its Arabic equivalent) anywhere, including i18n files (guarded by the forbidden-word spec).
- Never show or request provider credentials, KYC, device tokens or hashes, IP/MAC, script content, raw payment payloads, PIN codes, user phone or national id, or customers' personal data.
- Commit after each logical group; conventional commits with a scope; never commit a stamped `APP_VERSION`.
- Avoid: vague tasks, same-file conflicts between [P] tasks, cross-story dependencies other than the shared widgets and the P6-on-P5 dependency listed above.
