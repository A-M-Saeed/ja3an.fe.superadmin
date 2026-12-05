# API Contract: Super Admin Grants (Support Requests and Edit Grants)

**Status**: Draft v2, revised after the analysis remediation (rewritten against `origin/main` as described in [backend-verification.md](../backend-verification.md); to be implemented by `ja3an.be.system`; consumed by `ja3an.fe.superadmin` HTTP services and mirrored by its mock services)

**Feature**: [spec.md](../spec.md) | **Data model**: [data-model.md](../data-model.md)

Covers user story P6: support requests (the grant **is** the support request), Start / Take over / Complete, edit endpoints that write a restaurant's data on its behalf, the changes list, and the notification categories added to the EXISTING notifications endpoints. Read-only dashboards and restaurant details are in [superadmin-dashboards-api.md](superadmin-dashboards-api.md); section shapes returned by the edit endpoints are the same as in `Restaurants/{id}/Details`.

Everything in this file is **new backend work** unless it says "existing". The Grants module (table, controller, notification categories) does not exist on `origin/main`.

## Conventions

- **Base URL**: `environment.APIUrl + 'SuperAdmin/<Controller>/<Action>'`. `APIUrl` already ends in `/api/`, so the full path is `api/SuperAdmin/<Controller>/<Action>`. All endpoints here are under controller `Grants`; id segments are written `SuperAdmin/Grants/{id}/Start`.
- **JSON**: `application/json` (except the logo upload, multipart), camelCase, `null` (not omitted) for nullable response fields. **Enums are strings.** The backend serializes enums as integers by default, so every enum in the new controller's DTOs needs an explicit string converter (`JsonStringEnumConverter`). This is a backend requirement.
- **Envelope**: every response body is the real `Result<T>` used by the backend:

  ```json
  {
    "value": "T",
    "isSuccess": true,
    "isFailure": false,
    "error": { "code": "string", "message": "string" },
    "validationErrors": [{ "code": "string", "message": "string" }],
    "hasValidationErrors": false
  }
  ```

  On success `error` is an empty object (`code` and `message` empty), `validationErrors` is `[]`. On failure `value` is `null` (except the holder case below), `isFailure` is `true`. The examples below show the content of `value`. Field validation errors use the **property name as `code`** (existing behaviour), for example `{ "code": "nameAr", "message": "..." }`. **Paging is the exception:** a bad `pageNumber` or `pageSize` on any paged list is the single code 400 `SuperAdmin.Paging.Invalid` (not a field code). **Field error codes the browser maps** (exact strings to be confirmed by the backend): `tab`; Basics `nameAr`, `nameEn`, `descriptionAr`, `descriptionEn`, `callCenterNumber`, `cuisine`, `priceRange`, `socialLinks` members (`facebook`, `instagram`, `x`, `youtube`, `snapchat`, `tiktok`); ordering `paymentTiming`, `payFirstHoldMinutes`, `confirmMenuOnly`; settings `currency`; branch info `nameAr`, `name`, `addressAr`, `address`, `phoneNumber`, `alternativePhoneNumber`; working hours `days` (whole-array and per-row errors, the per-row property path such as `days[2].from` is to confirm; the browser matches the `days` prefix); location `latitude`, `longitude` (and `OutsideEgypt`); delivery `deliveryServiceAmount`, `maximumDeliveryDistance`; device `name`. An unmapped code falls back to `error.message`.

- **Status behaviour** (existing, from verification check 12) and what the new `SuperAdmin` controller must do:

  | Status        | Existing behaviour                                                                                                               | Rule for the new controller                                                                                                                                                                                                                                                                                                                                          |
  | ------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 400           | Result body (field errors use the property name as `code`) or `ValidationProblemDetails`; every unmapped domain code becomes 400 | Always the Result body. Validation, read-only field, file type/size errors and bad enum values are 400                                                                                                                                                                                                                                                               |
  | 401           | Result body, or an **empty body** when there is no token                                                                         | Unchanged. The browser must not parse a body on 401                                                                                                                                                                                                                                                                                                                  |
  | 403           | Result body, or the permission-denial body `{ "error": "Forbidden", "permission": "...", "message": "...", "timestamp": "..." }` | Permission denial keeps the existing body. `Grant.NotHolder` is a Result body with HTTP 403. **The browser tells them apart by the body**: a body with `error.code` (a Result) is a business failure and **never signs the user out**; only the `{ error, permission, message, timestamp }` body (no `error.code`) means "no `PlatformAdministration`" and signs out |
  | 404           | Result body only where a controller returns it explicitly                                                                        | The controller maps every `*.NotFound` code to 404 with the Result body                                                                                                                                                                                                                                                                                              |
  | 409           | **ProblemDetails**, only for a fixed list of codes (`Order.*`, `Print.*`, `Offer.FeaturedConflict`)                              | **Decision: 409 uses the Result body with the code in `error.code`, not ProblemDetails.** The backend must map the `Grant.*` conflict codes in the table below to 409 in the new controller (extend `HandleFailure` or a controller-level map). Without this they would be returned as 400                                                                           |
  | 413, 415, 422 | never produced                                                                                                                   | **Not used.** File type and size errors are 400. Nothing in this contract returns 413, 415 or 422                                                                                                                                                                                                                                                                    |
  | 500           | ProblemDetails; `detail` carries the exception message                                                                           | Unchanged. The browser shows a generic error and never displays `detail`                                                                                                                                                                                                                                                                                             |

- **Holder information on failures**: for `Grant.AlreadyStarted`, `Grant.HolderChanged` and `Grant.NotHolder`, the Result body carries the current holder in `value`: `{ "holder": { "id": GUID, "name": string } | null }` (the only case where a failed body has a non-null `value`). This is a backend requirement. If `value` is null, the browser refetches `Grants/{id}`.
- **Failure messages**: `error.message` is localised via `Accept-Language`; the browser maps `ERRORS.<code>` i18n keys first and falls back to `error.message`.
- **Auth**: bearer token plus the ONE existing permission `PlatformAdministration` (policy `PermissionPlatformAdministration`) on every endpoint (flag **R**). It is already held by SystemOwner, SystemAdmin and SystemSupport (`Epic2PermissionMatrixSeeder`). Edit endpoints additionally require the caller to be the current grant holder. 401 without a valid token; 403 (existing permission-denial body) without the permission. Login is the existing shared `POST api/User/Login`; the non-platform-user check is done by the frontend (see spec), not by an endpoint here. Every new endpoint must be added to `EndpointAuthorizationCoverageTests`.
- **Time and date formats** (exact, per field):

  | Kind                       | Format                                                                                                                               | Example                     | Fields                                                                                                                |
  | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
  | Instant                    | ISO-8601 with an explicit offset; the offset may be `+00:00` or `+02:00` (the backend serializes `DateTimeOffset`; never assume `Z`) | `2026-11-28T10:15:00+02:00` | `serverNow`, `createdAt`, `expiresAt`, `startedAt`, `completedAt`, `at`, `lastSeenAt`, `activatedAt`, `deactivatedAt` |
  | Notification instant       | Cairo offset (existing behaviour)                                                                                                    | `2026-11-28T11:15:00+02:00` | notification `createdAt`, `readAt`                                                                                    |
  | Business date / day bucket | Cairo calendar date `yyyy-MM-dd`                                                                                                     | `2026-11-28`                | none in this file (used by the dashboards contract)                                                                   |
  | Working-hour time          | `HH:mm`, 24-hour, branch-local                                                                                                       | `22:30`                     | `from`, `to`                                                                                                          |

  The browser parses every instant as an offset-aware instant and never depends on the offset value. Validity and boundaries are absolute durations measured from `createdAt` (7 days = 168 h, 1 day = 24 h, 3 days = 72 h), independent of the viewer's clock and of Cairo DST. Every list and detail response carries `serverNow` so the browser computes the time remaining it displays as `expiresAt - serverNow` (offset from the server clock, ticking locally); the browser's own clock is never the authority. **Table membership, row order and tab counts are server-authoritative** (see Endpoint 2 and Assumption 8): the browser never reclassifies a row on its own, it asks the server again when a boundary is crossed.

