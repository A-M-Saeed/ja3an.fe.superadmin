# Proposed API: Users split (restaurant owners and platform staff)

**Status: PROPOSED - needs backend team decision.** These endpoints are outside the 30 of the contract (`superadmin-dashboards-api.md`, `superadmin-grants-api.md`). The portal builds a typed interface, an HTTP service, a mock and an `InjectionToken` for each (`pages/users/user-accounts-*`), so the UI works against the mock until the backend decides.

## What the portal does

- `/users` ("Restaurant owners"): the existing dashboard (figures, sign-ups chart, paid/free card) plus a table of restaurant owners only. The owner's name links to `/users/owners/:ownerId`.
- `/users/owners/:ownerId`: all his info (name, email, roles, the list of restaurants he owns with plan paid/free, sign-up date, active/blocked), the paged staff working under him, and Reset password.
- `/platform-staff` ("Platform staff"): SystemOwner, SystemAdmin and SystemSupport users with name, email, role, active/blocked and sign-up date. Per row: change role and Reset password.
- Not built: add user, block / unblock. No phone or other personal contact data anywhere (FR-040). Customers are never listed.

## Conventions (unchanged from the main contract)

- Base URL `environment.APIUrl + 'SuperAdmin/Users/...'`, camelCase JSON, enums as strings.
- Every response body, success and failure, is the real `Result<T>`. Failures put the code in `error.code` (NOT ProblemDetails).
- The real base permission is **`PlatformAdministration`** (held by SystemOwner, SystemAdmin and SystemSupport). `AccessSuperAdminPortal` does not exist on the backend and must not be used.
- 401 has an empty body; 403 for a missing permission is `{ error, permission, message, timestamp }` (not a `Result`), as in the main contract.

## Additive change to existing endpoint 13: `GET api/SuperAdmin/Users/Search`

Existing endpoint 13 does not exist in the backend yet. When it is built, it must also support:

| Parameter  | Type | Meaning                                                                                                    |
| ---------- | ---- | ---------------------------------------------------------------------------------------------------------- |
| `ownerId`  | guid | Only the staff working under this owner's restaurants (combine with `userType=RestaurantStaff`).           |
| `userType` | enum | Already in the contract: `RestaurantOwner` (owners table), `RestaurantStaff`, `PlatformUser` (staff page). |

Rows: `restaurantCount` (int, optional, owners only) is added: how many restaurants the owner owns; `restaurantId` and the restaurant names describe the first one. Absent means 1.

Errors: malformed `ownerId` is 400 `SuperAdmin.Validation.Failed` (field `ownerId`); an `ownerId` that is not an owner is 404 `SuperAdmin.Users.NotFound`.

## 1. `GET api/SuperAdmin/Users/Owners/{id}`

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
| 400    | `SuperAdmin.Validation.Failed` | `id` is not a guid                                              |
| 401    | (empty)                        | No or expired token                                             |
| 403    | (permission body)              | Token without `PlatformAdministration`                          |
| 404    | `SuperAdmin.Users.NotFound`    | No owner with this id (staff and platform users are not owners) |

## 2. `POST api/SuperAdmin/Users/{id}/ResetPassword`

Sends the user an email with a password reset link (not a temporary password). The action is audited (who, whom, when).

- **Body**: none (`{}`).
- **200** `Result<null>`.
- **Permission**: `PlatformAdministration`, plus this role matrix (enforced server side; the portal only hides the button):

| Actor         | RestaurantOwner | RestaurantStaff | PlatformUser | Himself   |
| ------------- | --------------- | --------------- | ------------ | --------- |
| SystemOwner   | yes             | yes             | yes          | forbidden |
| SystemAdmin   | yes             | yes             | yes          | forbidden |
| SystemSupport | yes             | yes             | **never**    | forbidden |

The target must be a `RestaurantOwner`, `RestaurantStaff` or `PlatformUser`; any other user type (for example a customer) is refused. The portal shows the button per row on the owner details page (staff table) and on the platform staff page, only where the matrix allows it, and never on the signed-in user's own row. Blocked or inactive staff may still be reset.

