# Sort on `GET SuperAdmin/Restaurants/List` (ACCEPTED by backend, additive)

**Status**: ACCEPTED by the backend as an ADDITIVE change to Endpoint 5 (decision 2026-12-02; proposed 2026-11-30). It is not part of the original Draft v2 dashboards contract and has no endpoint number of its own. The portal ships the UI and the mock against it; the HTTP service sends the two query parameters only when the user clicks a sortable header.

**Parent contract**: [../superadmin-dashboards-api.md](../superadmin-dashboards-api.md), Endpoint 5. **Feature**: [../../spec.md](../../spec.md) FR-036.

## Why

Page 4 is now one table (logo, name, plan, active status, branch count). Super admins want to sort by name, by branch count and by active status.

## Proposal (additive)

Two optional query parameters on `Restaurants/List`:

| Part            | Type        | Rule                                                                                                                               |
| --------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| query `sortBy`  | string enum | Optional: `name`, `branchCount`, `isActive`. Omitted: default order. Any other value (including `plan`, `isPaid`) is 400 `sortBy`. |
| query `sortDir` | string enum | Optional, `asc` (default) or `desc`. Only meaningful with `sortBy`. Other value: 400 `sortDir`.                                    |

Rules:

- The **default order stays name, then id** (as today). With `sortBy`, ties are broken by name, then id (both ascending), so paging is deterministic.
- `name` uses the same Arabic-normalised comparison as the default order; `isActive` sorts `false` before `true` ascending; `branchCount` is the number of branches.
- Paging, `q` and the response shape are unchanged; `totalCount` is unaffected by the sort.
- **Not sortable on purpose**: `plan` and `isPaid`. The plan comes from Kill Bill for the visible page only, so sorting one page by it (or sorting the whole set by a value the server does not hold) would mislead. The portal shows no sort control on the plan column.

## Feasibility note for the backend

`Restaurants/List` is part of the new `SuperAdmin` controller, so adding `sortBy` / `sortDir` here is feasible without changing existing behaviour. The old restaurant endpoints ignore sort and are not touched. `name`, `isActive` and the branch count are columns or a count over data the list query already reads.

## Portal behaviour

- Clicking a sortable header (name, active status, branches) sorts ascending; clicking the same header again flips to descending; the page returns to 1. `aria-sort` reflects the state.
- No sort params are sent until the user clicks (the default order applies).
- The backend accepted the parameters, so the three header buttons, `sortBy`/`sortDir` in `RestaurantsQuery`, the HTTP service and the mock stay as built.

## Mock obligations

`RestaurantsMockService.getList` implements the rules above, answers 400 for an unknown `sortBy` or `sortDir`, and keeps name then id as the tie-break.
