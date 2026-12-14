# Resource Management and Procurement: Implementation Plan

Spec sections are referenced as §n.

## 1. What the codebase has today

| Spec expects | What exists | Plan |
|---|---|---|
| Employee master | `User` | Reuse. Add optional `designation`. |
| Department and location masters | Free-text `User.department` and `User.location` | Read the distinct values. No duplicate master data. |
| Reporting manager | None | Map department (optionally per location) to a manager in module settings. |
| Roles | `admin`, `operationmanager`, `team`, `humanresource`, `socialmediamanager` | Role enum unchanged. Procurement, Accounts and finance approver are user lists in module settings. |
| Notifications | `Notification` with in-app `link`, socket push | Add type `resource_alert`. De-duplicate with an alert log, as SEO does. |
| Document storage | `config/s3.js`, public URLs | Reuse S3. Serve quotations and invoices through short-lived signed URLs after a permission check. |
| Activity history | No shared service | Append-only history on each request. |
| Operations Command Centre and daily checklist | No module with this name, and no operations checklist | Add an alerts card and a "Resource Requests Review" item to the operations manager home page. |
| Excel export | No library | Add `exceljs` on the backend. |

## 2. Access control

The shared `authorize()` middleware gives admin and operations manager full access to every route. Expenditure approval therefore must not rely on it. The module checks its own capabilities in every controller:

- **Employee:** own requests only.
- **HR and Finance / Accounts departments:** view all requests; no approval right.
- **Department manager:** requests of mapped departments.
- **Operations manager:** sees everything, cannot approve spend unless listed as a finance approver.
- **Procurement:** costing, quotations, orders, delivery, assets.
- **Accounts:** payments and budgets.
- **Finance approver:** approves up to a configured limit. `admin` is the Managing Partner and has no limit.
- **Self-approval:** blocked by default, switchable in settings.

## 3. Data model

- `ResourceRequest`: request fields, three separate statuses (approval, procurement, payment), and append-only approvals, quotations, deliveries, payment instalments and history. Keeping these together makes each transition one atomic write.
- `ResourceVendor`
- `ResourceBudget`: department and location, by period.
- `Asset`: includes allocation and repair history.
- `ResourceSubscription`
- `ResourceSetting`: categories, department managers, capability users, approval limits.

Money is stored as integer paise. Transitions are validated server-side against the current status, so a double click cannot approve or pay twice.

## 4. Fund forecast rules (§11)

One function computes all figures, and every screen uses it.

- A request contributes at exactly one level at a time: estimate, then approved, then confirmed order, then invoice. Each level replaces the one before.
- Committed = unpaid instalments of approved purchases, placed in the month of their expected payment date.
- Likely = costed requests still pending approval.
- Requests without a price or payment date are listed as Uncosted or Unscheduled.
- Rejected, cancelled and asset-reallocated requests contribute nothing.

## 5. Delivery slices

| Slice | Scope | Spec |
|---|---|---|
| 1 | Settings, request form, My Requests, department manager review, notifications | §4–7, §19, §20 |
| 2 | All Requests (table and Kanban), detail drawer, costing, vendors, quotation comparison, financial approval | §8, §9, §17 |
| 3 | Scheduling, order, partial delivery, payments, acknowledgement, closure | §6 stages 5–9 |
| 4 | Fund Planning, budgets, deferral, Excel export | §10–13 |
| 5 | Asset Register, availability check, allocation, transfer, repairs, warranty | §14, §15, §18 |
| 6 | Subscriptions and renewals, reports, operations home alerts | §16, §21, §22 |

AI features (§25, phase 4) come after the core has been in real use.

## 6. Validation

There is no local database, and `backend/.env` points at the real one. Each slice is checked with stubbed-model tests of the workflow, permissions and money calculations, plus lint and `vite build`. A browser walkthrough on the deployed or a test environment is still needed per slice.
