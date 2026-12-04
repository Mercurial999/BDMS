# BDMS Feature Status

**Repository:** `Mercurial999/BDMS`
**Main source baseline:** `main` at commit `2e7b0b5`
**Feature under review:** `feature/suppliers-integration`
**Status updated:** 2026-12-04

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
| Suppliers | Implemented on feature branch; not in main | `feature/suppliers-integration` contains the Supplier Prisma model/migration, permission-protected CRUD/status API, and automated service/route tests. On this branch, `npm test` passed: 29 tests across 3 files; `npm run build` passed. Earlier local checks confirmed the migration and table in `bdms_db`; manual API checks confirmed representative 401, 403, and 200 responses. This is branch-specific evidence, not a claim that Suppliers are already on `main`. Review and merge through a focused PR, then verify the merged baseline. |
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
- `npm test`: 3 test files passed, 29 tests passed (9 Supplier service, 7 Supplier route, and 13 existing authentication/authorization middleware tests).
- `npm run build`: TypeScript build passed.
- Earlier local database checks confirmed the Supplier migration was applied to `bdms_db`, migration status was up to date, and `public.suppliers` existed.
- Manual API checks confirmed unauthenticated access returns 401, an authenticated non-Administrator account without `suppliers.read` returns 403, and an Administrator request returns 200.
- Local Git status was clean and `git diff --check origin/main...HEAD` reported no whitespace errors. The branch comparison is intentionally kept out of this status narrative because commit counts change as work is added.

These results are limited to the tested branch and scenarios. They do not establish exhaustive CRUD, all-role authorization, database-concurrency, or end-to-end coverage. **The feature is not available on `main` until its focused pull request is reviewed and merged.** Supplier frontend integration and purchase receiving/stock posting remain separate work.

The service performs a case-insensitive duplicate-name pre-check, but the database unique index is case-sensitive. Concurrent differently-cased inserts can still race and may surface as an unhandled database uniqueness error; resolve this as a separate schema/error-handling decision, not as an assumed fix in this branch. See the [development log](development-log.md).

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

The main source baseline for this snapshot is `main` commit `2e7b0b5` (2026-11-27). Supplier implementation and verification findings are specific to `feature/suppliers-integration`, not the main baseline. The 29-test run, TypeScript build, and local Git checks were reported by the user during this feature review; exhaustive endpoint/security coverage and full end-to-end regression were not performed. This documentation update does not claim any additional local execution.

For each future status change, record what changed, the exact branch/commit, workflow and scenarios tested, commands and outcomes, what remains untested, and the related pull request. Do not mark a feature verified solely because it compiles.
