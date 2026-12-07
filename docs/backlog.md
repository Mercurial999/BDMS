# BDMS Backlog

This is a flexible list of proposed work, technical follow-ups, and unresolved business decisions. It is not a phase plan or mandatory sequence. Priorities may change whenever business needs change.

## Current technical follow-ups

| Priority | Item | Reason / acceptance direction |
|---|---|---|
| High — verification follow-up | Backend API authentication and authorization | Integrated into `main` through PR #3 (squash merge `e2264b5`, 2026-11-21). Route-level authentication and least-privilege authorization cover Customers, Orders, Deliveries, Sales, Reports, and Dashboard. Representative 401/403/200 runtime checks and a backend build passed before merge. Remaining work: add automated authorization tests and perform broader endpoint-level regression. Do not rely on frontend route guards. |
| High | Remove or constrain direct inventory quantity updates | Ensure ordinary stock changes cannot bypass the Stock Movement ledger. Define a safe adjustment/count workflow and preserve atomic balance-to-ledger updates. |
| High | Enforce whole-number stock quantities | Align Inventory and Stock Movement API validation and database constraints with the confirmed whole-number business rule; inspect existing data and migration impact first. |
| High | Clarify ADJUSTMENT semantics | The reviewed implementation sets an absolute counted balance, not a delta. Confirm the intended user input and audit behavior before changing the API contract. |
| High | Suppliers frontend | Supplier backend API, Prisma model/migrations, permission-protected routes, and focused automated tests were integrated into `main` through PR #6 (merge commit `ae57c47`, 2026-12-05). Build list/edit forms, status filtering, activate/deactivate actions, navigation, loading/error states, and permission-aware controls against the integrated API. |
| Medium — coverage follow-up | Supplier automated tests | Focused service and route tests are integrated into `main` through PR #6 (11 service tests and 7 route tests). The post-merge full backend suite passed with 31 tests across 3 files, including 13 authentication/authorization middleware tests. Extend coverage for detail/update endpoints, additional validation and authorization cases, and database integration/concurrency. |
| Medium — verification follow-up | Supplier name uniqueness | Integrated into `main` through PR #6. A PostgreSQL unique expression index on `LOWER(name)` enforces case-insensitive uniqueness after a duplicate-data preflight; Prisma `P2002` conflicts during create/update map to HTTP 409. Two service tests cover those conflict paths. The migration was applied to the confirmed Docker `bdms_db` database and the index was verified in PostgreSQL. The expression index is custom SQL because Prisma 7.9 does not represent it in the Prisma schema. Further database concurrency testing remains a follow-up. |
| High | Orders frontend workflow | Decide whether staff need a dedicated Orders page; if yes, connect it to the existing Orders API without duplicating delivery logic. |
| High | Inventory/ledger reconciliation | Confirm every stock-changing path updates inventory and movement history consistently and atomically. |
| High | Core workflow regression | Test order → delivery → stock deduction → sales/reporting, including insufficient stock and repeated completion. |
| Medium | Database quantity constraints | Evaluate enforcing whole-number inventory/movement quantities at the database layer; review existing data and migrations first. |
| Medium | Operational safety | Verify migration status and backup/restore against a separate test database. |

## Candidate business features

| Feature | Direction | Decisions to confirm |
|---|---|---|
| Suppliers master data — backend | Implemented and integrated into `main` through PR #6 (`ae57c47`, 2026-12-05) | Includes the Supplier model/migrations, permission-protected API, and service/route tests. User-reported verification before merge: 31 automated tests passed, TypeScript build and Prisma schema validation passed, the case-insensitive uniqueness migration/index was applied and verified on Docker `bdms_db`, and manual API checks confirmed representative 401/403/200 behavior. After merge, the 31-test suite, TypeScript build, and Prisma schema validation passed again on local `main`. Supplier frontend and purchase receiving remain separate. |
| Purchase Receiving / Stock-In | Planned | Supplier requirement, source reference, partial receiving, unit cost, posting/cancellation rules, and exactly-once behavior. This is separate from supplier master data. |
| Stock Adjustments | Needs improvement | Counted balance vs. delta, reasons, permissions, negative-stock policy, and audit requirements. |
| Customer Returns | Planned | Return eligibility, item condition/disposition, restocking rules, and sales-report treatment. |
| Delivery Receipt printing | Planned / decision needed | Paper size/layout, numbering, required fields, copies, and historical reprint behavior. |
| Audit Logs | Planned | Critical events, actor/action details, access restrictions, and retention. |
| Reports and dashboard improvements | As needs arise | Source-of-truth definitions, date filters, reconciliation, and role-based access. |

## Longer-term ideas — not commitments

- Customer ordering portal or customer accounts.
- Delivery staff mobile workflow or tracking.
- Multiple warehouses or branches.
- Accounting integrations and regulatory reports based on requirements confirmed with the business/accountant.
- Advanced purchasing, demand forecasting, or automated reorder suggestions.

Do not implement these ideas without a demonstrated business need and confirmed scope.

## Backlog maintenance

When work is approved, create a focused feature task/branch, update `feature-status.md`, and record implementation and verification in `development-log.md`. Move or remove backlog entries when priorities change. Avoid copying the same task into multiple trackers.
