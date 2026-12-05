# BDMS Feature Status

**Repository:** `Mercurial999/BDMS`
**Main source baseline:** `main` at commit `2e7b0b5`
**Feature under review:** `feature/suppliers-integration`
**Status updated:** 2026-12-05

> This is an evidence-based review snapshot. Main-baseline status remains distinct from unmerged feature-branch work. Supplier findings below describe the reviewed feature branch only; they do not mean the feature is already available on `main`. Verification statements distinguish source inspection, manual checks, builds, automated tests, and end-to-end testing.

## Official development status

BDMS uses ongoing feature-based development. Work is selected by business priority, defects, feature gaps, operational risk, and verification needs. Historical phase plans are archived and are not active instructions.

## Status definitions

- **Working — needs ongoing verification:** implementation is present and the described checks have passed, but complete release testing is not implied.
- **In progress:** active implementation or integration work is underway.
- **Needs improvement:** the feature exists but has known gaps or planned refinements.
- **Needs verification:** implementation or historical evidence exists, but current behavior has not been freshly verified.
- **Not in main baseline:** implementation may exist on a separate branch but is not part of the reviewed main commit; review and integrate it before describing it as available on main.
- **Planned:** not yet implemented or not yet started.
- **Blocked / decision needed:** work depends on a business or technical decision.

## Feature overview

| Feature / area | Current status | Evidence and next action |
|---|---|---|
| Authentication | Needs verification | Login/JWT and active-account checks exist. PR #3 integrated route-level `authenticate` and least-privilege `authorize` middleware across Customers, Orders, Deliveries, Sales, Reports, and Dashboard. PR #5 added 13 automated authentication/authorization middleware tests. Representative 401/403/200 checks passed before merge; exhaustive endpoint-level authorization coverage and broader regression remain. |
| Users / Roles / Permissions | Needs verification | Backend and frontend modules exist. Route-level permission checks are integrated for the six business route groups. Verify the one-Admin/staff rules and add automated, endpoint-by-endpoint permission coverage. |
| Products | Working — needs ongoing verification | Product UI and backend feature exist. Preserve separation between product details and stock quantity. |
| Inventory | Needs improvement | `PUT /api/inventory/:id` can change quantity without a matching movement. Inventory and movement quantities use Decimal columns and the reviewed Zod schemas accept fractional values. |
| Stock Movements | Needs improvement | Movement creation updates balance and ledger transactionally, but fractional quantities pass validation and `ADJUSTMENT` sets an absolute balance rather than applying a delta. |
| Customers | Needs verification | Customer UI/API exist and the route group is protected by backend authentication and `customers.*` permission checks. Representative access checks passed before merge; broader CRUD regression and automated endpoint-level authorization coverage remain. |
| Orders | Needs improvement | Backend Orders API exists and its route group is protected by backend authentication and `orders.*` permission checks. No Orders frontend page/route was found in the reviewed frontend route tree; endpoint-level authorization tests remain. |
| Deliveries | Needs improvement | UI/API and transactional completion logic exist; the route group is protected by backend authentication and `deliveries.*` permission checks. Re-test insufficient stock, duplicate completion, rollback, and endpoint-level authorization. |
| Sales | Needs verification | Sales are derived from completed deliveries and the route group is protected by backend authentication and `sales.read`. Reconcile totals against delivery records and add endpoint-level authorization tests. |
| Dashboard | Needs verification | The Dashboard route group is protected by backend authentication and `dashboard.read`. Representative Administrator access returned 200 before merge; reconcile metrics and test loading, empty, error, and unauthorized states. |
| Reports | Needs verification | The Reports route group is protected by backend authentication and `reports.read`. Reconcile outputs against source records, verify filters/exports, and add endpoint-level authorization tests. |
| Suppliers | Implemented on feature branch; not in main | `feature/suppliers-integration` contains the Supplier Prisma model/migrations, permission-protected CRUD/status API, and automated service/route tests. A follow-up adds a PostgreSQL unique expression index on `LOWER(name)` and maps Prisma `P2002` conflicts to HTTP 409 for create/update. The updated suite has 31 passing tests, the TypeScript build and Prisma schema validation passed, and the expression-index migration was applied to the confirmed Docker `bdms_db` database and verified in PostgreSQL. The custom expression index is SQL-managed because Prisma 7.9 does not model expression indexes in the schema. This is branch-specific work, not available on `main`. |
| Purchase Receiving / Stock-In | Planned | Define supplier/reference/cost requirements and safe exactly-once stock posting before implementation. Supplier master data does not implement receiving or inventory posting. |
| Customer Returns | Planned | Define return eligibility, item disposition, inventory effects, and sales reporting. |
| Delivery Receipt printing | Planned / decision needed | Previously deferred. Confirm layout, numbering, required fields, and reprint behavior with the business. |
| Audit Logs | Planned | Define critical events, actor data, access, retention, and safe metadata. |
| Inventory reconciliation / controls | Needs improvement | Confirm every physical stock change has a matching movement and documented reason. |

## Backend route security integrated into main

PR #3, **Secure backend business routes with permission-based authorization**, was squash-merged into `main` on 2026-11-21. The merge commit is `e2264b54c435c7a43d9dc83f693293e913d151ba`.