- **Paging** (Grants/All and Grants/{id}/Changes): ONE paging shape for all new super-admin endpoints, the existing notifications shape `{ "items": [], "pageNumber": 1, "pageSize": 20, "totalCount": 0 }`. The backend must use this shape for the new controller and **not** `PagedResultResponce` (`{currentPage, totalPages, ...}`). `pageNumber >= 1` (default 1), `pageSize` 1..50 (the existing `PagingRequest` defaults to 10 and silently clamps to 100; the portal's page sizes 10, 20 and 50 fit inside both, so no change is needed; the new controller rejects `pageSize` outside 1..50 and `pageNumber < 1` with 400 `SuperAdmin.Paging.Invalid`, the same code as every other paged list). Deterministic order with `id` ascending as final tiebreaker. A page beyond the last returns `items: []`. Extra members (`tabCounts`, `serverNow`) sit next to the paging members.
- **Localisation**: restaurant names are returned as `restaurantNameAr` / `restaurantNameEn`; the client picks (fallback to the other when empty). Notification title/body are localised by the server (see Notifications).
- **Money**: not used in this file except `deliveryServiceAmount`, in the restaurant currency.
- **`X-Skip-Success-Message`**: client hint for the success toast; ignored by the server.
- **No `X-Branch-Id`** header is sent by the portal on any endpoint.
- **Restaurant identity**: the restaurant is **never** taken from the token and **never** from a client-sent `restaurantId` on edit endpoints (such a member in a body or query is ignored). It is derived from the grant. Every target id (branch, device) must belong to that restaurant, else 404 `Grant.TargetNotFound`. The existing owner handlers cannot do this (they take the restaurant from the caller and `IBranchAccess.EnsureAccessAsync` refuses another restaurant's branch), see "Backend work implied".
- **Subscription state**: a super admin may edit a restaurant even when its subscription has lapsed. None of the edit endpoints checks a subscription or plan.
- **No plan limits**: no edit action in this contract can hit a plan limit or a plan feature gate. The restaurant, branch, device and user-setting controllers carry no `[RequireSubscription]` or `[RequireFeature]` today and the only numeric limit is branch count, which applies to branch creation only (out of scope) (verification check 5). The contract therefore has no limit error code and no `limit` object.
- **Never returned anywhere**: payment provider credentials, KYC data, device tokens and token hashes, IP and MAC addresses, network info, custom script content, raw payment provider payloads, PIN codes, customers' personal data. Change entries never contain before/after values.
- **Wording**: no field or code uses the word "profit".

## Permission

| Name                                                                 | Granted by the seeder to                | Notes                                                                                                                                                                          |
| -------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PlatformAdministration` (policy `PermissionPlatformAdministration`) | SystemOwner, SystemAdmin, SystemSupport | Existing permission, required by every endpoint (flag R). The legacy role `Admin` maps to SystemOwner. Holder-only rules below are in addition to it, not a second permission. |

## Endpoints

17 endpoints.

| #   | Method and path                                                    | Flags | Purpose                                                                 |
| --- | ------------------------------------------------------------------ | ----- | ----------------------------------------------------------------------- |
| 1   | GET `SuperAdmin/Grants/New`                                        | R     | Table 1: new requests (< 3 days old, New or InProgress)                 |
| 2   | GET `SuperAdmin/Grants/All`                                        | R     | Table 2: all requests with tabs and counts                              |
| 3   | GET `SuperAdmin/Grants/{id}`                                       | R     | Full request detail plus the caller's permissions                       |
| 4   | POST `SuperAdmin/Grants/{id}/Start`                                | R     | Start a New request (becomes holder)                                    |
| 5   | POST `SuperAdmin/Grants/{id}/TakeOver`                             | R     | Take over an InProgress request                                         |
| 6   | POST `SuperAdmin/Grants/{id}/Complete`                             | R     | Holder marks the request Done                                           |
| 7   | GET `SuperAdmin/Grants/{id}/Changes`                               | R     | Changes list (changes, start, takeovers, completion)                    |
| 8   | PUT `SuperAdmin/Grants/{grantId}/Restaurant/Basics`                | R     | Edit restaurant basics and social links (not domain, not business type) |
| 9   | PUT `SuperAdmin/Grants/{grantId}/Restaurant/OrderingSettings`      | R     | Edit delivery/pickup offering and payment timing                        |
| 10  | POST `SuperAdmin/Grants/{grantId}/Restaurant/Logo`                 | R     | Upload restaurant logo (multipart)                                      |
| 11  | PUT `SuperAdmin/Grants/{grantId}/Restaurant/Settings`              | R     | Edit currency, tax toggle, payment toggles, under-construction          |
| 12  | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Info`         | R     | Edit branch names, addresses, phones, flags                             |
| 13  | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/WorkingHours` | R     | Replace the 7-day working-hours schedule                                |
| 14  | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Location`     | R     | Edit branch map location (and re-send addresses)                        |
| 15  | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Delivery`     | R     | Edit branch delivery fee and maximum distance                           |
| 16  | PUT `SuperAdmin/Grants/{grantId}/Devices/{deviceId}/Name`          | R     | Rename a device                                                         |
| 17  | POST `SuperAdmin/Grants/{grantId}/Devices/{deviceId}/Deactivate`   | R     | Deactivate a device (idempotent)                                        |

Notifications reuse the existing endpoints (see "Notifications"). Delivery zones are **view-only** in this release: they are shown on a map from the read endpoints (`Restaurants/{id}/Details`, one main area plus excluded areas per branch) and there is no add, edit or delete endpoint. There is no image-gallery endpoint (the restaurant has one logo and one `image` column, no gallery).

## State machine

Stored states are `New`, `InProgress`, `Done`. **Expired is derived, not stored**: a grant that is not Done and `now >= expiresAt` is reported as `Expired` (`expiresAt = createdAt + 7 days`). Nothing depends on a background job to become Expired. `isUrgent` is also derived: `status in (New, InProgress)` and `expiresAt - now < 24 h` and not expired. Wire statuses (strings): `New` (gray), `InProgress` (yellow), `Done` (green), `Expired` (red + "Expired" label); `isUrgent` is the red highlight of a New/InProgress grant.

| From             | Action (endpoint)           | To         | Who may do it                               | Rules                                                                                                       |
| ---------------- | --------------------------- | ---------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| New              | Start (#4)                  | InProgress | Any platform user                           | Not expired. Compare-and-set on `version`. Sets holder = caller, `startedAt`. Exactly one concurrent winner |
| InProgress       | Start (#4) by the holder    | InProgress | The current holder                          | Idempotent replay; returns current detail (no version check on a replay)                                    |
| InProgress       | TakeOver (#5)               | InProgress | Any platform user except the current holder | Not expired. Compare-and-set on `version` and `expectedHolderId`; holder = caller; validity not extended    |
| InProgress       | Edit calls (#8-#17)         | InProgress | The current holder only                     | Not expired; writes a Change entry                                                                          |
| InProgress       | Complete (#6)               | Done       | The current holder only                     | Not expired. Compare-and-set on `version`. Sets `completedAt`; closes the grant                             |
| Done             | Complete (#6) by the holder | Done       | The holder                                  | Idempotent replay                                                                                           |
| New / InProgress | (time)                      | Expired    | n/a                                         | `now >= expiresAt`; derived                                                                                 |
| Done             | any                         | n/a        | n/a                                         | Terminal; cannot be reopened; never turns red                                                               |
| Expired          | any                         | n/a        | n/a                                         | Terminal; no start, take-over, edit or complete                                                             |

A restaurant may have **several open grants** (New/InProgress and not expired) at the same time. Grants are created by the existing restaurant endpoint `POST api/ContactUs/CreateSupport` (form fields `Message` and `ComplainType`); there is no one-open-grant rule and no unique index. Risk recorded: two staff members may hold two open grants of the same restaurant and edit the same data (last write wins per section; each edit call is still checked against its own grant).

Table placement (**independent of validity**): Table 1 = `createdAt > now - 72h` and status New/InProgress; Table 2 = status Done **or** `createdAt <= now - 72h` (any status). A grant leaves Table 1 as soon as it becomes Done or reaches 72 h. A 4-day-old New request is in Table 2 yet can still be started; a 2-day-old request is in Table 1 with 5 days of validity left.

## Concurrency

There is **no Idempotency-Key** anywhere in this contract (this applies to the super-admin API only; the restaurant-side `CreateSupport` accepts an OPTIONAL `Idempotency-Key` header, absent = current behaviour, and returns `number` in its response; the portal does not call it). Retries are made safe by the `version` compare-and-set and by the natural idempotency of the operations below.

- Every grant has an integer `version`, incremented on each state transition (Start, TakeOver, Complete). It is returned in every grant payload. **Start, TakeOver and Complete send the `version` the browser last saw in the request body**; the server applies the transition only if the stored `version` still equals it (single conditional update). Edits do not change `version`.
- **Start**: requires stored `status = New`, `version = sent version` and `now < expiresAt`. **TakeOver**: requires `status = InProgress`, `holderId = expectedHolderId`, `version = sent version` and `now < expiresAt`. **Complete**: requires `status = InProgress`, `holderId = caller`, `version = sent version` and `now < expiresAt`. Concurrent callers: exactly one succeeds.
- **Stale version**: 409 `Grant.StaleVersion`; the browser refetches `Grants/{id}`. It is **only reachable when the stored status and holder checks of the call all pass but the stored `version` differs from the sent one**, because the status and holder checks run first and report the more specific code (`Grant.AlreadyStarted`, `Grant.HolderChanged`, `Grant.NotHolder`, `Grant.NotInProgress`, `Grant.Expired`, `Grant.AlreadyDone`). In practice that means a holder-change cycle that returns to the same state, for example the holder A is taken over by B and then by A again: A's old view still names holder A, but `version` has moved twice (TakeOver and Complete by A with an old `version` get `Grant.StaleVersion`); or a client that sends a wrong `version`. It is a safety net of the compare-and-set, not a common path. A request whose effect is already in place for the same caller (Start or Complete by the current holder who already did it) is a replay and returns 200 with the current detail, regardless of `version`. This is how a lost response is retried safely.
- **Edit calls** validate holder + status + expiry **atomically with the write** (same transaction/conditional update: the write and the Change/audit row are applied only if `status = InProgress AND holderId = caller AND now < expiresAt` still holds at commit). A takeover between the check and the write therefore makes the write fail with 403 `Grant.NotHolder` and persists nothing. PUT edits are naturally idempotent (a retried PUT stores the same values; the change entry is written once per successful call).
- The Change entry and the platform audit entry are written in the same transaction as the data change (all or nothing). The existing `AuditLogger` writes after commit in a separate scope, so the new super-admin handlers insert their own audit row before commit (see "Backend work implied"). The `support_request_taken_over` notification is created in the same transaction (or via a transactional outbox) as the TakeOver.

---

### 1. GET `SuperAdmin/Grants/New` (R)

Table 1 "New requests": grants created less than 3 days ago with status New or InProgress. A bounded list, not paged (volume is at most about 30 per month, unverified), no query parameters.

**200 response** (`value`):

```json
{
  "serverNow": "2026-11-28T09:30:00+00:00",
  "items": [
    {
      "id": "b7a6958e-4d3c-42b1-a09f-8e7d6c5b4a32",
      "number": 1042,
      "restaurantId": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "restaurantNameAr": "مطعم الشام",
      "restaurantNameEn": "Al Sham Restaurant",
      "message": "Please change the Friday opening hours.",
      "complainType": "support",
      "createdAt": "2026-11-27T12:00:00+00:00",
      "expiresAt": "2026-12-04T12:00:00+00:00",
      "status": "InProgress",
      "isUrgent": false,
      "holder": {
        "id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
        "name": "Omar Ali"
      },
      "version": 3
    }
  ]
}
```

- `number`: human-readable, sequential from a database sequence, unique, never reused; shown in tables, edit banner, audit log.
- `status`: `New` or `InProgress` only here. `isUrgent` is always `false` here in practice (urgency needs > 6 days of age) but the field is present and the client must not assume it.
- `holder`: `null` while `New`; the current holder (`id`, `name` from `user.full_name`) while `InProgress`.
- `message`: the restaurant owner's free text, up to **2000** characters, returned in full (the client truncates for display). Plain text; the client must not render it as HTML.
- `restaurantNameAr` is `restaurants.name_ar` and `restaurantNameEn` is `restaurants.name`; both can be null.
- Order: `createdAt` descending, then `id`.
- Errors: 401; 403.

---

### 2. GET `SuperAdmin/Grants/All` (R)

Table 2 "All requests": grants that are `Done` **or** created 3 days ago or earlier (any status), filtered by tab, with tab counts.

| Part               | Type        | Rule                                                                                                             |
| ------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| query `tab`        | string enum | Optional, default `all`: `all`, `red`, `expired`, `new`, `inProgress`, `done`. Other value: 400 with code `tab`. |
| query `pageNumber` | int         | Optional, default 1.                                                                                             |
| query `pageSize`   | int         | Optional, 1..50, default 20.                                                                                     |

**200 response** (`value`): the paging shape plus `tabCounts` and `serverNow`:

```json
{
  "items": [
    {
      "id": "c8b7a69f-5e4d-43c2-b1a0-9f8e7d6c5b43",
      "number": 1031,
      "restaurantId": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "restaurantNameAr": "مطعم الشام",
      "restaurantNameEn": "Al Sham Restaurant",
      "message": "Update the logo.",
      "complainType": "suggestion",
      "createdAt": "2026-11-21T10:00:00+00:00",
      "expiresAt": "2026-11-28T10:00:00+00:00",
      "status": "New",
      "isUrgent": true,
      "holder": null,
      "version": 1
    }
  ],
  "pageNumber": 1,
  "pageSize": 20,
  "totalCount": 14,
  "tabCounts": {
    "all": 14,
    "red": 2,
    "expired": 3,
    "new": 3,
    "inProgress": 2,
    "done": 4
  },
  "serverNow": "2026-11-28T09:30:00+00:00"
}
```

Item shape is identical to endpoint 1.

Classification (every grant of Table 2 is in **exactly one** class, evaluated in this order):

| Class (`tab`)         | Definition                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `done` (green)        | stored status Done                                                                                                                        |
| `expired`             | not Done and `now >= expiresAt` (wire `status: "Expired"`)                                                                                |
| `red`                 | not Done, not expired, `isUrgent` (status New or InProgress with `< 24 h` left; wire `status` stays `New`/`InProgress`, `isUrgent: true`) |
| `new` (gray)          | status New, not urgent, not expired                                                                                                       |
| `inProgress` (yellow) | status InProgress, not urgent, not expired                                                                                                |

- `tabCounts` sit alongside `items`, `pageNumber`, `pageSize` and `totalCount`. They are computed over **Table 2 membership only** (never Table 1 grants), independent of the requested `tab`, `pageNumber` and `pageSize`. `all = red + expired + new + inProgress + done`. The requested `tab` filters `items` and sets `totalCount` (`totalCount == tabCounts[tab]`).
- Server order inside `items`: group order **red, expired, new, inProgress, done**. Within `red`: `createdAt` ascending (soonest expiry first); within every other group: `createdAt` descending; `id` ascending as final tiebreaker. The same ordering applies inside a single-tab view.
- Because the 3-day rule uses absolute 72 h, urgency uses 24 h and expiry uses 168 h, a grant that crosses a boundary between two calls moves class/table in the **next response**. **The server is authoritative for table membership, order and counts**; the browser does not reclassify rows locally. It knows from `serverNow` and each row's `createdAt` / `expiresAt` when a visible row crosses 1 day left, 3 days old or 7 days (expiry), and then triggers **one coalesced refetch** of the affected tables (and the tab counts). Between refetches it only updates the countdown text.
- Errors: 400 `SuperAdmin.Paging.Invalid` (`pageNumber`, `pageSize`) or field code `tab`; 401; 403.

---

### 3. GET `SuperAdmin/Grants/{id}` (R)

Full detail of one request, including what the **caller** may do (used only to show or hide buttons; the server re-checks on every action).

| Part      | Type | Rule      |
| --------- | ---- | --------- |
| path `id` | GUID | Grant id. |

**200 response** (`value`):

```json
{
  "serverNow": "2026-11-28T09:30:00+00:00",
  "id": "b7a6958e-4d3c-42b1-a09f-8e7d6c5b4a32",
  "number": 1042,
  "restaurant": {
    "id": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
    "nameAr": "مطعم الشام",
    "nameEn": "Al Sham Restaurant"
  },
  "message": "Please change the Friday opening hours.",
  "complainType": "support",
  "status": "InProgress",
  "isUrgent": false,
  "createdAt": "2026-11-27T12:00:00+00:00",
  "expiresAt": "2026-12-04T12:00:00+00:00",
  "startedAt": "2026-11-28T08:00:00+00:00",
  "completedAt": null,
  "holder": {
    "id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
    "name": "Omar Ali"
  },
  "version": 3,
  "permissions": {
    "canStart": false,
    "canContinue": true,
    "canTakeOver": false,
    "canComplete": true
  }
}
```

- `complainType` (string, `suggestion` | `complaint` | `support`): the kind of request the restaurant owner chose. Closed string enum and **NEVER null** (the backend has no legacy rows without a value); the portal still shows a neutral label for an unexpected value as a safety net, never the raw text. **It is a LABEL ONLY (backend decision): every type can be started, taken over, edited and completed, and no behaviour differs by type.** Present on every item of Endpoints 1 and 2 and on this detail (and so on the detail returned by Start, TakeOver and Complete). Additive in Draft v2.
- `startedAt`: set on first Start, not changed by takeovers; `null` while New. `completedAt`: set on Complete; else `null`.
- `permissions` (for the caller): `canStart` = status New and not expired; `canContinue` = InProgress, not expired and caller is the holder; `canTakeOver` = InProgress, not expired and caller is not the holder; `canComplete` = same as `canContinue`. All `false` for Done and Expired.
- Errors: 404 `Grant.NotFound`; 401; 403.

---

### 4. POST `SuperAdmin/Grants/{id}/Start` (R)

Start working on a New request.

| Part           | Type | Rule                                          |
| -------------- | ---- | --------------------------------------------- |
| path `id`      | GUID | Grant id.                                     |
| body `version` | int  | Required. The `version` the browser last saw. |

**200 response** (`value`): the full grant detail exactly as endpoint 3 (with the caller as `holder`, `status: "InProgress"`, updated `version`).

- Allowed only when the stored status is New, stored `version` equals the sent one, and `now < expiresAt`. Sets status InProgress, `holder = caller`, `startedAt = now`, increments `version`, writes a `Start` Change entry and audit entry, in one conditional update.
- Calling Start again as the same holder while InProgress **and not expired** is a **replay**: 200 with the current detail, no new Change entry, no version check. (A1, fixed) After expiry the same call is 409 `Grant.Expired`: expiry is checked before `Grant.AlreadyStarted` and before the replay. The edit routes on an expired grant also answer 409 `Grant.Expired`.
- Evaluation order and failures:
  - 404 `Grant.NotFound`.
  - Done: 409 `Grant.AlreadyDone`.
  - Expired (derived): 409 `Grant.Expired`.
  - InProgress held by someone else (the caller lost the race or opened a stale view): 409 `Grant.AlreadyStarted` with `value.holder`.
  - Stored status New but `version` differs: 409 `Grant.StaleVersion`.
- Errors: 400 (missing `version`); 401; 403.

409 body example:

```json
{
  "value": {
    "holder": {
      "id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
      "name": "Omar Ali"
    }
  },
  "isSuccess": false,
  "isFailure": true,
  "error": {
    "code": "Grant.AlreadyStarted",
    "message": "This request is already being handled by Omar Ali."
  },
  "validationErrors": [],
  "hasValidationErrors": false
}
```

---

### 5. POST `SuperAdmin/Grants/{id}/TakeOver` (R)

Reassign an InProgress request to the caller after the UI confirmation dialog "This request is being handled by X. Take it over?".

| Part                    | Type | Rule                                                   |
| ----------------------- | ---- | ------------------------------------------------------ |
| path `id`               | GUID | Grant id.                                              |
| body `version`          | int  | Required. The `version` the browser last saw.          |
| body `expectedHolderId` | GUID | Required. The holder the caller saw in the dialog (X). |

**200 response** (`value`): the full grant detail as endpoint 3, with `holder` = caller, `status` still `InProgress`, `startedAt` unchanged, `expiresAt` unchanged (takeover does not extend validity), `version` incremented.

- Preconditions evaluated in this order: grant exists (404 `Grant.NotFound`); not expired (409 `Grant.Expired`); stored status is InProgress (409 `Grant.NotInProgress` for New or Done); caller is not the current holder (409 `Grant.AlreadyHolder`); `expectedHolderId` equals the current holder (else 409 `Grant.HolderChanged` with `value.holder` = the real current holder; the browser refreshes its dialog); `version` equals the stored version (else 409 `Grant.StaleVersion`). The final step is a **compare-and-set** on `holderId = expectedHolderId AND version = sent version`; if it loses a race the response is 409 `Grant.HolderChanged` (holder changed) or `Grant.StaleVersion`.
- On success, in one transaction: holder = caller; a `TakeOver` Change entry `{fromId, fromName, toId, toName, at}`; an audit-log entry under the grant number (from, to, at); a `support_request_taken_over` notification for the **previous holder only** (not for other platform users, not for the new holder).
- No limit on the number of takeovers; no approval from the previous holder.
- Errors: 400 (missing/invalid `version` or `expectedHolderId`); 401; 403.

---

### 6. POST `SuperAdmin/Grants/{id}/Complete` (R)

The holder confirms "Did you finish all the changes requested in the message? Yes".

| Part           | Type | Rule                                          |
| -------------- | ---- | --------------------------------------------- |
| path `id`      | GUID | Grant id.                                     |
| body `version` | int  | Required. The `version` the browser last saw. |

**200 response** (`value`): full grant detail as endpoint 3 with `status: "Done"`, `completedAt` set, `holder` unchanged (the completer), updated `version`, `permissions` all `false`.

- Holder only. Evaluation order: 404 `Grant.NotFound`; if status is Done and the caller is the holder: 200 replay with the current detail (no new entry, no version check); status Done and caller is not the holder: 403 `Grant.NotHolder`; expired: 409 `Grant.Expired`; status New: 409 `Grant.NotInProgress`; caller is not the holder: 403 `Grant.NotHolder` (body carries `value.holder`); `version` differs: 409 `Grant.StaleVersion`.
- Writes a `Complete` Change entry and an audit entry; closes the grant (other open grants of the same restaurant are not affected). A Done grant never turns red or Expired.
- Errors: 400 (missing `version`); 401; 403.

---

### 7. GET `SuperAdmin/Grants/{id}/Changes` (R)

List of what happened under a request. Used mainly for Done and Expired requests; also allowed for InProgress (to any platform user, so a takeover candidate can see progress) and returns an empty list for New.

| Part               | Type | Rule                                                                |
| ------------------ | ---- | ------------------------------------------------------------------- |
| path `id`          | GUID | Grant id.                                                           |
| query `pageNumber` | int  | Optional, default 1, `>= 1` (else 400 `SuperAdmin.Paging.Invalid`). |
| query `pageSize`   | int  | Optional, 1..50, default 50 (else 400 `SuperAdmin.Paging.Invalid`). |

**The list is paged** (up to 50 per page). **200 response** (`value`): the paging shape plus `serverNow`, `grantId` and `number`, i.e. `{ serverNow, grantId, number, items, pageNumber, pageSize, totalCount }`:

```json
{
  "serverNow": "2026-11-28T09:30:00+00:00",
  "grantId": "b7a6958e-4d3c-42b1-a09f-8e7d6c5b4a32",
  "number": 1042,
  "items": [
    {
      "id": "d1c2b3a4-9f8e-4d7c-8b6a-5f4e3d2c1b0a",
      "kind": "Start",
      "area": null,
      "subArea": null,
      "action": null,
      "targetNameAr": null,
      "targetNameEn": null,
      "actor": {
        "id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
        "name": "Omar Ali"
      },
      "at": "2026-11-28T08:00:00+00:00",
      "takeOver": null
    },
    {
      "id": "e2d3c4b5-0a9f-4e8d-9c7b-6a5f4e3d2c1b",
      "kind": "Change",
      "area": "Branch",
      "subArea": "WorkingHours",
      "action": "Updated",
      "targetNameAr": "فرع المعادي",
      "targetNameEn": "Maadi branch",
      "actor": {
        "id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
        "name": "Omar Ali"
      },
      "at": "2026-11-28T08:10:00+00:00",
      "takeOver": null
    },
    {
      "id": "f3e4d5c6-1b0a-4f9e-8d8c-7b6a5f4e3d2c",
      "kind": "TakeOver",
      "area": null,
      "subArea": null,
      "action": null,
      "targetNameAr": null,
      "targetNameEn": null,
      "actor": {
        "id": "2a3b4c5d-6e7f-4a89-9b0c-1d2e3f4a5b6c",
        "name": "Sara Nabil"
      },
      "at": "2026-11-28T09:00:00+00:00",
      "takeOver": {
        "fromId": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
        "fromName": "Omar Ali",
        "toId": "2a3b4c5d-6e7f-4a89-9b0c-1d2e3f4a5b6c",
        "toName": "Sara Nabil"
      }
    }
  ],
  "pageNumber": 1,
  "pageSize": 50,
  "totalCount": 3
}
```

- `kind` (string enum): `Change`, `Start`, `TakeOver`, `Complete`. For `Start`, `TakeOver`, `Complete`: `area`, `subArea`, `action` and targets are `null`; for `TakeOver`, `actor` is the new holder and `takeOver` is non-null; `takeOver` is `null` otherwise.
- `area` (for `Change`): `Basics`, `OrderingSettings`, `Settings`, `Branch`, `Device`.
- `subArea` (for `Change`, nullable): `Logo` (area Basics); `Info` / `WorkingHours` / `Location` / `Delivery` (area Branch); `null` for the other areas.
- `action`: `Updated`, `Renamed`, `Deactivated`. Mapping: basics, ordering settings, settings, logo, branch edits => `Updated`; device rename => `Renamed`; device deactivate => `Deactivated`.
- `targetNameAr` / `targetNameEn`: name of the affected branch or device when applicable (device names go in `targetNameEn`; `targetNameAr` may be `null`); else `null`.
- Order: **`at` ascending, then `id` ascending** (oldest first; page 1 holds the oldest entries and the last page the newest). The browser shows newest first: it requests page 1 to learn `totalCount`, then reads pages from the last backwards and reverses the entries within each page (or, equivalently, loads all pages up to a cap of about 500 entries and shows a notice when more exist). A grant with a long history therefore spans several pages; a test covers more than 50 entries. **No before/after values** and no field-level diff are ever returned (product decision; a deviation from constitution section 8 recorded for the team lead in the plan).
- Source: the audit rows. Each platform audit row carries the **grant number** and the actor (a grant column, new). Platform rows must not appear in the restaurant owner's audit viewer (backend work: platform-only rows leave `restaurant_id` null or are filtered out of the owner's query).
- Errors: 404 `Grant.NotFound`; 400 `SuperAdmin.Paging.Invalid` (`pageNumber`, `pageSize`); 401; 403.

---

## Edit endpoints (#8 to #17)

All require `PlatformAdministration` (R). Common preconditions, evaluated in this order and **atomically with the write** (see Concurrency):

1. Grant exists, else 404 `Grant.NotFound`.
2. `now < expiresAt`, else 409 `Grant.Expired` (the browser ends edit mode and shows Expired).
3. Stored status is InProgress, else 409 `Grant.NotInProgress` (New or Done).
4. The caller is the **current holder**, else 403 `Grant.NotHolder` (body carries `value.holder`, so a previous holder is told who now handles it; the browser ends edit mode; saved changes remain).
5. Body validation (400 with `validationErrors`, property name as `code`; also the specific codes below).
6. Target ids (branch, device) verified to belong to the grant's restaurant, else 404 `Grant.TargetNotFound`.

There is no plan-limit step: no edit can hit a plan limit (see Conventions). The restaurant's subscription state is not checked; a super admin may edit while the subscription is lapsed.

Every successful call writes a Change entry (kind `Change`, see endpoint 7) and an audit-log entry (grant number, actor, area, target, time; no values), and returns in `value`:

```json
{ "section": {}, "expiresAt": "2026-12-04T12:00:00+00:00" }
```

where `section` is the updated section in **the same shape as in `Restaurants/{id}/Details`** (named per endpoint below) and `expiresAt` is the grant's expiry (so the banner can refresh). The restaurant is derived from the grant; any `restaurantId` sent is ignored. Edit endpoints do not support any idempotency header; PUT endpoints are naturally idempotent.

**There is no endpoint to create or delete branches, devices, delivery zones or images.** Routes such as `POST .../Branches` or `DELETE .../Branches/{branchId}` do not exist (404, or 405 on an existing path). Plan, menu counts, shifts and expenses, domain/subdomain and business type are not editable anywhere in this contract.

**Read-only fields are not silently dropped everywhere**: for the Basics endpoint a body containing a read-only member is a 400 (`Grant.ReadOnlyField`); for the Branch Info endpoint read-only members are ignored (see each endpoint).

**Backend shape**: the browser contract is one JSON body per endpoint. The existing owner commands are form or mixed; the new controller adapts them. Whether the new endpoints share a service layer with the owner commands or have separate super-admin commands is an open question (see Assumptions); the contract does not depend on it.

---

### 8. PUT `SuperAdmin/Grants/{grantId}/Restaurant/Basics` (R)

Replace the editable basics: names, descriptions, call-center number, cuisine, price range and the six social links. **Not** domain, subdomain, business type, logo or ordering settings (own endpoints or read-only). Backed by the owner `UpdateRestaurantMainInfo` plus `UpdateMyRestaurantSocialMedia` core logic; the handler assigns null to an absent name, so **all fields must be sent** and this is a full replace.

**Shape asymmetry**: the **request body nests** the six social links under `socialLinks { facebook, instagram, x, youtube, snapchat, tiktok }` and sends `cuisine` / `priceRange` as **codes**; the **read shape** (`Restaurants/{id}/Details` `basics` and this endpoint's `section`) is **flat** (`facebook`, `instagram`, ... as direct members). The browser maps between them.

**Changed-fields-only validation (backend requirement)**: the length, format and code rules below apply **only to fields whose value differs from the stored value**. A field sent unchanged is accepted even when the stored (legacy) value breaks the rule, for example a short hotline `19999`, a non-`https` social link or a one-character name. The browser likewise validates only the fields the user changed. Without this, a restaurant with legacy data could not be saved at all (see Backend work implied). "At least one name" is checked only when `nameAr` or `nameEn` changed.

| Part                                       | Type           | Rule                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| path `grantId`                             | GUID           | Grant id.                                                                                                                                                                                                                                                                     |
| body `nameAr`                              | string or null | 2..100 chars. At least one of `nameAr` / `nameEn` is required. (New validator; the existing backend has no name rules.)                                                                                                                                                       |
| body `nameEn`                              | string or null | 2..100 chars.                                                                                                                                                                                                                                                                 |
| body `descriptionAr`                       | string or null | Max 1000. (New validator.)                                                                                                                                                                                                                                                    |
| body `descriptionEn`                       | string or null | Max 1000.                                                                                                                                                                                                                                                                     |
| body `callCenterNumber`                    | string or null | digits only, 1..15, or empty (no `+`). (New validator.)                                                                                                                                                                                                                       |
| body `cuisine`                             | string or null | Cuisine **code** from `Lookups.cuisines` (the 21 seeded cuisines, see data-model.md, Lookups (seed values); for example `EGYPTIAN`, `LEBANESE`); the backend resolves the code to `cuisine_type_id`. Unknown code (when changed): 400 with code `cuisine`.                    |
| body `priceRange`                          | string or null | Price-range **code** from `Lookups.priceRanges`: `$`, `$$`, `$$$` or `$$$$` (Cheap, Moderate, Expensive, Luxury); the backend resolves the code to `price_range_id`. Unknown code (when changed): 400 with code `priceRange`.                                                 |
| body `socialLinks`                         | object         | Required: `{ "facebook", "instagram", "x", "youtube", "snapchat", "tiktok" }`, each string or null (null or empty clears the link). `x` is stored in the `twitter` column. `https` URL, max 300 (new validator; the backend validates no URLs today). No WhatsApp or Website. |
| body `businessType`, `domain`, `subdomain` | n/a            | **Read-only, must not be sent.** If present (even unchanged): 400 `Grant.ReadOnlyField`, nothing saved. Business type has no update endpoint in the backend at all (set at restaurant creation only).                                                                         |

**200 response**: `{ "section": <basics object as in Restaurants/{id}/Details>, "expiresAt": "..." }`. `logoUrl`, `domain`, `subdomain`, `businessType` in `section` are returned unchanged from storage. `logoUrl` is a presigned URL valid for 1 hour, or the permanent public redirect `{PaymentSettings:ApiBaseUrl}/api/public/restaurants/{id}/logo` (backend choice; the browser treats it as an **opaque** URL, never modifies it, and refetches the section when it expires).

- Errors: common preconditions; 400 `Grant.ReadOnlyField`, field validation errors (changed fields only).

---

### 9. PUT `SuperAdmin/Grants/{grantId}/Restaurant/OrderingSettings` (R)

Backed by the owner `PUT Restaurant/OrderingSettings` core logic (columns on `restaurants`).

| Part                       | Type        | Rule                                                                                                                                                                                                                                                                              |
| -------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| path `grantId`             | GUID        | Grant id.                                                                                                                                                                                                                                                                         |
| body `offersDelivery`      | bool        | Required.                                                                                                                                                                                                                                                                         |
| body `offersPickup`        | bool        | Required.                                                                                                                                                                                                                                                                         |
| body `paymentTiming`       | string enum | Required: `PayLater` (orders go to the kitchen before payment) or `PayFirst` (orders held until paid). `PayFirst` requires online payment to be enabled (`enableOnlinePayment` true in the stored settings, or set in the same session); otherwise 400 with code `paymentTiming`. |
| body `payFirstHoldMinutes` | int         | Required, 5..240 (existing validator). Stored even when `paymentTiming` is `PayLater`.                                                                                                                                                                                            |
| body `confirmMenuOnly`     | bool        | Required. When `offersDelivery` and `offersPickup` are both `false` the backend requires `confirmMenuOnly = true` (the restaurant becomes a menu-only display); otherwise 400 with code `confirmMenuOnly`. When at least one channel is on, send `false`.                         |

**200 response**: `{ "section": { "offersDelivery": true, "offersPickup": true, "paymentTiming": "PayLater", "payFirstHoldMinutes": 30 }, "expiresAt": "..." }` (the `orderingSettings` object of Details).

- Errors: common preconditions; 400 field validation errors.

---

### 10. POST `SuperAdmin/Grants/{grantId}/Restaurant/Logo` (R)

Upload or replace the restaurant logo. Backed by the owner `UpdateRestaurantMainInfo` logo path.

| Part                              | Type | Rule                                                                                                                                                                           |
| --------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| path `grantId`                    | GUID | Grant id.                                                                                                                                                                      |
| body (multipart/form-data) `file` | file | Required, exactly one. `image/jpeg` (jpg, jpeg) or `image/png`; **webp is not allowed**; max 2 MB. There is no pixel-dimension limit and no byte-content check in the backend. |

**200 response**: `{ "section": { "logoUrl": "<presigned or public redirect URL>" }, "expiresAt": "..." }` (the `logoUrl` field of the basics section; opaque URL that is never modified, see endpoint 8: the browser uses this new URL or refetches the section).

- Errors: common preconditions; 400 for wrong type, too large, or no file, using the existing `Error.Restaurant.Logo.*` codes (exact strings to be confirmed by the backend; the browser maps them to a type message and a size message). **Not 413 or 415.**
- `logo_crop_metadata` is not part of this contract.

---

### 11. PUT `SuperAdmin/Grants/{grantId}/Restaurant/Settings` (R)

Backed by `PUT UserSetting/UpdateUserSetting` core logic (one `user_settings` row per restaurant and key). The backend must write these keys for the grant's restaurant, with `user_id` null.

| Part                                 | Type   | Rule                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| path `grantId`                       | GUID   | Grant id.                                                                                                                                                                                                                                                                                                                                                                                                    |
| body `currency`                      | string | **Optional** (decided 2026-12-02), one of `EGP`, `USD`, `SAR` when present. Omitted = unchanged (the stored value is left as is; a restaurant with no currency keeps none). The browser never sends `''`: with no currency chosen it omits the key. A present value outside the list: 400 with code `currency`. The backend stores a free string with no ISO check, so the new validator enforces this list. |
| body `enableTax`                     | bool   | Required. Stored as `"true"`/`"false"` (the only accepted values).                                                                                                                                                                                                                                                                                                                                           |
| body `enableOnlinePayment`           | bool   | Required (key `EnableOnlinePayment`). Turning it off while `paymentTiming` is `PayFirst`: 400 with code `enableOnlinePayment`.                                                                                                                                                                                                                                                                               |
| body `enableCashOnDelivery`          | bool   | Required (key `EnableCahsOnDelivery`, misspelled in the backend; the wire name here is `enableCashOnDelivery`).                                                                                                                                                                                                                                                                                              |
| body `restaurantUnderConstruction`   | bool   | Required (key `RestaurantUnderConstruction`; stops web orders).                                                                                                                                                                                                                                                                                                                                              |
| body `taxRatePercent`, `taxIncluded` | n/a    | **Not editable and not part of the body.** The tax rate is fixed at 14 (the backend forces `TaxPercentage` to `14` on every write and ignores other values); tax is always inside the price, so there is no "tax included" concept.                                                                                                                                                                          |

**200 response**: `{ "section": { "currency": "EGP", "taxRatePercent": 14, "enableTax": true, "enableOnlinePayment": true, "enableCashOnDelivery": true, "restaurantUnderConstruction": false }, "expiresAt": "..." }` (the `settings` object of Details; `taxRatePercent` is read-only, always 14).

- Errors: common preconditions; 400 field validation errors.

---

### 12. PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Info` (R)

Edit branch names, addresses, phones and the branch flags. Backed by `UpdateBranchGeneralInfo` plus `UpdateBranchOperationSettings` core logic (the owner handler has no validator, so the rules below are new).

| Part                            | Type           | Rule                                                                    |
| ------------------------------- | -------------- | ----------------------------------------------------------------------- |
| path `grantId`                  | GUID           | Grant id.                                                               |
| path `branchId`                 | GUID           | Must belong to the grant's restaurant, else 404 `Grant.TargetNotFound`. |
| body `nameAr`                   | string         | Required, 2..100.                                                       |
| body `name`                     | string         | Required, 2..100 (English name).                                        |
| body `addressAr`                | string or null | Max 300.                                                                |
| body `address`                  | string or null | Max 300 (English address).                                              |
| body `phoneNumber`              | string or null | `+` and 7..16 digits.                                                   |
| body `alternativePhoneNumber`   | string or null | Same rule.                                                              |
| body `isOnlineOrderingDisabled` | bool           | Required.                                                               |
| body `isPickupDisabled`         | bool           | Required.                                                               |
| body `isDeliveryDisabled`       | bool           | Required.                                                               |
| body `isBusy`                   | bool           | Required.                                                               |

City, governorate, country, `isMain`, `isDisabled` and the branch image are **read-only for the portal** (the backend would accept them through other endpoints, the portal does not expose them) and are ignored if sent.

**200 response**: `{ "section": <the whole updated branch object as in Restaurants/{id}/Details branches[]>, "expiresAt": "..." }`.

- Errors: common preconditions; 400 field validation errors.

---

### 13. PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/WorkingHours` (R)

**Replaces the whole schedule** of the branch. The backend stores one row per (branch, day) and **deletes days absent from the payload**, so the request always sends all 7 days.

| Part                       | Type           | Rule                                                                                                                                                                                                                                                                             |
| -------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| path `grantId`, `branchId` | GUID           | As endpoint 12.                                                                                                                                                                                                                                                                  |
| body `days`                | array of 7     | Required, exactly 7 rows, each `day` once. Row: `{ day, is24Hours, from, to }`.                                                                                                                                                                                                  |
| row `day`                  | string enum    | `SAT`, `SUN`, `MON`, `TUE`, `WED`, `THU`, `FRI`. The backend maps the code to the day GUID `a569e9a8-683e-455e-9b9d-00000000000N` (N = 1 SAT, 2 SUN, 3 MON, 4 TUE, 5 WED, 6 THU, 7 FRI) and back. The browser never sees the GUIDs. There is no numeric day and no "0 = Sunday". |
| row `is24Hours`            | bool           | Required. When `true`, `from` and `to` must be `null`.                                                                                                                                                                                                                           |
| row `from`, `to`           | string or null | `HH:mm`, 24-hour, branch-local. Both `null` or both set. Both `null` with `is24Hours` false = **closed** (the row is still sent). Both set: `from != to`; **`from > to` means the day ends after midnight (overnight)**.                                                         |

Request example:

```json
{
  "days": [
    { "day": "SAT", "is24Hours": false, "from": "10:00", "to": "23:00" },
    { "day": "SUN", "is24Hours": false, "from": "10:00", "to": "23:00" },
    { "day": "MON", "is24Hours": false, "from": "10:00", "to": "23:00" },
    { "day": "TUE", "is24Hours": false, "from": "10:00", "to": "23:00" },
    { "day": "WED", "is24Hours": false, "from": "18:00", "to": "02:00" },
    { "day": "THU", "is24Hours": true, "from": null, "to": null },
    { "day": "FRI", "is24Hours": false, "from": null, "to": null }
  ]
}
```

**200 response**: `{ "section": <whole updated branch object>, "expiresAt": "..." }` (`workSchedule` in the same 7-row shape as in Details, ordered SAT..FRI).

- Errors: common preconditions; 400 field validation errors (not 7 rows, duplicate or unknown day, bad time, `from == to`, times on a 24-hour or closed row).

---

### 14. PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Location` (R)

The backend command `UpdateBranchLocation` also **overwrites `address` and `addressAr`** (null when not sent), so the browser **must send the current stored addresses together with the new point**.

| Part                       | Type           | Rule                                                                                              |
| -------------------------- | -------------- | ------------------------------------------------------------------------------------------------- |
| path `grantId`, `branchId` | GUID           | As endpoint 12.                                                                                   |
| body `latitude`            | number         | Required, finite. The point must be inside Egypt (two-stage check below).                         |
| body `longitude`           | number         | Required, finite. Same.                                                                           |
| body `address`             | string or null | Required member, the current English address (unchanged unless the user also edited it), max 300. |
| body `addressAr`           | string or null | Required member, the current Arabic address, max 300.                                             |

**Egypt check (verified in `origin/main`, `EgyptBoundary.ContainsPoint` used by `UpdateBranchLocationCommandValidator`)** has two stages:

1. **Bounding box**, both ends **inclusive** (`>=` and `<=`): longitude **24.6 to 37.0**, latitude **21.9 to 31.8**. `NaN` and infinite values fail. A point outside the box fails immediately.
2. **Polygon**: a point inside the box is then tested with `Covers` against Egypt's national border (an embedded WKT multipolygon: mainland plus Red Sea and Mediterranean islands). `Covers` includes the border and coastline. **The polygon is not published to the browser.**

The browser can therefore only pre-check the box (the exact constants above, inclusive edges); a point inside the box but outside the border (for example just across the Libyan or Israeli border, or at sea) still passes the client check and is **rejected by the server**. The server is authoritative; the browser must handle the server error too.

**200 response**: `{ "section": <whole updated branch object>, "expiresAt": "..." }`.

- Errors: common preconditions; 400 `OutsideEgypt` (point outside Egypt: the backend's validator message is `Error.Branch.Location.OutsideEgypt`; whether it surfaces as `error.code` or as a `validationErrors[].code` (the property name, probably `Location`) with that message is **to confirm**, so the browser matches `OutsideEgypt$` on both `error.code` and `validationErrors[].code` / `message`), field validation errors.

---

### 15. PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Delivery` (R)

Branch-level delivery settings. Delivery fee and distance belong to the **branch**, not to delivery zones. Backed by `UpdateBranchDeliverySettings`.

| Part                               | Type   | Rule                                                                                                                                                                    |
| ---------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| path `grantId`, `branchId`         | GUID   | As endpoint 12.                                                                                                                                                         |
| body `enableDeliveryAmountService` | bool   | Required.                                                                                                                                                               |
| body `deliveryServiceAmount`       | number | **Not nullable.** `>= 0`; `> 0` when `enableDeliveryAmountService` is true; send `0` when it is false. Restaurant currency. The backend has no maximum or decimal rule. |
| body `maximumDeliveryDistance`     | number | **Not nullable**, `> 0`. **Metres** in the API (assumed, the backend default is 20000), shown in kilometres in the UI. Unit is an open question for the team.           |

**200 response**: `{ "section": <whole updated branch object>, "expiresAt": "..." }`.

- Errors: common preconditions; 400 field validation errors.

---

### 16. PUT `SuperAdmin/Grants/{grantId}/Devices/{deviceId}/Name` (R)

Rename a device. The backend has no rename-only command (the existing `UpdateDevice` requires `DeviceTypeId` and has no branch-access check), so a **new rename-only command** is needed, with a grant-scoped check that the device belongs to the grant's restaurant.

| Part            | Type   | Rule                                                                                                                                                                                                                                   |
| --------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| path `grantId`  | GUID   | Grant id.                                                                                                                                                                                                                              |
| path `deviceId` | GUID   | Must belong to the grant's restaurant, else 404 `Grant.TargetNotFound` (the backend's own not-found code, `Device.NotFound`, is **mapped** to `Grant.TargetNotFound` by the new controller; the browser never sees `Device.NotFound`). |
| body `name`     | string | Required, 1..60 chars after trim. (New validator.)                                                                                                                                                                                     |

**200 response**: `{ "section": <a devices[] item of Details>, "expiresAt": "..." }` with: `id`, `name`, `appType` (`Pos` or `Kds`), `deviceType` (`Mobile` or `Pc`; the wire value is `Pc`, not `PC`), `model`, `os`, `osVersion`, `appVersion`, `lastSeenAt`, `isActive` (derived from `device_token_hash`, not from the `is_active` column), `activatedAt`, `deactivatedAt`. Never tokens, token hashes, IP, MAC or network info.

- Errors: common preconditions; 400 field validation errors.

---

### 17. POST `SuperAdmin/Grants/{grantId}/Devices/{deviceId}/Deactivate` (R)

Deactivate a device. **Idempotent**: an already-deactivated device returns 200 with the current state and **no new Change entry** (the backend already returns 200 with 0 sessions ended). There is no reactivation endpoint; the device needs a new activation code.

| Part                       | Type | Rule            |
| -------------------------- | ---- | --------------- |
| path `grantId`, `deviceId` | GUID | As endpoint 16. |
| body                       | `{}` | Empty object.   |

What the backend does (existing `DeactivateDevice` behaviour; the browser relies on none of it except the result): ends all sessions of the device, clears `device_token_hash`, sets `deactivated_at` and `deactivated_by_user_id`; after commit publishes MQTT `deviceDeactivated/{restaurantId}/{deviceId}` and deactivates the push registration. The `isActive` returned is derived, so it is `false` afterwards.

**200 response**: same shape as endpoint 16 with `isActive: false` and `deactivatedAt` set.

- Errors: common preconditions; 404 `Grant.TargetNotFound` (the backend's `Device.NotFound` is mapped to this code; a device of another restaurant gets the same answer as an unknown id).

---

## Notifications

The portal reuses the **existing** notification endpoints; they are **not redefined** here and their behaviour is unchanged. This contract adds notification categories and a link target and documents the shape as consumed by the portal.

Existing endpoints consumed (paths include the `api/` prefix; no `X-Branch-Id` header is sent; they key on the bearer's user id and need no restaurant or subscription):

| Endpoint                                 | Used for                                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------- |
| GET `api/Notifications/GetMy`            | Paged list of the caller's notifications (`{items, pageNumber, pageSize, totalCount}`) |
| GET `api/Notifications/GetMyLatest`      | Latest notifications for the bell dropdown                                             |
| GET `api/Notifications/GetMyUnreadCount` | Unread badge count                                                                     |
| POST `api/Notifications/MarkAsRead/{id}` | Mark one notification read                                                             |
| POST `api/Notifications/MarkAllAsRead`   | Mark all read                                                                          |

`NotificationItem` as consumed:

```json
{
  "id": "5f4e3d2c-1b0a-4f9e-8d8c-7b6a5f4e3d2c",
  "title": "New support request #1042",
  "body": "Al Sham Restaurant sent a support request.",
  "categoryCode": "support_request_new",
  "categoryName": "Support requests",
  "icon": "support_agent",
  "color": "#2563EB",
  "priority": "ActionNeeded",
  "imageUrl": null,
  "actionLink": "superadmin:support-requests/b7a6958e-4d3c-42b1-a09f-8e7d6c5b4a32",
  "isRead": false,
  "readAt": null,
  "createdAt": "2026-11-28T11:15:00+02:00"
}
```

- `priority` values (real): `Critical`, `ActionNeeded`, `Digest`. `color` is a hex string. `createdAt` and `readAt` carry the Cairo offset (existing behaviour).
- **Platform users** have no restaurant. The inbox is keyed on the user id. The empty-GUID tenant `00000000-0000-0000-0000-000000000000` exists only in the MQTT topic.
- Real-time: MQTT topic `notificationInboxChanged/00000000-0000-0000-0000-000000000000/{userId}`; the payload is just a "changed" ping (no notification data). On a ping the browser refetches `GetMyUnreadCount` and `GetMyLatest`. There is no grants topic.
- **Localisation**: title and body are stored as literal pairs (`Title`, `TitleAr`, `Body`, `BodyAr`), not templates. On read the server picks one per `Accept-Language` (any `en*` gives English, everything else Arabic) and falls back to the other language if the chosen one is empty. The values are composed (grant number, restaurant name, holder name filled in) at creation time, in both languages. `categoryName` is localised the same way. Switching language re-renders old items.

### New categories (backend work: constants, seeder rows, migration)

Categories are seeded with EF `HasData` in `NotificationCategorySeeder`, with fixed ids in `NotificationCategoryIds`, so each new category needs an id constant, a seeder row with the **System bit** set, and an EF migration. There are nine today (none support-related).

| `categoryCode`               | Sent to                                                       | When                                                                                | `priority`     | `icon`          | `color` (hex)     |
| ---------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------- | --------------- | ----------------- |
| `support_request_new`        | ALL platform users (every holder of `PlatformAdministration`) | When a support request / grant is created                                           | `ActionNeeded` | `support_agent` | `#2563EB` (blue)  |
| `support_grant_expiring`     | ALL platform users                                            | ONCE per grant, when less than 24 h remain and the grant is still New or InProgress | `Critical`     | `timer`         | `#DC2626` (red)   |
| `support_request_taken_over` | The **previous holder only**                                  | When a takeover succeeds                                                            | `ActionNeeded` | `swap_horiz`    | `#D97706` (amber) |

`Digest` is not used by these three categories. Priority and colour values are suggestions; the backend may adjust to match the existing categories' conventions.

- **`actionLink` and `NotificationTargets`**: the decided link is `superadmin:support-requests/{grantId}` (not an `admin:` path). `NotificationTargets` (the validator in `Application/Services/Notifications/NotificationTargets.cs`) today allows only `admin:{path}` and the `pos:` targets for staff audiences and would refuse `superadmin:`. **The backend must extend it to accept `superadmin:support-requests/{id}`** (max 500 characters). The portal parses the link, marks the notification read and opens page 5 with that request in view and highlighted. A link to a missing request shows a "request not found" state (the endpoint 3 404).
- `categoryName` examples: ar `طلبات الدعم` / en `Support requests`.
- Title/body examples (stored as pairs, picked per `Accept-Language`):

| Category                     | Arabic                                                                                            | English                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `support_request_new`        | title `طلب دعم جديد رقم 1042`; body `أرسل مطعم الشام طلب دعم.`                                    | title `New support request #1042`; body `Al Sham Restaurant sent a support request.`                                      |
| `support_grant_expiring`     | title `ينتهي طلب الدعم رقم 1042 خلال يوم`; body `تنتهي صلاحية طلب مطعم الشام بعد أقل من 24 ساعة.` | title `Support request #1042 expires in 1 day`; body `The request from Al Sham Restaurant expires in less than 24 hours.` |
| `support_request_taken_over` | title `تم تسلّم طلب الدعم رقم 1042`; body `تولّى سارة نبيل طلب مطعم الشام من عندك.`                 | title `Support request #1042 was taken over`; body `Sara Nabil took over the request from Al Sham Restaurant from you.`   |

(The restaurant name in the stored body is the Arabic name in the Arabic pair and the English name in the English pair.)

- No notification embeds the owner's message text (kept out of bell items) or any personal data beyond the staff member's display name.

### Scheduler requirement (backend work)

- A hosted service (existing pattern, `Middlewares/HostedServicesConfiguration.cs`) runs **at most every 5 minutes** (the notification may therefore be up to 5 minutes late). It finds grants with stored status New or InProgress, `now < expiresAt`, `expiresAt - now < 24 h` and `expiring_notified_at IS NULL`, sets `expiring_notified_at = now` with a conditional update (compare-and-set) and creates ONE `support_grant_expiring` notification per platform user. It is **idempotent per grant**: concurrent job runs, retries and restarts never produce a second notification; a grant that became Done or Expired before the job ran is skipped. The marker update and notification creation are in one transaction. The sweeper's work is audited through an audited path (system actor).
- **Expired is derived** (`now >= expiresAt`), not stored by this job: if the job is down, statuses and tables stay correct, only the 1-day notification is late.
- `support_request_new` is created in the same transaction as the grant (creation is on the restaurant side). `support_request_taken_over` is created in the TakeOver transaction.

---

## Error codes

Every error is a Result body (`error.code`, `error.message`) unless a row says otherwise. Field validation errors use the property name as `code` (400).

| HTTP | error.code                                                                        | When                                                                                                                                | What the browser does                                                                                          |
| ---- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 401  | (empty body when there is no token)                                               | Missing/invalid/expired token                                                                                                       | Tries silent renewal once; otherwise "session expired" and back to sign-in, unsaved work surfaced first        |
| 403  | permission-denial body `{ error: "Forbidden", permission, message, timestamp }`   | Token without `PlatformAdministration`                                                                                              | Signs out, shows "this portal is for platform staff only"                                                      |
| 400  | property name (for example `tab`, `nameAr`)                                       | Malformed/invalid body, query or enum; details in `validationErrors`                                                                | Shows field messages; nothing saved                                                                            |
| 400  | `SuperAdmin.Paging.Invalid`                                                       | `pageNumber < 1` or `pageSize` outside 1..50 or not an integer (`Grants/All`, `Grants/{id}/Changes`); one code for every paged list | Generic error with Retry (client bug); nothing saved                                                           |
| 400  | `Grant.ReadOnlyField`                                                             | Basics body contains `businessType`, `domain` or `subdomain`                                                                        | Shows "this field cannot be changed"; nothing saved                                                            |
| 400  | `Error.Restaurant.Logo.*` (existing; exact codes to confirm)                      | Logo wrong type (not jpg/jpeg/png), too large (> 2 MB) or missing                                                                   | Shows allowed types / size limit message                                                                       |
| 400  | `OutsideEgypt` (message `Error.Branch.Location.OutsideEgypt`; matched tolerantly) | Branch location outside the Egypt box or border                                                                                     | Shows the location error; nothing saved                                                                        |
| 404  | `Grant.NotFound`                                                                  | Grant id does not exist                                                                                                             | Shows "request not found" state                                                                                |
| 404  | `Grant.TargetNotFound`                                                            | Branch or device id not in the grant's restaurant                                                                                   | Shows "item no longer exists"; refreshes the section                                                           |
| 403  | `Grant.NotHolder`                                                                 | Edit/Complete by a user who is not the current holder (`value.holder`)                                                              | Ends edit mode; says the request is now handled by `holder.name`; keeps saved changes; unsaved-changes warning |
| 409  | `Grant.AlreadyStarted`                                                            | Start lost the race, or a Start by another admin on a grant that is already InProgress (`value.holder`)                             | Shows "already being handled by X"; refreshes the row; offers Take over                                        |
| 409  | `Grant.AlreadyDone`                                                               | Start on a Done grant                                                                                                               | Shows "request already completed"; refreshes                                                                   |
| 409  | `Grant.Expired`                                                                   | Start, TakeOver, Complete or any edit after `expiresAt`                                                                             | Ends edit mode; shows Expired; refreshes the row                                                               |
| 409  | `Grant.HolderChanged`                                                             | TakeOver with a stale `expectedHolderId` or lost race (`value.holder`)                                                              | Refreshes the dialog with the current holder; no change made                                                   |
| 409  | `Grant.AlreadyHolder`                                                             | TakeOver by the current holder                                                                                                      | Shows "you already handle this request"; opens it                                                              |
| 409  | `Grant.NotInProgress`                                                             | TakeOver/edit/Complete when status is New or Done                                                                                   | Shows the matching message; refreshes the grant                                                                |
| 409  | `Grant.StaleVersion`                                                              | Start/TakeOver/Complete: status and holder checks pass but the sent `version` differs (rare, e.g. a holder cycle A to B to A)       | Refreshes the grant and shows the current state; the user decides again                                        |
| 500  | ProblemDetails (existing)                                                         | Unexpected failure                                                                                                                  | Shows generic error with Retry; never shows `detail`; the change is not shown as saved                         |

The browser maps `ERRORS.<code>` i18n keys and falls back to the server `message`. 404/405 (no code) are returned for non-existent routes such as branch create/delete, delivery-zone writes and image endpoints.

Removed versus the draft: `Auth.Unauthenticated`, `Auth.Forbidden`, `Auth.NotPlatformUser`, `Validation.*`, `Grant.DomainReadOnly` (renamed `Grant.ReadOnlyField`), `Grant.PlanLimitExceeded`, `Idempotency.KeyReused`, `Server.Error` (none exist in the backend).

## Mock obligations

The mock services (`environment.useMocks`) must reproduce the real contract exactly, so switching to the HTTP service changes nothing for the UI:

- Return `Result<T>` bodies (including `hasValidationErrors` and an empty `error` object on success) with the HTTP statuses above: 400, 403, 404, 409 (Result body with `error.code`, and `value.holder` where stated). **Never** produce 413, 415 or 422, ProblemDetails for 409, `Idempotency-Key` handling, plan-limit errors, delivery-zone writes or image endpoints.
- Return empty-body 401 and the permission-denial 403 body for the corresponding cases.
- Format instants with an explicit offset (alternate `+00:00` and `+02:00`; never `Z` only) and notification instants with `+02:00`; working-hour times as `HH:mm`; enums as strings.
- Implement `version` compare-and-set for Start/TakeOver/Complete (including the replay rule), holder rules, derived Expired, and the 7-row working-hours replace. A second Start by another admin on an InProgress grant returns `Grant.AlreadyStarted` with `value.holder`. `Grant.StaleVersion` is produced by an explicit mock flag (forces it on Start/TakeOver/Complete) and by the holder-cycle case; **precedence**: the specific outcomes (`Grant.AlreadyStarted`, the same-holder replay, `Grant.AlreadyDone`, `Grant.Expired`, `Grant.NotInProgress`, `Grant.NotHolder`, `Grant.AlreadyHolder`, `Grant.HolderChanged`) are evaluated first, and the forced `Grant.StaleVersion` applies only when none of them applies.
- Apply the Basics **changed-fields-only** rule (a seeded restaurant with legacy values such as a short hotline, a non-`https` link and a short name can be saved untouched), the nested `socialLinks` request versus flat response shape, and the codes validated against the Lookups seed.
- Apply the **Egypt bounding box** exactly (lon 24.6..37.0, lat 21.9..31.8, inclusive) to the Location call, and provide a mock-only trigger for `OutsideEgypt` that the client pre-check cannot block (a branch named `Outside Box Branch` whose Location save always returns `OutsideEgypt`).
- `Grants/{id}/Changes` is paged with the **flat** wrapper `{serverNow, grantId, number, items, pageNumber, pageSize, totalCount}` (no nested `changes` object, the same shape in the mock, the HTTP service and the data model) and seeds a grant with more than 50 entries.
- **Mock-only takeover simulation** (not part of the HTTP contract, installed only through the mock registry): on an InProgress grant held by the signed-in mock admin, "Simulate takeover by another admin" changes the holder to another mock admin (admin C), bumps `version`, writes a `TakeOver` change entry, and adds the `support_request_taken_over` notification to the **previous holder only** (the signed-in admin whose edit is ended); that admin's next edit call then returns 403 `Grant.NotHolder` with `value.holder` = C, exactly as a real takeover would.
- Several open grants per restaurant are allowed: the seed holds at least one restaurant with **two open grants**, and grants with **each** `complainType` (`suggestion`, `complaint`, `support`). `complainType` is returned on every list item and on the detail; the demonstration timer may pick any active restaurant.
- Use the paging shape `{items, pageNumber, pageSize, totalCount}` plus `tabCounts` and `serverNow`.
- Return the section shapes of `Restaurants/{id}/Details` (no gallery, six social links, no plan limits, view-only zones).
- Seed notifications with the three categories, hex colours, ar/en pairs picked by `Accept-Language`, and fire the MQTT-ping equivalent.

## Backend work implied

New work in `ja3an.be.system` that this contract needs (also listed in plan.md):

1. **Grant data**: a grants table (id, `number` from a sequence, `restaurant_id`, message up to 2000, status New/InProgress/Done, `holder_id`, `version`, created/started/completed timestamps, `expiring_notified_at`); a number sequence; a `complain_type` column (`suggestion` | `complaint` | `support`, closed enum). Grants are created by the **existing** restaurant endpoint `POST api/ContactUs/CreateSupport` (form fields `Message` and `ComplainType`), which also creates the `support_request_new` notification (that notification does **not** carry the type); several grants per restaurant are allowed, so there is no unique index and no new restaurant permission. Risk to record: two staff members may hold two open grants of the same restaurant and edit the same data.
2. **Grant-scoped service layer** for the edit endpoints: the existing owner handlers take the restaurant from the caller and refuse other restaurants' branches, so each command's core must take an explicit restaurant id (or a parallel set is built), plus a "target belongs to the grant's restaurant" check on every endpoint. Open question: shared service layer vs separate commands.
3. **New commands**: device rename-only; Basics/social-links merge (full replace, absent names must not null the data) **with validators that run only on fields whose value changed versus the stored value** (legacy values stay savable; the cuisine and price-range code checks are against the `Lookups` lists); Settings write for the five keys; WorkingHours day-code mapping.
4. **New controller behaviour**: Result body with 400/403/404/409 mapping for the `Grant.*` codes, string enum converters, the single paging shape, `version` compare-and-set, `value.holder` on holder-bearing failures, registration in `EndpointAuthorizationCoverageTests`.
5. **Audit**: a grant column on the audit row; an `IAuditChangeScope` is **not** needed because no values are stored; new handlers insert their own audit row before commit; platform-only rows must not appear in the restaurant owner's audit viewer (`restaurant_id` null for those rows or filtered); the 8,000-character cut of `details_json` must not apply to these rows.
6. **Notifications**: three categories (constants, seeder rows with System bit, migration); `NotificationTargets` extended for `superadmin:support-requests/{id}`; ar+en title/body pairs; the expiry sweeper (hosted service, <= 5 minutes, compare-and-set `expiring_notified_at`).
7. **Read side**: the `Restaurants/{id}/Details` section shapes the edit responses reuse, and `SuperAdmin/Lookups` for the Basics dropdowns (dashboards contract).
8. **Egypt location check**: the existing `EgyptBoundary.ContainsPoint` (box then polygon) is reused for the Location call; confirm how the `OutsideEgypt` failure is surfaced (`error.code` versus a field error with the message `Error.Branch.Location.OutsideEgypt`) and map the failure to a stable code.

## Assumptions and open questions

| #   | Assumption / question                                                                                                                                                                                                                                                                                                                                                                                                                          | Evidence                                                                                                                                                                                                | Impact if wrong                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Platform users' notifications are keyed on the user id and need no restaurant; the empty-GUID tenant is only in the MQTT topic                                                                                                                                                                                                                                                                                                                 | Verification check 11 (code reading, not run live)                                                                                                                                                      | Bell behaviour needs a tenant-resolution change                                                                                                       |
| 2   | Notification titles/bodies are stored as ar + en pairs and picked per `Accept-Language`                                                                                                                                                                                                                                                                                                                                                        | Verified (`NotificationInbox.cs`)                                                                                                                                                                       | n/a (confirmed)                                                                                                                                       |
| 3   | A hosted-service facility exists for a <= 5 minute sweeper                                                                                                                                                                                                                                                                                                                                                                                     | Verified pattern (`HostedServicesConfiguration.cs`); the compare-and-set marker is new                                                                                                                  | Expiring notification late or missing; statuses stay correct (derived)                                                                                |
| 4   | Several open grants per restaurant are allowed; grants come from the existing `POST api/ContactUs/CreateSupport` (`Message` + `ComplainType`)                                                                                                                                                                                                                                                                                                  | Backend decision 2026-11-30                                                                                                                                                                             | Two staff may hold two open grants of one restaurant and edit the same data                                                                           |
| 5   | Grant volume stays at about 30 per month so Table 1 needs no paging                                                                                                                                                                                                                                                                                                                                                                            | Unknown (business)                                                                                                                                                                                      | Table 1 needs paging                                                                                                                                  |
| 6   | The owner's message is plain text up to 2000 chars                                                                                                                                                                                                                                                                                                                                                                                             | No field exists today                                                                                                                                                                                   | Truncation/sanitising rules change                                                                                                                    |
| 7   | The grant row holds `version`, `holder_id`, timestamps and `expiring_notified_at` and is updated with conditional statements (the `xmin` claim pattern exists)                                                                                                                                                                                                                                                                                 | Pattern exists, not built for grants                                                                                                                                                                    | Start/TakeOver races not atomic                                                                                                                       |
| 8   | **Table membership, order and tab counts are server-authoritative.** The browser refetches Tables 1 and 2 (coalesced, no timer polling) on the notification ping, tab visibility regained, MQTT reconnect, after the user's own Start / TakeOver / Complete, and **once when a visible row crosses a boundary** (1 day left, 3 days old, 7 days) as computed from `serverNow`; between refetches it only ticks countdown text. No grants topic | Constitution XXIV (no polling); verified no grants topic                                                                                                                                                | A cross-user change that sends no notification shows on the next focus, boundary refetch or reload                                                    |
| 9   | Delivery distance unit                                                                                                                                                                                                                                                                                                                                                                                                                         | `maximum_delivery_distance` is a non-nullable double, default 20000, unit undocumented                                                                                                                  | **Open question**: metres assumed in the API, shown in km; wrong unit makes the displayed distance wrong by 1000x                                     |
| 10  | Audit values                                                                                                                                                                                                                                                                                                                                                                                                                                   | No before/after values (product decision); the default serializer stores the whole command                                                                                                              | **Open question** for the team lead: deviation from constitution section 8                                                                            |
| 11  | One shared service layer vs separate super-admin commands for the edits                                                                                                                                                                                                                                                                                                                                                                        | Verification section 7 item 1                                                                                                                                                                           | **Open question**: does not change the HTTP contract, changes backend effort                                                                          |
| 12  | Exact backend error code strings (`Error.Restaurant.Logo.*`, `OutsideEgypt`, `Device.NotFound`)                                                                                                                                                                                                                                                                                                                                                | `OutsideEgypt`: validator message `Error.Branch.Location.OutsideEgypt` verified, code vs field-error surface to confirm; `Device.NotFound` is mapped to `Grant.TargetNotFound`; Logo strings not copied | Frontend i18n keys need the real strings; the browser matches Logo errors by `/Logo/` plus a type/size hint and `OutsideEgypt$` on codes and messages |
| 13  | The `cuisines` and price-range lookups can be addressed by code (backend resolves to ids); the lists come from `SuperAdmin/Lookups`                                                                                                                                                                                                                                                                                                            | Verification check 1 (lookups hold codes); seed values read from `origin/main` (data-model.md)                                                                                                          | The contract would switch to ids                                                                                                                      |
| 14  | The six social-link columns are written by the same new Basics command although the owner flow uses a separate endpoint and permission                                                                                                                                                                                                                                                                                                         | Verification check 1                                                                                                                                                                                    | A separate social-links endpoint would be added                                                                                                       |
| 15  | `PayFirst` with online payment disabled is rejected by the backend                                                                                                                                                                                                                                                                                                                                                                             | Verification section 3 table (row 8)                                                                                                                                                                    | The rule moves to the browser only                                                                                                                    |

Removed from the draft's assumption table because the backend contradicts them: idempotency keys (and `Idempotency.*`), plan limits (`maxDeliveryZonesPerBranch`, `maxImages`), day ids 0..6, working hours as `{from,to,days}` rows, zone add/edit/delete fields, read-only city/governorate/country, `taxIncluded`, editable `taxRatePercent`, webp logos, CDN logo URL, empty-GUID tenant as the notification inbox key.

## Versioning

- **Draft v2**. Additive changes (new response fields, new notification categories, new enum values documented as extensible) are non-breaking and clients ignore unknown fields. Removing/renaming a field, changing a type, status value or error code, or tightening a rule is breaking and requires a new version agreed with the backend, with this contract and the mock services updated in the same change.
- `status`, `kind` and `tab` enums are closed for v1 except where stated; `area` / `subArea` / `action` may gain values (the client falls back to a generic label).

## Changes from Draft v1

**complainType (2026-11-30, still Draft v2, additive)**: every item of `Grants/New` and `Grants/All` and the detail of `Grants/{id}` (and of Start, TakeOver, Complete) carries `complainType` (`suggestion` | `complaint` | `support`, closed string enum, never null, a label only with no behaviour difference by type; the portal shows a neutral label for an unexpected value as a safety net). The "at most one open grant per restaurant" rule is removed: grants are created by the existing `POST api/ContactUs/CreateSupport` (form fields `Message` and `ComplainType`) and several per restaurant are allowed. Confirmed by the backend: no legacy rows without a value, `support_request_new` does not carry the type, no new restaurant permission. Endpoint count unchanged.

**Remediation round (this revision)**: `Grants/{id}/Changes` documented as paged with its wrapper and ordering; table membership declared server-authoritative with boundary-triggered refetch (Assumption 8); device `deviceType` is `Pc` and `osVersion` is included; Start by another admin on an InProgress grant is `Grant.AlreadyStarted` with `value.holder`; `Grant.StaleVersion` reachability documented honestly; Basics validates only changed fields (nested request, flat response, codes valid per `Lookups`); Location carries the real Egypt bounding box (lon 24.6..37.0, lat 21.9..31.8, inclusive) plus the server-only border polygon; `Device.NotFound` mapped to `Grant.TargetNotFound`; the 403 permission-denial body is told apart from the `Grant.NotHolder` Result body. Endpoint count unchanged at 17.

Removed endpoints: Restaurant Images add (old #10) and delete (old #11); delivery zone add (old #17), edit (old #18), delete (old #19).

Added endpoint: `PUT .../Restaurant/OrderingSettings` (split out of Basics).

Renumbered: Settings #12 to #11, Branch Info #13 to #12, WorkingHours #14 to #13, Location #15 to #14, Delivery #16 to #15, Device Name #20 to #16, Device Deactivate #21 to #17; Logo #9 to #10. Total 21 to 17.

Reshaped: envelope is the real `Result<T>` (with `hasValidationErrors`); 409 is a Result body, no ProblemDetails; 413, 415, 422 dropped; permission is `PlatformAdministration`; Idempotency-Key removed everywhere; Start/TakeOver/Complete take `version` (TakeOver also `expectedHolderId`), new `Grant.StaleVersion`; paging shape `{items, pageNumber, pageSize, totalCount}` for All and Changes; exact per-field date formats and string enums; Basics (call-center number, cuisine and price range as codes, six social links, no dine-in/accepting/scheduled flags, business type read-only); ordering settings (offersDelivery, offersPickup, paymentTiming, payFirstHoldMinutes, confirmMenuOnly); Logo (jpg/jpeg/png only, 400 errors, no CDN URL); Settings (currency list, enableTax, enableOnlinePayment, enableCashOnDelivery, restaurantUnderConstruction; tax rate fixed 14, no taxIncluded); Branch Info (four flags added; city/governorate/country read-only for the portal); WorkingHours (7 day-code rows with `is24Hours`, replace-all); Location (addresses re-sent, inside Egypt); Delivery (non-nullable amount and distance, metres); Device (appType/deviceType shape, rename-only command, deactivate side effects); Changes area/subArea lists trimmed (no `DeliveryZone`, `Images`; adds `OrderingSettings`); notifications (three categories with hex colours and priorities, `superadmin:` target, `api/` prefix, ar/en pairs, Cairo offsets).

Removed fields and codes: `limit` / limits object, `maxImages`, `maxDeliveryZonesPerBranch`, `Grant.PlanLimitExceeded`, `Idempotency.KeyReused`, `Validation.*`, `Auth.*`, `Server.Error`, `taxIncluded`, `taxRatePercent` as an input, `dineInEnabled`, `isAcceptingOrders`, `allowScheduledOrders`, `preparationTimeMinutes`, WhatsApp/Website links, `Grant.DomainReadOnly` (now `Grant.ReadOnlyField`), numeric day ids.
