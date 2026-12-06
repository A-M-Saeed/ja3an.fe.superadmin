# Proposed API: Users split (restaurant owners and platform staff)

**Status: PROPOSED - backend decisions applied (backend wins).** These endpoints are numbered #37, #38 and #39 in [../ENDPOINTS.md](../ENDPOINTS.md) and are outside the 30 original endpoints of the contract (`superadmin-dashboards-api.md`, `superadmin-grants-api.md`). The portal builds a typed interface, an HTTP service, a mock and an `InjectionToken` for each (`pages/users/user-accounts-*`), so the UI works against the mock until the backend decides.

## What the portal does

- `/users` ("Restaurant owners"): the existing dashboard (figures, sign-ups chart, paid/free card) plus a table of restaurant owners only. The owner's name links to `/users/owners/:ownerId`.
- `/users/owners/:ownerId`: all his info (name, email, roles, the list of restaurants he owns with plan paid/free, sign-up date, active/blocked), the paged staff working under him, and Reset password.
- `/platform-staff` ("Platform staff"): SystemOwner, SystemAdmin and SystemSupport users with name, email, role, active/blocked and sign-up date. Per row: change role. No Reset password on this page: the backend refuses it for platform users for now (see #38).
- Not built: add user, block / unblock. No phone or other personal contact data anywhere (FR-040). Customers are never listed.

## Conventions (unchanged from the main contract)

- Base URL `environment.APIUrl + 'SuperAdmin/Users/...'`, camelCase JSON, enums as strings.
- Every response body, success and failure, is the real `Result<T>`. Failures put the code in `error.code` (NOT ProblemDetails).
- The real base permission is **`PlatformAdministration`** (held by SystemOwner, SystemAdmin and SystemSupport). `AccessSuperAdminPortal` does not exist on the backend and must not be used.
- 401 has an empty body; 403 for a missing permission is `{ error, permission, message, timestamp }` (not a `Result`), as in the main contract.

## Additive change to existing endpoint 13: `GET api/SuperAdmin/Users/Search`

Existing endpoint 13 (the official contract, `superadmin-dashboards-api.md`, endpoint 13) also carries these backend decisions:

| Parameter  | Type | Meaning                                                                                                    |
| ---------- | ---- | ---------------------------------------------------------------------------------------------------------- |
| `ownerId`  | guid | Only the staff working under this owner's restaurants (combine with `userType=RestaurantStaff`).           |
| `userType` | enum | Already in the contract: `RestaurantOwner` (owners table), `RestaurantStaff`, `PlatformUser` (staff page). |
| `pageSize` | int  | 1..50 (any other value is 400 `SuperAdmin.Paging.Invalid`); `pageNumber < 1` is the same error.            |

Rows: `restaurantCount` (int) is ALWAYS returned for owner rows (1 when the owner owns one restaurant) and is absent for non-owner rows; `restaurantId` and the restaurant names describe the first restaurant.

Order: fixed, sign-up date descending, nulls last, then `id`. There is **no** `sortBy` / `sortDir` on `Users/Search` (not built; sort exists only on `Restaurants/List`, where the backend accepted it as additive, see [restaurants-list-sort.md](restaurants-list-sort.md)).

Errors: malformed `ownerId` is 400 `SuperAdmin.Validation.Failed` (field `ownerId`); an `ownerId` that is not an owner is 404 `SuperAdmin.Users.NotFound`.

## #37 `GET api/SuperAdmin/Users/Owners/{id}`

Details of one restaurant owner.

- **Permission**: `PlatformAdministration`.
- **200** `Result<OwnerDetails>`:

```json
{
  "id": "guid",
  "name": "string | null",
  "email": "string | null",
  "roles": ["RestaurantOwner"],
  "restaurants": [
    {
      "id": "guid",
      "nameAr": "string | null",
      "nameEn": "string | null",
      "isActive": true,
      "isPaid": true
    }
  ],
  "signUpDate": "2026-03-04T10:00:00+02:00",
  "isBlocked": false
}
```

`restaurants` lists every restaurant the owner owns (an owner can own several). `isPaid` is the plan of that restaurant (paid or free). No phone or other contact data.

| Status | Code                           | When                                                            |
| ------ | ------------------------------ | --------------------------------------------------------------- |
| 400    | `SuperAdmin.Validation.Failed` | `id` is not a guid (the contract; the mock answers 400 too)     |
| 401    | (empty)                        | No or expired token                                             |
| 403    | (permission body)              | Token without `PlatformAdministration`                          |
| 404    | `SuperAdmin.Users.NotFound`    | No owner with this id (staff and platform users are not owners) |

## #38 `POST api/SuperAdmin/Users/{id}/ResetPassword`

Sends the user an email with a password reset link (not a temporary password). The action is audited (who, whom, when).

- **Body**: none (`{}`).
- **200** `Result<null>`.
- **Permission**: `ManagePlatformUsers` AND this role matrix (enforced server side; the portal only hides the button). Nobody resets himself:

| Actor         | RestaurantOwner | RestaurantStaff | PlatformUser                      |
| ------------- | --------------- | --------------- | --------------------------------- |
| SystemOwner   | yes             | yes             | **refused for now** (every actor) |
| SystemAdmin   | yes             | yes             | **refused for now** (every actor) |
| SystemSupport | yes             | yes             | **refused for now** (every actor) |

**PlatformUser targets are refused for every actor for now (backend decision, 2026-12-02):** the backend answers 403 `SuperAdmin.Users.ResetNotAllowed` (Result body) until the Keycloak realm for platform users is confirmed (open item 1). The reason is the unknown realm, not a role rule; the own-account check (409) still comes first. The target must be a `RestaurantOwner` or `RestaurantStaff`; any other user type (for example a customer) is refused. The portal shows the button per row on the owner details page (staff table) only (never on the signed-in user's own row), and does NOT show it on the platform staff page (rule in `core/auth/user-admin-rules.ts`, `canResetPassword`: platform target is always false). Blocked or inactive staff may still be reset.

| Status | Code                                             | When                                                                                                                                                 |
| ------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 403    | (permission body)                                | Token without `ManagePlatformUsers`                                                                                                                  |
| 404    | `SuperAdmin.Users.NotFound`                      | Unknown user id                                                                                                                                      |
| 409    | `SuperAdmin.Users.CannotResetOwnPassword`        | The target is the signed-in user, for every target type (checked BEFORE the matrix, so a platform user resetting himself gets this 409, not the 403) |
| 403    | `SuperAdmin.Users.ResetNotAllowed` (Result body) | The target is a platform user (refused for now), or not an owner or staff member                                                                     |

**Fixed check order (backend):** permission (403 with the permission body), unknown id (404), own account (409 `SuperAdmin.Users.CannotResetOwnPassword`, for every caller and target type), matrix (403 `SuperAdmin.Users.ResetNotAllowed`; a platform target or any other forbidden target). The matrix refusal is a **Result body** (`error.code`), different from the permission-denial 403 body `{ error, permission, message, timestamp }`; the portal tells them apart by the body.

## #39 `PUT api/SuperAdmin/Users/{id}/PlatformRole`

Changes the role of a platform user.

- **Body**: `{ "role": "SystemOwner" | "SystemAdmin" | "SystemSupport" }`.
- **200** `Result<null>`. Own account with ANY role (including the one he already has) is 409 `CannotChangeOwnRole` (or `LastSystemOwner` for a sole SystemOwner demoting himself, see the check order below); there is no no-op 200.
- **Permission**: a NEW narrow permission, proposed name **`ManagePlatformUsers`**, kept separate from `PlatformAdministration` so it can be narrowed later. BACKEND DECISION (for now): it is held by ALL THREE roles (SystemOwner, SystemAdmin, SystemSupport); **product confirms or narrows this before production** (the portal follows the session permission, so a narrowing needs no UI change). In the portal the grant lives in one constant, `MANAGE_PLATFORM_USERS_ROLES` in `core/auth/user-admin-rules.ts`.
- **SECURITY NOTE**: with all three roles holding it, a SystemSupport user can promote another account to SystemOwner. The own-account guard (`CannotChangeOwnRole`) and the last-owner guard (`LastSystemOwner`) remain. Product confirms this, or narrows the permission, before production.
- **Server side (backend decision):** the backend enforces the same permission AND the same guards (own role, last SystemOwner, role in the three, reset matrix) because the UI only hides buttons; the error codes are unchanged.
- The portal shows the role select only to a user whose session carries `ManagePlatformUsers` (one helper: `core/auth/user-admin-permissions.ts`).

| Status | Code                                                   | When                                                                    |
| ------ | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| 403    | (permission body, `permission: "ManagePlatformUsers"`) | Token without `ManagePlatformUsers`                                     |
| 404    | `SuperAdmin.Users.NotFound`                            | Unknown id                                                              |
| 400    | `SuperAdmin.Users.NotPlatformUser` (NEW code)          | The target exists but has no platform role                              |
| 400    | `SuperAdmin.Users.InvalidRole` (field `role`)          | `role` is not one of the three platform roles                           |
| 409    | `SuperAdmin.Users.LastSystemOwner`                     | The change would leave the platform without any SystemOwner (only then) |
| 409    | `SuperAdmin.Users.CannotChangeOwnRole`                 | The target is the signed-in user, whatever the role sent                |

Check order (backend decision #39; the mock and the portal assume it): permission, existence (404 `NotFound`), platform target (400 `NotPlatformUser`), role validity (400 `InvalidRole`), last SystemOwner (409), own account (409 `CannotChangeOwnRole`). **Sole SystemOwner changing his own role (backend decision, 2026-12-02):** `LastSystemOwner` fires only when the change would leave no SystemOwner, and it comes before the own-account check. So a sole SystemOwner who sends a LOWER role (SystemAdmin or SystemSupport) for himself gets 409 `LastSystemOwner`, while a sole SystemOwner who sends the SAME role (`SystemOwner`) would demote nobody and gets 409 `CannotChangeOwnRole`. Once there are two owners, targeting himself gives `CannotChangeOwnRole` for any role, the same one included. In short: an own-account change that does not demote the last owner is `CannotChangeOwnRole`.

## Open items for the backend team

0. **Reset endpoint and realm per target type (ResetPassword #38).** The restaurant side already has `users/{id}/reset-password` (guarded by `PermissionEditEmployee`, restaurant employees only). Decide whether staff resets from the portal reuse that endpoint or go through this platform endpoint (the portal assumes the platform endpoint, with `ManagePlatformUsers` plus the matrix above). The Keycloak realm also differs per target type: restaurant owner uses the main realm; restaurant staff uses the realm stored on the user (`user.RealmName`); platform user realm is unknown (see item 1).

1. **Keycloak realm of a platform user (UNCONFIRMED; reset refused meanwhile).** The backend refuses ResetPassword for PlatformUser targets for now (403 `SuperAdmin.Users.ResetNotAllowed`, Result body) until the Keycloak realm for platform users is confirmed; the portal hides the button for them. Owner and staff targets work. Once the realm is confirmed the backend lifts the refusal and the portal re-enables the button in `canResetPassword` (`core/auth/user-admin-rules.ts`). Original note: The realm a platform user lives in is unknown to the backend today, so it cannot yet send a reset link for a SystemOwner, SystemAdmin or SystemSupport. Restaurant owners can be reset in their restaurant realm.
2. **Audit visibility (confirmed: not viewable).** Platform users cannot view audit records, so the portal shows no audit entries for resets or role changes. Original note: Resets and role changes must be audited, but the audit log of platform users is not currently viewable by platform users. Decide who may read it.
3. **Owner with several restaurants.** `GET Owners/{id}` returns a `restaurants[]` list and Search returns `restaurantCount`. **Answered:** an owner of several restaurants counts ONCE in `PlanSummary`, as PAID if ANY of their restaurants is paid, and `Summary.restaurantOwners` counts people once.
4. **`ManagePlatformUsers`** permission: create it, grant it to all three platform roles for now (backend decision; product confirms or narrows before production, see the SECURITY NOTE in section 3), and decide how it appears in the login `permissions` list.
5. **Endpoint 13** (`Users/Search`) is built with the `ownerId` filter, `restaurantCount` (always on owner rows), `pageSize` 1..50 and no sort parameters.
6. **Answered:** an owner can own several restaurants (`Owners/{id}.restaurants` stays a list; `Users/Summary.restaurantOwners` counts people once).

## Mock behaviour (for demos)

The mock admin switch in the header can act as Admin One (SystemOwner), Admin Two (SystemAdmin) or Admin Three (SystemSupport); all three hold `ManagePlatformUsers` for now, so every rule above can be shown. The seed has exactly one SystemOwner (Admin One), the three admins appear in the platform staff list, every owner has at least three staff, and one owner owns two restaurants. A role change rewrites the in-memory seed only (a reload resets it); the signed-in admin's own role and permissions always come from the mock account table.