- Applied `authenticate` and least-privilege `authorize` middleware to every route in the Customers, Orders, Deliveries, Sales, Reports, and Dashboard route groups.
- Added the missing `orders.read/create/update/delete` and `dashboard.read` permission seed entries. The existing idempotent seed process assigns seeded permissions to Administrator; the seed completed successfully against the development database before merge.
- Backend `npm run build` passed before merge. The Docker backend image was rebuilt and the container restarted.
- Representative runtime checks before merge: unauthenticated GET requests returned 401 for all six route groups; Warehouse Staff requests returned 403 for all six groups; Administrator requests returned 200 for Dashboard and Customers.
- These are representative route-group checks, not a claim that every individual endpoint was manually exercised. PR #5 subsequently added 13 automated authentication/authorization middleware tests. Those tests cover middleware behavior; they do not provide exhaustive endpoint-by-endpoint permission coverage or a full end-to-end regression run.

Remaining work: expand endpoint-level authorization coverage and perform broader endpoint-level and end-to-end regression against the merged `main` baseline.

## Supplier feature branch review (not yet in main)

The `feature/suppliers-integration` branch adds the Supplier Prisma model/migration, validation, repository/service/controller layers, permission-protected CRUD/status routes, and automated service/route tests.

**Verification reported for this branch:**
- `npm test`: 3 test files passed, 31 tests passed (11 Supplier service, 7 Supplier route, and 13 authentication/authorization middleware tests).
- `npm run build`: TypeScript build passed.
- The Supplier migrations are applied to the Docker `bdms_db` database. The case-insensitive uniqueness migration is recorded as successful, and PostgreSQL confirms the `suppliers_name_lower_key` unique expression index on `LOWER(name)`. A pre-migration duplicate check returned no case-insensitive duplicates.
- Manual API checks against the rebuilt backend confirmed unauthenticated access returns 401 and an Administrator login followed by `GET /api/suppliers` returns 200. A separate authenticated account without `suppliers.read` returned 403.
- The backend Docker image was rebuilt and the backend container restarted without restarting the database or frontend. Container logs reported `Server running on port 5000`.

These results are limited to the tested branch and scenarios. They do not establish exhaustive CRUD, all-role authorization, database-concurrency, or end-to-end coverage. **The feature is not available on `main` until its focused pull request is reviewed and merged.** Supplier frontend integration and purchase receiving/stock posting remain separate work.

The service retains its case-insensitive pre-check for friendly sequential validation. A new migration adds a PostgreSQL unique expression index on `LOWER(name)` to enforce the rule under concurrent writes, after a preflight that aborts and lists supplier IDs if case-insensitive duplicates already exist. Supplier create/update translate Prisma `P2002` conflicts to HTTP 409. The PostgreSQL unique expression index on `LOWER(name)` is now applied to the confirmed Docker `bdms_db` database and verified in `pg_indexes`; its migration preflight found no existing case-insensitive duplicates. The SQL-managed expression index is not represented in Prisma 7.9's schema model. See the [development log](development-log.md).

## Current main-baseline findings

- The Customer, Orders, Deliveries, Sales, Reports, and Dashboard route groups now apply backend `authenticate` and least-privilege `authorize` middleware. PR #5 added 13 automated authentication/authorization middleware tests; exhaustive endpoint-level permission coverage and broader end-to-end regression remain outstanding. Frontend route guards alone do not secure API endpoints.
- The Orders backend exists, but no Orders frontend page/route was found in the reviewed frontend route tree.
- `PUT /api/inventory/:id` can change an inventory quantity without creating a corresponding Stock Movement.
- Inventory and Stock Movement quantities are Decimal in Prisma, and the reviewed Zod schemas do not enforce integers.
- The Stock Movement `ADJUSTMENT` implementation treats the submitted quantity as the replacement balance, not a signed delta.
- Delivery completion deducts stock, creates `OUT / SALE` movements, and updates Delivery/Order status in one transaction. Failure, retry, and concurrency behavior still need regression testing.
- The Delivery UI currently supports one product line when creating a delivery, although the backend supports multiple delivery items.

## Follow-up work

The detailed, prioritized list of technical follow-ups and candidate features is maintained in [the backlog](backlog.md). Keep this status document focused on the current implementation and verification state; do not duplicate the backlog here.

## Scope and verification record

The main source baseline for this snapshot is `main` commit `2e7b0b5` (2026-11-27). Supplier implementation and verification findings are specific to `feature/suppliers-integration`, not the main baseline. The user reported the updated 31-test suite, TypeScript build, and Prisma schema validation passing on the feature branch. The case-insensitive uniqueness migration was applied to the confirmed Docker `bdms_db` database and the resulting PostgreSQL index was verified. The backend image was rebuilt and the container restarted; unauthenticated and Administrator API smoke checks returned 401 and 200 respectively, while a separate account without `suppliers.read` returned 403. A runtime race/concurrent-write test, exhaustive CRUD/authorization coverage, and full end-to-end regression were not performed. Exhaustive endpoint/security coverage and full end-to-end regression were not performed.

For each future status change, record what changed, the exact branch/commit, workflow and scenarios tested, commands and outcomes, what remains untested, and the related pull request. Do not mark a feature verified solely because it compiles.