| Status | Code                                             | When                                                                                |
| ------ | ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 403    | `SuperAdmin.Users.ResetNotAllowed` (Result body) | The matrix refuses it, or the target is not an owner, staff member or platform user |
| 404    | `SuperAdmin.Users.NotFound`                      | Unknown user id                                                                     |
| 409    | `SuperAdmin.Users.CannotResetOwnPassword`        | The target is the signed-in user                                                    |

(A token without `PlatformAdministration` still gets the standard 403 permission body.)

## 3. `PUT api/SuperAdmin/Users/{id}/PlatformRole`

Changes the role of a platform user.

- **Body**: `{ "role": "SystemOwner" | "SystemAdmin" | "SystemSupport" }`.
- **200** `Result<null>`. Setting the role the user already has is a no-op 200.
- **Permission**: a NEW narrow permission, proposed name **`ManagePlatformUsers`**, held ONLY by SystemOwner. It must not be guarded by `PlatformAdministration`: all three roles hold that, so SystemSupport could promote himself. The portal shows the role select only to a user whose session carries `ManagePlatformUsers` (one helper: `core/auth/user-admin-permissions.ts`).

| Status | Code                                                   | When                                                        |
| ------ | ------------------------------------------------------ | ----------------------------------------------------------- |
| 400    | `SuperAdmin.Users.InvalidRole` (field `role`)          | `role` is not one of the three platform roles               |
| 403    | (permission body, `permission: "ManagePlatformUsers"`) | Token without `ManagePlatformUsers`                         |
| 404    | `SuperAdmin.Users.NotFound`                            | Unknown id, or the user is not a platform user              |
| 409    | `SuperAdmin.Users.LastSystemOwner`                     | The change would leave the platform without any SystemOwner |
| 409    | `SuperAdmin.Users.CannotChangeOwnRole`                 | The target is the signed-in user                            |

Check order (the mock and the portal assume it): permission, existence, role validity, last SystemOwner, own role. With exactly one SystemOwner, he is told `LastSystemOwner` (the more useful message) even when he targets himself; once there are two owners, targeting himself gives `CannotChangeOwnRole`.

## Open items for the backend team

0. **Reset endpoint and realm per target type (ResetPassword #38).** The restaurant side already has `users/{id}/reset-password` (guarded by `PermissionEditEmployee`, restaurant employees only). Decide whether staff resets from the portal reuse that endpoint or go through this platform endpoint (the portal assumes the platform endpoint, with `PlatformAdministration` plus the matrix above). The Keycloak realm also differs per target type: restaurant owner uses the main realm; restaurant staff uses the realm stored on the user (`user.RealmName`); platform user realm is unknown (see item 1).

1. **Keycloak realm of a platform user.** The realm a platform user lives in is unknown to the backend today, so it cannot yet send a reset link for a SystemOwner, SystemAdmin or SystemSupport. Restaurant owners can be reset in their restaurant realm.
2. **Audit visibility.** Resets and role changes must be audited, but the audit log of platform users is not currently viewable by platform users. Decide who may read it.
3. **Owner with several restaurants.** `GET Owners/{id}` returns a `restaurants[]` list and Search returns `restaurantCount`; confirm the data model really allows one owner on many restaurants, and how plan (paid/free) and `Summary.restaurantOwners` count such an owner (once per person is assumed).
4. **`ManagePlatformUsers`** permission: create it, grant it to SystemOwner only, and decide how it appears in the login `permissions` list.
5. **Endpoint 13** (`Users/Search`) is not built yet: add `ownerId` and `restaurantCount` when it is.

## Mock behaviour (for demos)

The mock admin switch in the header can act as Admin One (SystemOwner, holds `ManagePlatformUsers`), Admin Two (SystemAdmin) or Admin Three (SystemSupport), so every rule above can be shown. The seed has exactly one SystemOwner (Admin One), the three admins appear in the platform staff list, every owner has at least three staff, and one owner owns two restaurants. A role change rewrites the in-memory seed only (a reload resets it); the signed-in admin's own role and permissions always come from the mock account table.
