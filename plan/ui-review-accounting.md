# IronStone BOSS — UI review: Accounting

Contents: [scope and sources](#1-purpose-scope-and-sources) · [method](#2-review-method-and-refinement-criteria) ·
[screen inventory](#3-screen-and-surface-inventory) · [activities](#4-end-to-end-activities) ·
[verification](#5-existing-checks-and-future-verification) · [running record](#6-coverage-findings-and-running-record) ·
[decisions](#7-decisions).

## Next pass · December 4, 2026

Source baseline **mr-boss `320ea2e8`**. Start with **ACC-05, ACC-11, ACC-14, ACC-21 and ACC-25, with ACC-UI-028 and ACC-UI-041 carried forward**. The dated results in §6 belong to earlier runs. For a spot check, use ACC-04. Open a posted journal from the ledger and return. This samples a previously exercised GL path without consuming the outstanding approval fixture.

Prepare the actors from [finance grants](../data/BossAccountingSetupData.xml), [finance accounts](../data/demo/10AccountingUsers.xml) and [app fixtures](../data/demo/56Accounting.xml). See the [test inventory](../test/README.md) for current spec locations. The numbered demo files load in filename order. For the app’s hidden `LocalMap` mount, open View map from a permitted record with a location, then from one without coordinates. Check the record title, offered actions and Back in the consuming app. The [Maps plan](../../../../../plans/ui-review-maps.md) covers the framework controls.

The [review archive index](../../../../../../mr-moqui-info/ui-review/README.md) has no dedicated Accounting entry. The November Accounting paths in §6 remain historical references with unlocated evidence. Keep the findings and their recorded outcomes.

[December 4 live outcomes](#live-review--december-4-2026) are recorded below. The execution decisions recorded in §7 for the November runs apply to those runs; the November acceptance and cadence decisions are superseded by the current repository rules (§5). Use the dated ledger to select remaining recovery and mode branches. Record a fresh outcome against the existing activity ID, with its role, fixture, viewport or terminal width and evidence. Add a finding only for an observed problem. The [review guide](../../../../../docs/dev/UI-Review.md) defines the evidence and coverage states for this pass.

## 1. Purpose, scope and sources

Review and refine Accounting as finance staff work: establish an organization's books, invoice and collect, review
and pay bills, reconcile cash, explain ledger balances and close a period. Follow transactions from their operational
source to their financial outcome, including corrections, approvals, evidence and outputs. Aim for a comfortable
daily workspace in which people can see whose books they are working in, what an amount means, what they may do next
and what a confirmed action will change. Substantial layout and navigation refinements may be proposed where they
improve an implemented workflow.

This follows [Products](ui-review-products.md) and the
[document convention](design-doc-guide.md#ui-review-and-refinement-phase); it is the plan and running record of the
Accounting review: inventory, activities, coverage, findings, decisions and bounded execution notes.

**Status as of 2026-11-16 (America/Chicago).** The restart exercised representatives of all 32 activities. The focused Refinement 4 retest verified ACC-UI-030, 039, 040 and 042 and the AccountingSetupWalk fixture. ACC-UI-028 still repeats the 1099 notices, and ACC-UI-041 still exposes a duplicate action in the browser accessibility tree. The activity ledger records the remaining recovery and mode branches.

### Inputs and reference patterns

- [Accounting design](design-accounting.md), [implementation](impl-accounting.md),
  [research](research-accounting.md) and [implementation notes](../docs/AccountingImplementation.md).
- Companion reviews [Warehouse](ui-review-warehouse.md), [Manufacturing](ui-review-manufacturing.md),
  [Purchasing](ui-review-purchasing.md) and [Customer Service](ui-review-customer-service.md);
  [Products review](ui-review-products.md), [Projects review](ui-review-projects.md),
  [drawers, Commons and Comms review](ui-review-drawers-commons.md),
  [framework UI review guide](../../../../../docs/dev/UI-Review.md) and
  [framework review](../../../../../plans/archive/UI-Refinement.md): activity/evidence method and established refinements.
- [Application practices](../../../../../docs/dev/Practices-App-Dev.md), [style guide](style-guide.md),
  [crosscut design](design-crosscut.md), and current Manufacturing, Purchasing, Warehouse, Projects, Customer Service,
  Commerce and PASS contracts where they hand records to Accounting.
- Current `screen/Accounting.xml`, `screen/Accounting/`, mounted `screen/Shared/` sources, the ten
  `template/Accounting*.xml` parts, `service/ironstone/accounting/`, `MoquiConf.xml`,
  `data/BossAccountingSetupData.xml` (groups, permissions, artifact grants, notification topics),
  `data/demo/10AccountingUsers.xml`, `data/demo/56Accounting.xml`, `data/demo/71AccountingSetup.xml`,
  `data/demo/64AccountingPortal.xml`, `data/demo/42Users.xml` (neighbouring apps' finance-group users) and the demo
  loader `service/ironstone/accounting/Demo.js`.
- Current Accounting regression/acceptance specs and their client registrations; Mantle's accounting, ledger, tax,
  asset, production-cost, budget and external-access services and rule tests. Current sources take precedence over
  historical route, role, output and “Later” tables.

Use the existing research as a comparison lens: ERPNext for reconciliation, collections and budgets; Carbon for
settlement, close and setup continuity; Odoo for journal/document navigation; and the Moqui baseline for record and
service contracts. These are patterns documented in the earlier research, not fresh claims about third-party
products or a mandate to import their feature inventories. This review concerns product behavior, not certification
of tax, banking or statutory reporting compliance.

### Ownership and boundaries

| Surface | Owner and review boundary |
| --- | --- |
| Accounting navigation, lists, wizards, settings, shell context and organization picker | BOSS `screen/Accounting/`, its templates and `service/ironstone/accounting/` |
| Financial records, approvals, settlement, posting, locks, rates, tax, budgets and asset books | Mantle services/entities; business-rule corrections and their tests belong there and must work without BOSS |
| Customer360, orders, shipments, returns, product financial context, equipment, matching and valuation | Shared BOSS screens with server-derived app context; exercise Accounting's mounts and the appropriate second consumer of a shared correction |
| Supplier360 and invoice/bill/payment details | Accounting's own Supplier360 and document routes, with reused templates and invoice tabs; do not substitute the Products/Purchasing Supplier360 |
| Production cost close | Shared ProductionCostClose and Mantle production costing; Accounting owns financial review/posting and Manufacturing owns operational facts and review requests |
| Chatter, RecordFiles, Notifications and approvals | Existing Commons/Shared widgets and services; inspect financial record identity, audience, evidence and return path, not another Commons review |
| Public invoice pay and supplier upload | PASS Billing/Supplier over Mantle; bounded finance handoff only, with a separately configured local PASS runtime when exercised |
| Lists, dialogs, wizards, charts, print/PDF, file handling and terminal rendering | Framework renderers, webroot/client and output services; fix shared causes there and verify with Accounting content |
| Insights reports/attention and Admin reference settings | Existing links and authority contracts; bounded entry/return checks |

Preserve routes, record keys, operation identity, dates, saved finds/columns, preferences and entity/service
contracts. Record unavoidable compatibility changes before implementing them. Keep restricted amounts, bank details,
taxpayer information and foreign-organization identities out of server responses, pickers, search, files and exported
bytes. A hidden button or an app context is not an authorization boundary.

Do not build absent features to complete this review. Advanced period runs, leases, revenue recognition,
intercompany, electronic invoicing, chargeback intake and other still-deferred work remain separate. Conversely,
ProductionCostClose and CostingPolicies are built and belong in this review despite their older deferral entries.
Full reviews of neighboring apps, public sites and payment providers are outside scope. All financial mutations in
later review work use disposable local records; real payments, bank submissions, customer mail and tax filing are
not review fixtures.

## 2. Review method and refinement criteria

The generic method is the [UI review guide](../../../../../docs/dev/UI-Review.md):
[preparing an isolated review](../../../../../docs/dev/UI-Review.md#prepare-an-isolated-review), activities and coverage,
[judging the result](../../../../../docs/dev/UI-Review.md#judge-the-result) (viewports, themes, keyboard, contrast,
terminal) and [recording, fixing and verifying](../../../../../docs/dev/UI-Review.md#record-fix-and-verify). Products
shows it executed: its [§2](ui-review-products.md#2-review-method-and-refinement-criteria) and
[execution setup dispositions](ui-review-products.md#execution-setup-dispositions). This section keeps only what is
specific to Accounting.

### Environment

- **Bootstrap.** Link Mantle and BOSS individually into an isolated runtime with copied configuration, a fresh
  disposable database and local outputs. Use a served test fixture for mail capture. The guide's framework-only bootstrap leaves `component/` empty
  and is not enough. A linked component is source: uploads, issued files and exports land in the disposable runtime.
  Fixture specs beyond demo data run as focused acceptance runs (§5). PASS joins only for ACC-30, as a separately
  configured runtime serving the portal site. Use the release binary and embedded Postgres; the coordinator starts
  further instances as needed (§7).
- **Prerequisites seen in executed reviews.** Embedded Postgres may need host (unsandboxed) shared memory, with every
  runner at one process-visibility level; delegated agents may have no browser tools; an isolated runtime may need
  webroot assets materialized before the terminal works; an automated tool-approval review may block a posting or
  send. Choose a free non-default port (another local Moqui may hold the defaults and is not stopped; Products used
  57820) and a hostname per browser identity. Record which apply in the first batch, and restore temporary grants,
  preferences and settings and stop review listeners at the end.
- **Shared runtime and concurrency.** The coordinating agent decides whether the five companion reviews share one
  runtime and manages the concurrent review agents (user decision, 2026-11-11). In a shared one it owns the lifecycle,
  no demo record is consumed by two reviews, and Retail-wide changes (PUR-27's purchasing policy rows, CS-21/22's
  `returnSettlementRequired`, MFG-06's production policy, MFG-17's forward repost flags) stay in their own batch and
  are restored, or isolated in another organization, before another review's dependent activity. In separate runtimes
  a review prepares the other side of a handoff as setup without reviewing it. Orderings: "Records, dates and
  consumption" below.
- **Fixtures.** Accounting's fixtures are its demo data: `data/demo/10AccountingUsers.xml`, `data/demo/56Accounting.xml`
  (`load#AccountingDemo`), `data/demo/71AccountingSetup.xml` (`load#SetupDemo`) and `data/demo/64AccountingPortal.xml` (`load#PortalDemo`).
  `AccountingClientFixtures`, the client suites' server spec, only checks that theme assets are local. Other
  components' fixture specs (Manufacturing's, for a cost-close run) are acceptance fixtures and need the user's
  selection.
- **Mail and outputs.** Run mail tests with `moqui_conf__email_client__capture_sends=true` in a `moqui test --serve` fixture or the client
  test runner. Normal server runs ignore that flag. Check the in-memory capture startup message before testing a send.
  The demo `EmailServer`
  `BOSS_ACCOUNTING_DEMO` is a local sink (127.0.0.1:9) and `BOSS_ACCOUNTING_MAIL` (`accounts@finance.example`) gives
  send rights to `finance.ar`, `finance.admin` and john.doe only. Issued invoices, statements, receipts/checks and
  retained revisions need Chromium for PDF (`screen-facade/pdf@chromium-path`); without it those branches are blocked, not failed.
  Gateway outcomes come from the test gateway (`BOSS_ACCT_GW_TEST`; PASS uses `ZIZI_PORTAL_HOSTED`); bank and return
  files are synthetic; the demo rate provider `get#EcbRates` is given a local copy of the ECB file (`sourceText`),
  since without one it fetches the bank's daily file.
- **Finance extent.** Postings, payment and payment-run execution, gateway capture/refund, sends, tax export, period
  close/reopen, lock changes and activation all mutate the disposable books. They are allowed, as are temporary
  setting, grant and policy changes (user decision, 2026-11-11); the coordinator sequences them and restores settings.

### Organizations and identities

- **`BOSS_ACCT_ORG`** (Accounting Demo Company, pseudo ID `ACCTDEMO`) is outside the Ziziwork rollup and alone adopts
  the posting guard, required dimensions and forward issuance adjustment. Every `finance.*` user is a `PrtAgent` of it.
  A narrow finance user's picker has one entry. `finance.admin` also has an explicit Startup relationship.
- **`BOSS_ACCT_NEWCO`** (Accounting Demo Startup) is left in setup by `load#SetupDemo` (a setup run with a trial
  balance and one open invoice, so Home offers "Finish setting up accounting"). Select it as `finance.admin` before
  activation. For a repeatable ACC-02 on a different prepared organization, give the acting Finance Admin its own
  `PrtAgent` relationship. An active Company selection must be cleared or switched before opening Startup.
- **`ORG_ZIZI_SERVICES`** is AccountingSpecLib's foreign organization. `BOSS_P21_OTHER` exists only after the
  acceptance AccountingAccessWalk has run; do not rely on it.
- **`ORG_ZIZI_RETAIL`** owns Manufacturing's runs, the PASS portal demo and most neighbouring fixtures, and no
  `finance.*` user can act there: ACC-24 and ACC-30 use the prepared Retail finance identities below.

| Fixture | Group: permissions; sections (`BossAccountingSetupData`) | Review use and limits |
| --- | --- | --- |
| `finance.ar` | AR: `RECEIVABLE_EDIT`/`_VIEW`, `PAYMENT_VIEW`, `CUSTOMER_CREDIT_VIEW`; Receivables, Payments, NewInvoice | Invoices, statements, collections, dunning, recurring, receivable settlement; no Approvals, Banking, Period close, Tax or Settings |
| `finance.ap` | AP: `PAYABLE_EDIT`/`_VIEW`/`_IMPORT`, `PAYMENT_VIEW`, `INVOICE_HOLD`, `INVOICE_MATCH`, `SUPPLIER_TERMS_EDIT`; Payables, Payments, Approvals, NewBill | Bills, holds, matching, terms, run proposals; no hold release, bill approval or run approval |
| `finance.match` | MATCH: `INVOICE_MATCH`, `PAYABLE_VIEW`; Payables | Match-only counterpart without AP edit or approval |
| `finance.treasury` | TREASURY: `PAYMENT_EDIT`/`_VIEW`, `BANK_RECONCILE`, `PAYABLE_VIEW`, `PAYMENT_HOLD_RELEASE`; Payments, Banking, Payables, ReceivablesWorkbench, NewPayment | Payments, gateway, refunds, transfers, banking, stored value, run execution |
| `finance.paymentar` | AR + TREASURY | Composed receipt workflow; never a narrow refusal counterpart |
| `finance.gl` | GL: `ACCOUNTING_VIEW`, `ACCOUNTING_GL_POST`, `PRODUCT_COST_VIEW`, `BUDGET_EDIT`; GL, Period close, Fixed assets, Inventory, Budgets, Reports, NewEntry, document reads | Journals, asset book events and depreciation runs, valuation, budget drafts, cost-close preview; cannot post or return a cost close |
| `finance.tax` | TAX: `TAX_STATEMENT_EDIT`; Tax | Tax statements and exports; which authority/rate writes also need ADMIN (design: tax admin is TAX + ADMIN) is to verify at execution |
| `finance.read` | READ: `ACCOUNTING_VIEW`, `PRODUCT_COST_VIEW`, `CUSTOMER_CREDIT_VIEW`; Receivables, Payables, Payments, Banking, GL, Fixed assets, Inventory, Budgets, Reports | Read-only counterpart with no other launcher; no Period close, Tax, Settings, Approvals or quick create |
| `finance.approve` | APPROVE: `ACCOUNTING_VIEW`, `INVOICE_APPROVE`, `INVOICE_HOLD_RELEASE`, `PAYMENT_RUN_APPROVE`, `FISCAL_CLOSE`, `CREDIT_HOLD_RELEASE`, `BUDGET_APPROVE`, `BUDGET_OVERRIDE`, `RETURN_CREDIT_APPROVE`, `PRODUCTION_COST_POST`; Approvals, Period close, documents, GL, Fixed assets, Inventory, Budgets, Reports | Independent approvals, close, credit release, cost-close post/return; no `FISCAL_REOPEN`, GL post or edit permission |
| `finance.admin` | Finance ADMIN: `ACCOUNTING_ADMIN`, `FISCAL_REOPEN` and every permission above except `PAYMENT_HOLD_RELEASE`; access to every Accounting section within its organization scope | Setup, Settings and policies, locks, reopen, repair and self-approval for Company and Startup. Holds both hold permissions for the same-user release check. Use as the refusal counterpart for Services and instance-wide actions. |
| `john.doe` | Instance ADMIN with `ACCOUNTING_ALL_ORGANIZATIONS` | Positive counterpart for Services and the shared exchange-rate write. Use the narrow finance identities for daily work. |

Neighbouring fixtures (`data/demo/42Users.xml`): `manufacturing.finance` (Retail; Manufacturing reader plus READ and,
since ACC-UI-020, the Accounting launcher), `manufacturing.costclose` (Retail; Manufacturing reader plus APPROVE, posts from
Manufacturing's Cost close tab), `purchasing.buymatch` (Retail; buyer plus MATCH), `customerservice.returnsar`
(Retail; return authorizer plus AR), `insights.finance` (Retail; Insights plus READ and the Accounting launcher) and
`catalog.cost.gl` (Services; Products plus GL). Only `manufacturing.finance` and `insights.finance` have the
launcher. `catalog.reader` is AccountingAccess's no-finance outsider. The Projects billing editor
(`BOSS_PROJECT_MANAGER`: `RECEIVABLE_EDIT` without the view permissions) has only john.doe as a member, so prepare
one. The PASS contacts `joedist.payer` (Billing, JoeDist) and `ziddleman.billing` (Supplier, ZiddlemanInc) are
public accounts with no user group. john.doe is ADMIN and drives AccountingScreens and AccountingServerStatic, so
those results are never least-privilege evidence.

Self-approval is an audited `PartyAcctgPreference` setting on AccountingPreferences, off by default and set only by
finance administration; a decision by the drafter is stamped self-approved. Verify loaded memberships, permissions
and organizations before interpreting a refusal. Pair each refusal with an otherwise-valid success by a holder and
name the grant the refused fixture lacks; a validation error is not permission evidence.

### Prepared Retail finance identities

Every review that needs finance authority over a Retail record prepares these Retail `PrtAgent`s (each also in
`BOSS_USERS`) rather than borrowing a `finance.*` user, and records them in its first batch. The usernames are
proposals for the five reviews to share; the compositions follow the existing specs.

| Identity | Groups | Model | Used in |
| --- | --- | --- | --- |
| `retail.finance.approve` | `BOSS_ACCOUNTING`, `BOSS_ACCOUNTING_APPROVE` | AccountingProductionCostClose's `boss_pcc_approve` | ACC-24 post and return from the Accounting queue; PUR-22's hold release and bill approval |
| `retail.finance.gl` | `BOSS_ACCOUNTING`, `BOSS_ACCOUNTING_GL` | `boss_pcc_gl` | ACC-24 preview without post; a landed charge on a Retail receipt if PUR-22's link is followed |
| `retail.finance.read` / `retail.finance.admin` | `BOSS_ACCOUNTING` with `_READ` / `_ADMIN` | `boss_pcc_read` / `boss_pcc_admin` | ACC-24 reader and CostingPolicies (`store#AllocationPolicy` is ADMIN-only) |
| `retail.finance.ap` | `BOSS_ACCOUNTING`, `BOSS_ACCOUNTING_AP` | the Retail AP user PurchasingBillsWalk and PurchasingReturnsWalk create (permission group only) | PUR-22 intake and draft bill, PUR-24 supplier credit, ACC-30 BillUpload intake |
| `retail.finance.ar` | `BOSS_ACCOUNTING`, `BOSS_ACCOUNTING_AR` | — | ACC-30 pay link (`send#Invoice`, `create#AccessCapability`); the demo mailbox `BOSS_ACCOUNTING_MAIL` is `BOSS_ACCT_ORG`'s and lists only its own senders, so which account mails a Retail invoice is to verify |
| `retail.manufacturing.gl` | `BOSS_MANUFACTURING`, `BOSS_MANUFACTURING_READ`, `BOSS_ACCOUNTING_GL` | `manufacturing.costclose` with GL in place of APPROVE | MFG-28 preview-only on the Cost close tab |
| `customerservice.returnsar` + `BOSS_ACCOUNTING_TREASURY` / `BOSS_ACCOUNTING_APPROVE` | temporary grants on the seeded user, restored | CustomerServiceReturnsWalk's temporary-grant pattern | CS-22 refund and receiptless credit |

### Records, dates and consumption

`load#AccountingDemo` creates the records once, by fixed ID, for `BOSS_ACCT_ORG`:

- Documents and journals: drafts `BOSS_ACCT_INVOICE`, `BOSS_ACCT_BILL` and `BOSS_ACCT_PAYMENT`; journals
  `BOSS_ACCT_ENTRY` (draft) and `BOSS_ACCT_POSTED`; finalized `BOSS_ACCT_AR_FINALIZED`; approved time
  `BOSS_ACCT_APPROVED_TIME` on project `BOSS_ACCT_PROJECT`.
- Settlement and payments: `BOSS_ACCT_STL_*` (invoices INV100, SPLIT100, INV40, ADJUST50; receipts RECEIPT60/70;
  credit CREDIT25); `BOSS_ACCT_PAY_*` (DRAFT, VALIDATED, EVIDENCE_DRAFT, DELIVERED, APPLIED, CHECK) and
  `BOSS_ACCT_REFUND_*`; bank receipts `BOSS_ACCT_BANK_RCPT1`–`3`; bank rule `BOSS_ACCT_RULE_CUSTOMER`.
- Payables: `BOSS_ACCT_BILL_REVIEW`, `_HELD`, `_DUE`, `_DISCOUNT` (term `Net30Disc2Pct10`), `_DISPUTE`, `_RUN` and
  `_WORKBENCH`; order `BOSS_ACCT_PO_MATCH` with `BOSS_ACCT_BILL_MATCH` and `_PRICE`; freight `BOSS_ACCT_BILL_FREIGHT`;
  budget `BOSS_ACCT_BUDGET` with order `BOSS_ACCT_PO_BUDGET` and overrun bill `BOSS_ACCT_BILL_OVER`.
- Close, assets, tax, collections, returns: `BOSS_ACCT_CLOSE_PERIOD` ("Last month") with its two blockers, draft
  `BOSS_ACCT_CLOSE_INVOICE` and an unreconciled line on `BOSS_ACCT_CLOSE_BANK`; assets `BOSS_ACCT_FA_FORKLIFT` (in
  service), `_VAN` (to capitalize) and `_PRINTER` (no cost); authority `BOSS_ACCT_UT_TAX`, taxed invoice
  `BOSS_ACCT_TAXED`, 1099 vendors `BOSS_ACCT_1099_VENDOR` and `_NOTIN`; `BOSS_ACCT_AR_OVERDUE`, `_DISPUTED`, held
  order `BOSS_ACCT_SO_HELD`, recurring template `BOSS_ACCT_RENT_TEMPLATE`; return `BOSS_ACCT_RETURN` on
  `BOSS_ACCT_SO_RETURN`.

Generated IDs come from AccountingSpecLib's lookups (`receivedShipmentId`, `demoRunId`, `statementPreview`), not
guessed constants. Valuation, production and stale-preview close blockers, a second currency's documents and a
multi-organization user are not in the demo; prepare them.

Demo dates are relative to the load: documents carry the load day, the overdue receivables are 20 and 10 days past
due, the discount bill's window starts at load, and "Last month" is the month before the load month in the loading
user's zone. A runtime kept across days or a month end drifts, so record the load and execution dates. Use the real
clock in the machine's current zone (America/Chicago on current machines; it will vary), with no DST or second-zone
checks (user decision, 2026-11-11). Recreate date-sensitive rows relative to execution: current, future and expired
policies and rates and an expiring lock exception. Closing and month-based work uses back-dated transactions in
periods that ended before now (`BOSS_ACCT_CLOSE_PERIOD` is last month), never a future date or a moved clock; posting
and application days follow `EntityLib.bookDay` (impl-accounting F121).
Foreign-currency posting is built, but the settlement workbenches, payment drafts, payment runs and internal
transfers stay base-currency only (impl-accounting §7, P20), so their refusals are expected outcomes.

The demo records are one-shot; keep a baseline and give each activity its own record where two need the same state:

- ACC-11's release of `BOSS_ACCT_BILL_HELD` removes the held bill ACC-13 and ACC-14 exclude and the payable-hold check
  ACC-21 reads; prepare another held bill.
- ACC-13 uses `BOSS_ACCT_BILL_WORKBENCH`; ACC-14 uses `_DUE`, `_DISCOUNT` and `_RUN`. Do not settle a run's bills in
  the workbench.
- ACC-08's batch actions and ACC-16's reconciliation leave `BOSS_ACCT_CLOSE_INVOICE` and the `BOSS_ACCT_CLOSE_BANK`
  line for ACC-21, which resolves them as its blockers.
- ACC-21's close of `BOSS_ACCT_CLOSE_PERIOD` refuses later postings dated last month (an ACC-04 reversal, an ACC-22
  run month), hence the wave order below.
- ACC-02's activation, ACC-07's send of `BOSS_ACCT_INVOICE`, ACC-22's capitalization of `BOSS_ACCT_FA_VAN` and
  ACC-28's settlement of `BOSS_ACCT_RETURN` each happen once per database.
- Across reviews: a cost-close post closes its run, so ACC-24 and MFG-28 each close their own completed Retail run
  (in a shared runtime ACC-24's is the run whose review MFG-27 requested); ACC-30 and PUR-28 use the same
  `ziddleman.billing` contact and "Portal demo shelving restock" order, so each issues fresh links.

### Accounting criteria

Apply the guide's criteria and Products' visual and interaction list. In Accounting also check:

- The guide's viewports and keyboard on Material `/qapps` with measured geometry, actual TUI operations and a brief
  Standard `/apps` functional/output/fallback check, with JSON renders as supporting evidence only.
- Organization, counterparty, document identity, date basis, amount/currency, debit/credit meaning and payable
  versus receivable direction stay visible, including on the invoice tabs BillDetail reuses and on BillPrint. Draft,
  approval, posting, payment, clearing and reconciliation states are distinct without relying on color.
- Reviews (both SettlementReviews, PaymentDetail/Review, TransferReview, InvoiceBatch, Setup/Activate, close,
  depreciation, landed cost, cost close) name the operation, organization, source version, date, selected documents
  and totals; a changed input, grant, mapping, rate or lock makes them stale, and reload or retry keeps the
  operation key.
- After a financial action inspect balanced postings, applications, remaining amounts, evidence and linked reversals.
  Bulk work (invoice batches, runs, legacy matches, depreciation, statement import, reminders) names each independent
  failure and keeps the successes usable; a single posting, application set, paired transfer or document-and-ledger
  write stays atomic.
- No data, no matches, no permission, missing basis and failed loading are distinct: Home names a failed figure
  Unavailable, its cards agree with their destination lists, and no total silently adds currencies.
- An issued invoice, statement, receipt/check, payment-run file, tax export, list export and record print are
  different output contracts: inspect bytes, page breaks, rounding, masked bank and tax identifiers and the scope the
  UI actually offers. A download is not a bank submission or filing; "sent" is checked against the captured message.
- Shell: the four quick creates, Today, the Finance records palette, `g j`/`g a` and the three notification topics,
  in context. Accounting declares no Assist prompt; generic page context is not a finance integration.

### Waves

| Wave | Activities | Focus |
| --- | --- | --- |
| 1. Establish the finance workday | ACC-01–06 | Scope, setup, chart/periods, journal, defaults and currency basis |
| 2. Invoice and collect receipts | ACC-07–10 | Invoice lifecycle, source billing/outputs, settlement and payments |
| 3. Review and pay suppliers | ACC-11–14 | Bills/holds, matching, payable settlement and payment runs |
| 4. Reconcile cash | ACC-15–17 | Statement intake, rules, reconciliation, deposits, transfers and stored value |
| 5. Follow up receivables | ACC-18–20 | Collections/credit, dunning and recurring drafts |
| 6. Value the subledgers | ACC-22–26 | Asset books, inventory/landed cost, production cost close, tax and budgets |
| 7. Close and explain the books | ACC-21, then ACC-27 | Close blockers resolved through earlier activities, locks, reopen; reports and drill |
| 8. Handoffs and remaining variants | ACC-28–32 | Returns, evidence, PASS, permissions, other mounts and modes |

Establish positive/negative pairs from Wave 1 and inspect evidence, files and boundaries throughout. Continuations:
defaults/rates → invoice and journal posting; invoices/bills → settlement → payments → bank reconciliation;
matches/holds → payment eligibility; collections/recurrence → invoices; asset/stock/production postings → close
checks and reports; budgets → bill and source commitments; return credits → settlement/refund; public payment and
upload → the internal record. ACC-21 resolves the demo's draft-invoice and bank-line blockers through their Fix
links, and closes only after the prepared valuation and production blockers' resolutions have been observed in ACC-23
and ACC-24. Record incomplete branches in the originating ledger row.

In the review pass (below), start with ACC-01 and a disposable ACC-04/07 path to establish browser/TUI and
record-identity baselines; the coordinator delegates activities only after checking tools and identity isolation,
and serializes shared settings, locks, fixture mutations and runtime lifecycle.

### Review and refinement phases

Execution runs as the guide's [two separate passes](../../../../../docs/dev/UI-Review.md#record-fix-and-verify)
(user decision, 2026-11-11):

1. **Review pass.** Concurrent review agents under one coordinating agent execute every activity in the waves above
   and record each outcome, its evidence and every finding in §6. They change no source and no design or
   implementation record, and they correct nothing. A defect that stops a step is recorded; the walk continues from a
   disposable workaround named in the finding, or the step is marked blocked. The coordinator assigns activities,
   owns the runtime or runtimes, sequences fixture consumption and temporary setting changes, and restores them (§2).
   The pass ends when every activity of this review and of its companion reviews has a ledger outcome.
2. **Refinement pass.** Only after the review pass ends, the coordinator triages the whole findings register together
   with the companion reviews' registers: merge duplicates and shared causes, assign the owning layer (BOSS, Mantle or
   framework) and order by severity. Findings are then addressed in bounded batches: correct → rerun the affected
   activities → verify (§5) → record the retest in the finding. A deferred or accepted finding keeps its reason.

## 3. Screen and surface inventory

Routes are relative to `/qapps/`. **B** means this component's `screen/`. Append a local name to its directory for
the route and `.xml` for its source. There are **133 local XML definitions**: `Accounting.xml` and 132 below
`Accounting/`. There is **no local Accounting QVue or `.tui.json` file**, and 51 local XML files carry render-mode text, including 50 with qvt and tui and 16 with html-print. Four mounted Shared
sources (InvoiceMatch, EquipmentDetail, ProductionCostClose, Product360) and four templates (AccountingDocuments,
AccountingParts, AccountingRecords, AccountingInventory) add their own tui text; Chatter and RecordFiles are QVue with
terminal helpers. Each needs mode-specific inspection. Physical child sources do not establish access.

### Current mounts for the next pass

The source census follows XML children and explicit mounts, counting the same definition once per mounted path. It includes hidden candidates. Use the consuming role to determine visibility.

**Accounting.** 226 static route instances, including 141 instances of 133 app-local definitions. The UI and runtime extensions still need observation.

| Parent route | Additional children to inspect | Activity |
|---|---|---|
| `FixedAssets/EquipmentDetail` | `Assignments`, `Book`, `Conversation`, `Files`, `Hierarchy`, `Identity`, `InsightsRecord`, `Maintenance`, `Meters`, `Registrations`, `Schedule` | ACC-18, ACC-22, ACC-27, ACC-32 |
| `(root)` | `LocalMap` | ACC-18, ACC-22, ACC-27, ACC-32 |
| `Receivables/Customer360` | `SalesAgreements`, `SalesContacts`, `SalesInvoices`, `SalesOrders`, `SalesOverview`, `SalesQuotes` | ACC-18, ACC-22, ACC-27, ACC-32 |
| `Records/Product360` | `SpareParts` | ACC-18, ACC-22, ACC-27, ACC-32 |

The route `Accounting/Reports/SalesAnalysis` now uses [SalesAnalysis.xml](../screen/Sales/Reports/SalesAnalysis.xml). Follow it under Accounting and check the return path (ACC-18, ACC-22, ACC-27, ACC-32).

### Local routes

| Route prefix / source directory | XML definitions | Activities |
| --- | --- | --- |
| root | `Accounting` | ACC-01, 31–32 |
| `Accounting/` | `Home` | ACC-01, 02, 18, 24 |
| `Accounting/` | `Receivables`, `Payables`, `Payments`, `Banking`, `GeneralLedger`, `PeriodClose`, `FixedAssets`, `Inventory`, `Tax`, `Budgets`, `Reports`, `Settings`, `Records`, `Approvals`, `QuickCreate` | Containers/defaults and their activities below |
| `Accounting/QuickCreate/` | `NewInvoice`, `NewBill`, `NewPayment`, `NewEntry` | ACC-01, 04, 07, 10–11 |
| `Accounting/Receivables/` | `Invoices`, `InvoiceDetail`, `InvoicePrint` | ACC-07, 27, 29 |
| `Accounting/Receivables/InvoiceDetail/` | `Overview`, `Items`, `Orders`, `Shipments`, `Payments`, `GeneralLedger`, `Budget`, `Files`, `Conversation`, `History` | ACC-07–09, 26, 28–29 |
| `Accounting/Receivables/` | `BillingQueue`, `InvoiceBatch`, `Statements`, `StatementPrint` | ACC-08 |
| `Accounting/Receivables/` | `ReceivablesWorkbench`, `SettlementReview` | ACC-09 |
| `Accounting/Receivables/` | `Collections`, `Dunning`, `RecurringInvoices` | ACC-18–20 |
| `Accounting/Payables/` | `Bills`, `BillDetail`, `BillPrint`, `ExpensePosting` | ACC-11, 29 |
| `Accounting/Payables/BillDetail/` | `Overview`, `Holds` | ACC-11–12; other tabs are mounts below |
| `Accounting/Payables/` | `LegacyMatches`, `LandedCosts` | ACC-12, 23 |
| `Accounting/Payables/` | `PayablesWorkbench`, `SettlementReview`, `PaymentRuns`, `PaymentRunDetail` | ACC-13–14 |
| `Accounting/Payables/` | `Supplier360` | ACC-11, 13, 29 |
| `Accounting/Payables/Supplier360/` | `Bills`, `Terms`, `FinanceDetails` | ACC-05, 11, 13, 29 |
| `Accounting/Payments/` | `Payments`, `PaymentDetail`, `GatewayTransactions`, `PaymentPrint`, `TransferReview` | ACC-10, 14, 17 |
| `Accounting/Payments/PaymentDetail/` | `Overview`, `Applications`, `Gateway`, `Refunds`, `GeneralLedger`, `Files`, `History`, `Review` | ACC-09–10, 13, 17, 29 |
| `Accounting/Banking/` | `BankAccounts`, `BankAccountDetail`, `StatementImport`, `BankRules`, `UnmatchedTransactions` | ACC-15–16 |
| `Accounting/Banking/` | `Reconciliations`, `ReconciliationDetail`, `FinancialAccounts`, `FinancialAccountDetail` | ACC-16–17 |
| `Accounting/GeneralLedger/` | `ChartOfAccounts`, `AccountDetail`, `JournalEntries`, `JournalEntryDetail`, `TransactionEntries`, `JournalBatches`, `JournalTemplates` | ACC-03–04, 27, 29 |
| `Accounting/PeriodClose/` | `Periods`, `PeriodCloseDetail`, `PeriodLocks`, `PeriodRuns` | ACC-03, 21–22, 24 |
| `Accounting/FixedAssets/` | `FixedAssets`, `AssetClasses`, `DepreciationRunDetail` | ACC-22 |
| `Accounting/Tax/` | `TaxAuthorities`, `TaxRates`, `TaxStatements`, `TaxStatementDetail` | ACC-25 |
| `Accounting/Budgets/` | `Budgets`, `BudgetDetail`, `BudgetControls` | ACC-26 |
| `Accounting/Reports/` | `Reports`, `TrialBalance`, `GeneralLedger`, `PartnerLedger`, `BalanceSheet`, `IncomeStatement`, `CashFlow`, `RetainedEarnings`, `FinancialRatios`, `AccountBalance`, `PostedSummary`, `Aging`, `InvoiceReconciliation`, `BudgetVariance`, `SalesAnalysis`, `StockTransactions` | ACC-27 owns the catalog, the ten ledger/statement reports and SalesAnalysis; Aging ACC-18, InvoiceReconciliation ACC-21, StockTransactions ACC-23, BudgetVariance ACC-26; TrialBalance also ACC-04, 21 |
| `Accounting/Settings/` | `Settings`, `AccountingPreferences`, `PostingDefaults`, `PaymentTerms`, `PaymentMethods`, `DocumentSettings` | ACC-05 and their consumers |
| `Accounting/Settings/` | `Currencies`, `CollectionPolicies`, `MatchPolicies`, `CostingPolicies`, `Setup` | ACC-02, 06, 12, 18–19, 24 |
| `Accounting/Settings/Setup/` | `Basis`, `OpeningBalances`, `OpenItems`, `Readiness`, `Activate` | ACC-02 |

### Defaults and shared mounts

| Container | Default child | Activities |
| --- | --- | --- |
| `Accounting` | Home | ACC-01 |
| Receivables / Payables / Payments / Banking | Invoices / Bills / Payments / BankAccounts | ACC-07, 10–11, 15 |
| GeneralLedger / PeriodClose / FixedAssets / Inventory | ChartOfAccounts / Periods / FixedAssets / InventoryValuation | ACC-03–04, 21–24 |
| Tax / Budgets / Reports / Settings | TaxStatements / Budgets / Reports / Settings | ACC-02, 05–06, 25–27 |
| Records / Approvals | OrderDetail / Notifications | ACC-11, 14, 18, 26, 28, 31 |
| QuickCreate | none (each quick create opens its own screen) | ACC-01 |
| InvoiceDetail / BillDetail / PaymentDetail | Overview | ACC-07, 10–11 |
| Payables/Supplier360 / Receivables/Customer360 | Bills / Contact | ACC-11, 18, 28–29 |
| Settings/Setup | Basis | ACC-02 |

The following routes mount existing sources. Accounting's document tabs and finance boxes are not the same tab
set as Products, Purchasing or Manufacturing even where the parent XML is shared.

| Route under `Accounting/` | Source under B | Activities / context |
| --- | --- | --- |
| `Chatter`, `Chatter/ChatterTui` | `Shared/Chatter.xml`, its terminal helper | ACC-29, 31–32 |
| `RecordFiles`, `RecordFiles/RecordFilesTui` | `Shared/RecordFiles.xml`, its terminal helper | ACC-29, 31–32 |
| `Approvals/Notifications` | `Commons/Notifications.xml` with topics BillApproval, BillHoldRelease, PaymentRunApproval, BudgetOverride and CreditHoldRelease | ACC-11, 14, 18, 26, 31; the linked source record makes the decision; only AP, APPROVE and ADMIN open it |
| `Receivables/Customer360` | `Shared/Customer360.xml` and admitted children | ACC-07–09, 18, 28–29 |
| `Payables/BillDetail/Match` | `Shared/InvoiceMatch.xml` | ACC-12 |
| `Payables/BillDetail/{Items,Orders,Shipments,Payments,GeneralLedger,Budget,Files,History}` | Matching `Accounting/Receivables/InvoiceDetail/*.xml` | ACC-11–13, 26, 28–29; Shipments labelled Receipts; local Overview/Holds retained; Conversation is not mounted |
| `FixedAssets/EquipmentDetail` | `Shared/EquipmentDetail.xml` | ACC-22; Accounting asset-book presentation |
| `Inventory/InventoryValuation` | `Shared/InventoryValuation.xml`, `template/AccountingInventory.xml` | ACC-23 |
| `Inventory/ProductionCostClose` | `Shared/ProductionCostClose.xml` | ACC-24; also mounted as `Manufacturing/WorkOrders/WorkOrderDetail/ProductionCostClose` (tab "Cost close") |
| `Records/OrderDetail`, `Records/ShipmentDetail`, `Records/ReturnDetail` | Matching `Shared/*.xml` with `template/AccountingRecords.xml` (Invoice from order, Upload supplier bill, Supplier bill link, Bill accepted receipts, Settle) and AccountingCollections (credit hold) | ACC-08, 11–12, 18, 28, 30 |
| `Records/Product360` | `Shared/Product360.xml`, `template/AccountingInventory.xml` | ACC-23, 28; financial summary/mappings, not the catalog tabs |

Account for inherited children explicitly. These are ACC-31 context/access probes where excluded, not additional
Accounting jobs to implement:

| Shared parent / descendants | Accounting presentation or boundary |
| --- | --- |
| Customer360: `Contact`, `Orders`, `Money`, `Credit`, `Agreements`, `Activities`, `FinanceDetails`, `Files` | Accounting's financial/customer tabs; ACC-07–09, 18, 28–29 |
| Customer360: `ServiceOverview`, `ServiceCases`, `ServiceOrders`, `ServiceBilling`, `ServiceActivities`, `ServiceStatistics`, `ServiceDeliveredItems`, `ServiceReturns` | Customer Service context; test direct-request omission/refusal and a permitted owning-app counterpart |
| Product360 physical children: `Summary`, `Features`, `Categories`, `Identifiers`, `Dimensions`, `Documents`, `Equipment`, `Associations`, `Parties`, `Connections`, `History`, `Replenishment`, `PurchaseHistory`, `PaidAccess`, `KitComponents` | Accounting uses its financial boxes, not these catalog/operational tabs; a forged appRoot or direct child URL must not acquire authority |
| Product360 mounted children: `Packaging`, `Prices`, `Suppliers`, `Costs`, `Stock`, `BOM` | Shared Packaging/Prices/SupplierPrices/StandardCosts/InventoryAvailability/BillOfMaterialsDetail; excluded-context checks, not catalog maintenance |
| Product360 nested children | Documents/Index → Shared Documents; Stock's Summary/Projection/Policy/Locations/Movements/Reservations; BOM's Overview/BillOfMaterialsExplosion/BillOfMaterialsCompare/WhereUsed/RoutingDetail. Include helper/choice resolution in the excluded-context inspection |
| Customer360/InsightsRecord and Product360/InsightsRecord | Hidden Shared InsightsRecord mount; inspect authorized linked insight and return without assuming an Accounting dashboard exists |
| Chatter/ChatterTui and RecordFiles/RecordFilesTui | Shared terminal helpers; inspect truthful supported actions and delegation in ACC-29/32 |

Retest shared corrections through a representative second consumer: Purchasing/Bills for InvoiceMatch, Manufacturing
WorkOrderDetail for cost close and WorkCenters for EquipmentDetail, Warehouse for shipment/return/valuation
(`Warehouse/Reports/InventoryValuation`), Customer Service or Commerce for Customer360, Products for Product360, or
another authorized Commons record for files/Chatter. Choose the consumer for the behavior actually changed. The
shared `Shared/Supplier360` (Products, Purchasing, Warehouse, Manufacturing, Insights) is not mounted in Accounting.

Hidden review/output routes are first-class supporting surfaces: InvoiceBatch; both SettlementReview routes;
PaymentDetail/Review; TransferReview; InvoicePrint, BillPrint, StatementPrint and PaymentPrint; quick-create screens;
setup steps; shared choice transitions and upload/download endpoints. Inspect their access and context directly as
well as through the normal entry action. A review URL must not bypass the preview's permission or source check.

Use actual record parameters when preserving context: `recordId` on the generic invoice/bill/payment/journal detail
wrappers; `paymentMethodId` on BankAccountDetail; `statementImportId` plus `paymentMethodId` on StatementImport;
`bankReconciliationId` on ReconciliationDetail; `finAccountId` on FinancialAccountDetail; `paymentRunId` on
PaymentRunDetail; `timePeriodId` on PeriodCloseDetail; `periodRunId` on PeriodRuns/DepreciationRunDetail;
`workEffortId` on ProductionCostClose; `supplierPartyId` on Supplier360; `taxStatementId` on TaxStatementDetail;
`budgetId` (and `revisionSeqId`) on BudgetDetail; `assetId` on EquipmentDetail; `previewId` (with `draftId` on the
SettlementReviews and `previewKind` on PaymentDetail/Review) on the review routes. Carry `organizationPartyId` where
declared. Read each route's current parameters before constructing direct checks; shared record routes also accept
their native record keys.

### Custom modes, outputs and embedded surfaces

| Surface | Supporting inspection | Activities |
| --- | --- | --- |
| Shared document layouts | `AccountingDocuments.xml`, `AccountingPayments.xml`, `AccountingFinanceDetails.xml` (Customer360 and Supplier360 finance details), `AccountingCollections.xml` (Collections, Customer360 Activities/Credit, OrderDetail's credit hold); header, draft dialog, tabs, statuses, phone columns and selected-record actions | ACC-07–14, 18 |
| Organization, choices and reports | `AccountingParts.xml`, `AccountingReportParts.xml`, `AccountingReports.xml`; selection labels outside the current page, dependent choices, scope/date/dimension continuity | ACC-01–06, 27, 31 |
| Settlement review | `AccountingWorkbench.xml` and each side's SettlementReview; draft selection, fingerprint and operation identity through navigation/reload | ACC-09, 13 |
| Treasury reviews | PaymentDetail/Review and TransferReview; pending gateway outcome, confirmation, unchanged retry and applications | ACC-10, 17 |
| Wizards and long forms | Setup's five physical steps; staged imports, run details and close/depreciation reviews on their actual routes; do not invent child routes for design step names | ACC-02, 14–16, 21–22 |
| Issued documents | InvoicePrint/BillPrint, invoice batch output, StatementPrint, PaymentPrint (receipt/detail/check), captured emails and attachments | ACC-07–08, 10–11, 14 |
| Bank outputs | Run-file generation/download and return import; deposit slip; bank/stored-value screen print where offered | ACC-14, 16–17 |
| Record/report print | Authored `html-print` on Invoices, InvoiceDetail, Bills, BillDetail, ExpensePosting, PaymentRuns, PaymentRunDetail, PaymentDetail, Collections, Dunning, RecurringInvoices, BudgetDetail, TaxStatementDetail, Setup OpeningBalances/Readiness and StatementPrint; the generic print of JournalEntryDetail, PeriodCloseDetail, DepreciationRunDetail, ReconciliationDetail and FinancialAccountDetail (to verify at execution); report `html-print`, CSV/XLSX where offered | ACC-02, 04, 07, 10–11, 14, 16–22, 25–27 |
| Financial custom cells | Inline qvt/tui status, amount, comparison, findings and action sections; inspect authored twins rather than inferring parity from XML | Respective activities, ACC-32 |
| Chatter/files | Shared QVue and terminal helpers, authorized original/issued bytes, upload/read-only states and history | ACC-29 |
| Shell | Four quick creates; Finance records palette plus MantleInvoice/Payment/GlAccount/AcctgTrans types; `g j`, `g a`; Accounting Today (`HomeServices.get#TodayItems`); CreditHoldRelease, RecurringInvoiceFailed and ProductionCostReview topics | ACC-01, 04, 07, 10–11, 18, 20, 24 |
| Adjacent entry points | Insights Accounting reports and the `Accounting.DraftEntries`/`PostedEntries`/`BillsAwaitingApproval`/`BillsOnHold`/`CostClose` attention providers; Admin settings entries for Settings/Settings, Currencies, PaymentTerms and Tax/TaxAuthorities, and Admin Health's fix link to Settings/Setup | ACC-02, 05–06, 24–25, 27, 32 |

### Design-to-code reconciliation

| Design or historical item | Current review disposition |
| --- | --- |
| ProductionCostClose/CostingPolicies listed under impl-accounting §7 "Later" | Built by impl-manufacturing P15; include Home's "Production runs awaiting cost close" source, preview/post/return, later adjustment, effective policy and close blockers. Mantle's `ProductionCostingData` registers the `PccProductionWip` and `PccProductionCostClose` close checks that §7's P11 entry still calls later |
| Shared contexts described as Accounting-only or future | Neighboring apps now consume many of these screens. Inspect the current context and a relevant second consumer; do not restore old assumptions |
| Supplier360 as one shared screen with per-app tabs (impl-accounting §7, F135) | Not built: Accounting has its own `Payables/Supplier360` (Bills, Terms, FinanceDetails). Shared Supplier360's buying/catalog tabs and its contact invitation are Products/Purchasing features, not Accounting's |
| “All screens XML” | True for local files; shared Chatter/RecordFiles use QVue and terminal helpers. Inline render variants and shared inherited children remain in scope |
| Foreign-currency posting described as P20/future in older notes | Posting and rate proposals are built. Do not infer foreign-currency support for settlement, payment runs, transfers, landed cost, exposure or every report |
| AdvancedPeriodRun, Leases, RevenueRecognition, Intercompany, ElectronicInvoices | Unmounted future work; keep out of completion criteria and menus |
| Chargeback action / real hosted gateway / bank feeds / filing | Do not manufacture a working action from a design paragraph. Review built gateway/refund/return contracts and synthetic outcomes; external integrations and country packs are separate |
| Posted depreciation-run reversal, landed-cost/revaluation reversal, finished-statement reopen, bank-fee creation from a line and statement formats beyond BAI2/OFX/CSV (impl-accounting §7) | Historical deferrals require a current service/control check before a variant is scheduled; absence is a capability limit, not permission to implement it |
| Older reports, print and setup descriptions | Check actual output controls, conversion basis, known limitations and wizard confirmation. Do not treat “printed record” as a new period snapshot or regulatory form |
| AccountingImplementation's spec list (it omits AccountingProductionCostClose, AccountingReporting, AccountingFixedAssetsWalk and AccountingReportsWalk), its “No route fixtures” (AccountingSpecLib's `routeFixtures` feeds the acceptance sweep) and its nine demo users (it omits `finance.paymentar`) | Use current suite registrations and fixtures in §5; historical pass totals do not establish live coverage |

## 4. End-to-end activities

The §6 ledger holds status and evidence. Use visible controls and inspect intermediate states, confirmations,
persisted results and a second identity where relevant; a render, HTTP 200 or service-only mutation does not complete
an activity. Browser means Material light/dark; TUI means actual supported terminal operations; Standard means the
brief functional/output/fallback check. Record unattempted modes and recovery branches in §6. Actors are §2's
fixtures.

### ACC-01 — Start a finance workday in the right organization

- **Actor/start:** `finance.read` and each narrow `finance.*` user (one organization each); `finance.admin` or a
  prepared second agent relationship for the multi-organization picker; populated and empty organizations.
- **Objective/steps:** open Accounting → select organization → follow permitted Home cards and Your work →
  filtered list → record → Back; inspect the setup callout and findings, Approvals for its holders, Today, the
  finance palette and `g j`/`g a`;
  open/cancel/reopen each permitted quick create. Follow a main find through saved filters, paging, columns,
  supported views, reset and actual offered exports.
- **Expected:** current organization and basis are clear; cards and destination rows agree; read-only navigation
  stays useful; default routes and menu order are predictable; New never inherits a previously viewed record ID.
- **Recovery:** no organization, no matches, inaccessible recent record, missing period, one failed aggregate,
  multi-currency cash exclusions and changed active organization. Unavailable is not zero and unrelated cards load.
- **Screens/modes:** Home, section defaults, QuickCreate, shell and representative finds; browser/TUI/Standard,
  narrow/keyboard samples. Findings about individual records continue in their owning activities.

### ACC-02 — Establish and activate a new set of books

- **Actor/start:** `finance.admin` in a disposable unactivated organization (activating `BOSS_ACCT_NEWCO` consumes
  it; its in-setup run is Home's "Finish setting up" sample); `finance.read` as the Settings refusal counterpart.
- **Objective/steps:** Home/Settings → Setup/Basis → choose chart, base currency, fiscal/costing basis and opening day
  → OpeningBalances add/edit/import → OpenItems validate/import → Readiness follow Fix links → return → Activate
  review → activate → inspect opening entry and activated state. Leave and resume between steps.
- **Expected:** wizard controls save the intended step; totals and receivable/payable open items tie to the opening
  accounts; the same activation retry returns the recorded outcome once; record links retain the startup scope.
- **Recovery:** unbalanced/missing mappings, mixed valid/invalid CSV, duplicate import, stale run, navigation with an
  unsaved field, canceled activation and lost permission. Posted basis changes are refused. Record the impl-accounting
  §7 P19 limits (inventory/WIP/asset opening ties, no removal of a mistaken open item before activation, no separate
  finish confirmation) without inventing setup functionality.
- **Screens/modes:** all five Setup steps, Settings, Home and opening JournalEntryDetail; browser/TUI/Standard,
  keyboard and long-form/narrow samples. File upload delegation must be explicit in terminal.

### ACC-03 — Maintain a usable chart and fiscal structure

- **Actor/start:** `finance.gl` and `finance.admin` (which chart writes need ADMIN is to verify at execution);
  `finance.read` for chart reads, whose Periods request is refused (READ has no Period close grant); global
  accounts with separate organization assignments.
- **Objective/steps:** ChartOfAccounts → AccountDetail → inspect/edit permitted metadata and organization assignment,
  effective dates and required dimensions → follow transactions; Periods → create the fiscal hierarchy → inspect
  parent/child periods and links to close. Test both new and existing global accounts.
- **Expected:** account identity, classification, assignment and balance scope are distinct; global account access
  reveals no other organization's balances; period names, dates and hierarchy support the intended posting day.
- **Recovery:** duplicate/invalid account, incompatible assignment, overlapping or invalid fiscal dates, missing
  dimensions, inactive assignment, canceled edits and another organization's identifier. Preserve submitted inputs.
- **Screens/modes:** ChartOfAccounts, AccountDetail, Periods, TransactionEntries; browser/TUI/Standard, keyboard,
  two-row dialogs and mobile name/balance columns.

### ACC-04 — Draft, review, post and correct a journal

- **Actor/start:** `finance.gl` with `BOSS_ACCT_ENTRY`, `BOSS_ACCT_POSTED`, an unbalanced draft and an
  independent failed batch member; `finance.read`.
- **Objective/steps:** quick create/list → journal header and lines → preview → confirm posting → inspect posted
  entries, source/evidence and trial balance → permitted description correction with reason → linked reversal in an
  open period. Publish/instantiate a versioned template; review/post a batch and retry its failed member.
- **Expected:** debits/credits, currency, dimensions and posting date are intelligible; confirmation binds the shown
  preview; unchanged retry produces no duplicate transaction; posted amounts remain historical, with linked
  correction/reversal. Independent batch failures name the entry and leave successful entries visible.
- **Recovery:** missing mapping, imbalance, locked date, expired/stale preview, changed template/account/permission,
  canceled post/reversal and changed reuse of an operation key. A failed reversal leaves the original intact.
- **Screens/modes:** JournalEntries, JournalEntryDetail, TransactionEntries, JournalBatches, JournalTemplates,
  QuickCreate/NewEntry and relevant report/print links; browser/TUI/Standard with actual posted/reloaded headers.

### ACC-05 — Change finance defaults and verify their consumers

**Next pass.** In [Accounting preferences](../screen/Accounting/Settings/AccountingPreferences.xml) start with self-approval off. Compare a finance settings editor with a holder of ACCOUNTING_SELF_APPROVAL, which no finance bundle holds: `john.doe` (ADMIN, the only seeded holder) or a prepared grant. Verify who can enable the preference, reload and then restore it. Check the write-off tolerance survives saving another setting.

- **Actor/start:** `finance.admin` (Settings is ADMIN-only), `finance.ap` for Supplier360/Terms
  (`SUPPLIER_TERMS_EDIT`) and a narrow consumer; a separate organization and captured prior settings.
- **Objective/steps:** Settings → AccountingPreferences, PostingDefaults, PaymentTerms, PaymentMethods and
  DocumentSettings → change one effective default at a time → reload → create a consuming draft/output → restore.
  Inspect mapping readiness/fix links, clone preview/conflicts where offered, term portions/discounts, numbering,
  approved layouts, masked methods, allowed gateway bindings, the invoice payment gateway that pay links use and the
  audited self-approval setting (then one self-approved decision in ACC-11 or ACC-14).
- **Expected:** labels explain operational effect; checkbox values persist; inherited versus local settings are
  clear; the consumer uses the effective value; issued numbers/documents and posted basis are unchanged. Finance
  sees permitted gateway metadata, not secrets or executable configuration.
- **Recovery:** invalid accounts/percentages, stale clone/configuration, canceled apply, inactive gateway binding,
  posted-basis change refusal and long/localized edit values. Record settings that require a future consumer sample.
- **Screens/modes:** Settings and its six overview/configuration pages, Supplier360/Terms, consumer dialogs/output;
  browser/TUI/Standard, keyboard and long-form/narrow samples. Specialized policies continue in ACC-12/18/24/26.

### ACC-06 — Review exchange rates and explain converted postings

- **Actor/start:** `finance.admin` opens Currencies under Settings for the organization-scoped steps and the
  write refusal. `john.doe` supplies the instance-wide grant for direct rate entry, import and proposal acceptance.
  `finance.gl`/`finance.ar` post the converted journal or invoice and `finance.read` inspects the result.
- **Objective/steps:** Currencies → add/import rates → inspect valid/rejected rows → propose rates from a local copy
  of the ECB file (`get#EcbRates` with `sourceText`) → accept/reject selected proposals → create a supported
  foreign-currency invoice/journal → inspect source amount, stored rate/date and base posting → follow ledger/report
  drill.
- **Expected:** rate direction, effective date, source and currency precision are explicit; accepted proposals are
  distinct from unaccepted ones; display arithmetic reconciles to stored accounting amounts and original currency.
- **Recovery:** missing/zero/negative/duplicate rate, mixed-invalid import, stale proposal, canceled acceptance and
  provider unavailable. A changed later rate does not silently restate posted history. Record unsupported foreign
  workbench/run/transfer variants as limits and preserve their named refusal.
- **Screens/modes:** Currencies, AccountingPreferences, document/journal detail and Reports; browser/TUI/Standard,
  date-zone boundary and actual CSV/output checks. No live rate-provider dependency is required for the fixture.

### ACC-07 — Create, finalize and issue a customer invoice

- **Actor/start:** `finance.ar` (a sender on `BOSS_ACCOUNTING_MAIL`) and `finance.read`; `finance.approve` where
  invoice approval is required; `BOSS_ACCT_INVOICE` or a disposable draft, customer, terms and tax setup.
- **Objective/steps:** Invoices or quick create → draft header → add/edit two item rows and supporting references →
  review totals/due date → permitted approval/finalize → inspect ledger → preview/print/download → send to locally
  captured recipient → reopen the invoice and its issued evidence. Create a linked credit as a separate correction.
- **Expected:** customer/issuer, invoice identity, tax, currency, due/paid/remaining amounts and available next action
  agree across list, header, tabs and output; repeated issue/download uses the intended version and attachments.
- **Recovery:** invalid item/amount/recipient, missing tax/mapping, approval or date refusal, stale edit, canceled
  finalize/send/credit, missing output renderer and failed delivery. Sent evidence remains immutable while permitted
  ordinary supporting files remain editable. No broad role can substitute for the narrow AR evidence.
- **Screens/modes:** Invoices list/calendar, QuickCreate/NewInvoice, InvoiceDetail and all ten tabs, InvoicePrint;
  browser/TUI/Standard, keyboard/phone and multipage/long-name output samples.

### ACC-08 — Bill approved sources and issue a selected batch or statement

- **Actor/start:** `finance.ar` with `BOSS_ACCT_APPROVED_TIME` and source orders; a prepared Projects billing
  editor (`RECEIVABLE_EDIT` without reads) as counterpart. Leave `BOSS_ACCT_CLOSE_INVOICE` out of every batch.
- **Objective/steps:** BillingQueue → select eligible time/expenses → create invoice/bill → inspect source links and
  billed state; select invoices → InvoiceBatch → review action/recipients → process → inspect each outcome and
  downloaded CSV/PDF; Statements (or Customer360's Customer statement) → customer/as-of/currency options →
  preview → local send/output.
- **Expected:** the source is billed once within the operator's access; batch selection and source versions survive
  review; failures name the invoice/recipient without losing independent successes; statement balance and currency
  match its open items. Output scope is the explicit selection, not an inherited page selection.
- **Recovery:** already-billed/changed source, unauthorized project/worker, one invalid recipient, stale batch,
  canceled action, empty statement, unavailable PDF and retry after partial completion. Check output pagination and
  fixed filters rather than equating a successful download with complete records.
- **Screens/modes:** BillingQueue, Records/OrderDetail, InvoiceBatch, Statements, StatementPrint and resulting detail;
  browser/TUI/Standard, selection/keyboard and actual captured documents.

### ACC-09 — Apply a receipt and credit to customer open items

- **Actor/start:** `finance.ar`; `finance.treasury` (granted ReceivablesWorkbench) or `finance.paymentar` only where
  the chosen action needs payment authority; `BOSS_ACCT_STL_*` receipts, credit and invoices.
- **Objective/steps:** ReceivablesWorkbench → choose customer/currency/date → select source and target rows → edit
  allocations → SettlementReview → Back to selection → reload/resume the draft → confirm → follow applications,
  remaining amounts and ledger → repeat the same confirmed review without another allocation.
- **Expected:** selected identities and totals survive paging and navigation; partial receipt, credit, discount and
  any permitted write-off have understandable effects; retained `previewId`, fingerprint and operation key describe
  the exact confirmed work, and result links return to the right customer.
- **Recovery:** over-allocation, changed outstanding amount, expired/foreign preview, changed permission/lock/date,
  canceled confirmation and changed-input retry. The reviewed application set is atomic; no hidden partial settlement.
- **Screens/modes:** ReceivablesWorkbench, SettlementReview, InvoiceDetail/Payments, PaymentDetail/Applications and
  Customer360/Money; browser/TUI/Standard with a real failed-edit/reload/recovery sequence.

### ACC-10 — Record a payment and resolve its gateway or refund outcome

- **Actor/start:** `finance.treasury`; `finance.ar` as the read-only payment counterpart (`PAYMENT_VIEW`);
  `BOSS_ACCT_PAY_*` and `BOSS_ACCT_REFUND_*`, a disposable manual receipt and test-gateway approved/declined/pending
  cases.
- **Objective/steps:** Payments/quick create → save draft and evidence → review validation/delivery/state action →
  confirm → inspect applications and ledger. Separately authorize/capture through the test gateway, inspect
  GatewayTransactions, and review a manual or gateway refund with its linked original and result. Inspect receipt,
  detail and authorized check outputs.
- **Expected:** manual versus gateway actions and refund availability are clear; durable reviews survive reload;
  unknown provider outcome stays pending for reconciliation; confirmed retries return the same payment/result and
  immutable issued bytes. Refund and unapplication reveal their effects on the invoice and ledger.
- **Recovery:** declined/unknown response, stale method/evidence, expired/foreign review, changed-input retry,
  cancel, excess refund and missing permission. No arbitrary second charge to discover an uncertain first outcome.
- **Screens/modes:** Payments, QuickCreate/NewPayment, PaymentDetail's seven visible tabs and hidden Review,
  GatewayTransactions, PaymentPrint; browser/TUI/Standard and actual masked/downloaded evidence.

### ACC-11 — Intake a supplier bill and resolve its hold and approval

**Next pass.** With a disposable bill, trace the difference between enabling the organization preference and having approval authority for this bill. Compare the preparer with an independent approver. Record the actor, hold and approval state after reload.

- **Actor/start:** `finance.ap`; `finance.match` as reader; `finance.approve` releases holds and approves;
  `finance.admin` as the same-user release refusal; `BOSS_ACCT_BILL_REVIEW`, a prepared held bill (keep
  `BOSS_ACCT_BILL_HELD` for ACC-13/14/21), an approved order with accepted receipt and an expense bill.
- **Objective/steps:** Bills upload/create or order/receipt billing → inspect bill identity, lines, source and file →
  place hold → request release → follow Approvals → independent release → request/decide approval → inspect posting
  and payment eligibility. Review ExpensePosting and Supplier360 bills/terms/finance details as related variants.
- **Expected:** duplicate supplier references and intake status are understandable; a held bill cannot become payable
  by a different route; the placer cannot release their own hold; bill print names the supplier as issuer, and shared
  invoice tabs preserve the payable direction. Approval notification returns to the authoritative bill.
- **Recovery:** malformed/duplicate upload, another supplier's source, changed receipt, rejection, canceled hold or
  approval, missing mapping, same-user release and partial bulk hold/expense outcomes. Retain inputs and original file.
- **Screens/modes:** Bills, QuickCreate/NewBill, BillDetail with mounted tabs/Holds, BillPrint, ExpensePosting,
  Supplier360 and Approvals/Notifications; browser/TUI/Standard, two-row dialog and phone/output samples.

### ACC-12 — Match a bill to its order and accepted receipts

- **Actor/start:** `finance.ap` or `finance.match`, `finance.approve` for the hold release, `finance.read`,
  `finance.admin` for MatchPolicies; `BOSS_ACCT_PO_MATCH` with `BOSS_ACCT_BILL_MATCH` and `_PRICE`.
- **Objective/steps:** BillDetail/Match → inspect order/receipt candidates → enter quantities → evaluate → apply →
  inspect evidence and exceptions/hold → resolve with the authorized actor → re-evaluate/unapply where offered.
  Inspect effective MatchPolicies and a LegacyMatches preview/apply with ambiguous and unsupported lines.
- **Expected:** ordered/received/accepted/billed quantities, units and tolerances are readable; applying evidence is
  distinct from releasing a hold; source changes make review stale; legacy backfill names independent bill outcomes.
- **Recovery:** overmatch, price variance, wrong supplier/order, changed acceptance, stale selection, canceled apply,
  ambiguous legacy evidence and revoked match permission. Record any currently unsupported tax/service/return-credit
  rule without expanding it as part of UI review.
- **Screens/modes:** Shared InvoiceMatch through BillDetail, Holds, LegacyMatches, MatchPolicies and source links;
  browser/TUI/Standard, keyboard/phone sequential-list behavior. The Purchasing/Bills mount on a Retail bill
  (`purchasing.buymatch`, WH-12's receipt) is PUR-22's and is the second consumer of a shared fix.

### ACC-13 — Apply supplier advances and credits to open bills

- **Actor/start:** `finance.ap` or `finance.treasury` (both reach PayablesWorkbench), with the supplier advance, a
  credit, `BOSS_ACCT_BILL_WORKBENCH` and a held bill.
- **Objective/steps:** Supplier360 → PayablesWorkbench → choose supplier/currency/date → select credits/payments and
  bills → enter allocations → SettlementReview → back/reload → confirm → inspect applications and bill balances.
- **Expected:** payable direction is retained through the shared workbench; discounts, due schedules and hold reasons
  remain visible; supplier advances and credits are not confused with a new disbursement; unchanged retry is stable.
- **Recovery:** held/ineligible bill, stale due amount, over-allocation, unsupported currency combination, another
  supplier's review, canceled confirmation and missing permission. Preserve draft selections after correction.
- **Screens/modes:** PayablesWorkbench, SettlementReview, Supplier360/Bills, BillDetail/Payments and payment result;
  browser/TUI/Standard. Compare the shared layout with ACC-09 without repeating its complete role matrix.

### ACC-14 — Propose, approve and execute a supplier payment run

**Next pass.** Prepare a small disposable payment run. With the policy from ACC-05 recorded, compare the preparer’s approval controls with an independent approver’s. Use the same run state for both observations.

- **Actor/start:** `finance.ap` proposes → `finance.approve` approves → `finance.treasury` executes; `finance.admin`
  approving its own run is the self-approval refusal; `BOSS_ACCT_BILL_DUE`, `_DISCOUNT`, `_RUN`, a held and an
  excluded bill; banks `BOSS_ACCT_RUN_BANK` and `BOSS_ACCT_SUPPLIER_BANK`.
- **Objective/steps:** PaymentRuns → new run → inspect included/excluded bills → leave out/put back → refresh selection
  → request approval → Approvals handoff → approve → execute → inspect per-supplier payments → resume an interrupted
  execution using its existing identity → download a synthetic NACHA/Positive Pay file → import a local return file.
- **Expected:** selection and approval refer to the same source version; bank/date/discount basis is clear; held or
  changed bills are explained; independent supplier failures do not duplicate successes; file download is distinct
  from submission to a bank, and returned/rejected items retain links and a useful next action.
- **Recovery:** stale selection/bank details, self-approval refusal, revoked execution permission, cancel before
  execution, invalid return rows, unknown/partial outcome and same-run retry. Inspect actual file records and totals.
- **Screens/modes:** PaymentRuns, PaymentRunDetail, Approvals/Notifications, Bills and resulting PaymentDetail;
  browser/TUI/Standard, dense-list/phone and visible resume/retry variants.

### ACC-15 — Import bank statements and apply explainable matching rules

- **Actor/start:** `finance.treasury` and `finance.read`; `BOSS_ACCT_BANK`, rule `BOSS_ACCT_RULE_CUSTOMER` and
  synthetic CSV/BAI2/OFX files.
- **Objective/steps:** BankAccounts → StatementImport → choose account and source → review new/duplicate/rejected
  rows → commit → inspect imported bank lines → repeat source → BankRules create/test/end → UnmatchedTransactions
  apply rules → inspect suggestions and exact/unambiguous automatic matches.
- **Expected:** account, date, debit/credit and file identity stay visible; duplicates do not create lines; each bad
  row has a reason; suggestions do not masquerade as reconciled facts; failed independent rows leave valid work usable.
- **Recovery:** malformed file/encoding/amount/date, mixed rows, duplicate IDs, wrong account, stale source, canceled
  import, ambiguous rule and lost bank authority. Correct failed input and retry without reimporting successes.
- **Screens/modes:** BankAccounts, BankAccountDetail, StatementImport, BankRules, UnmatchedTransactions;
  browser/TUI/Standard, keyboard and explicit terminal upload/paste boundary.

### ACC-16 — Reconcile a bank statement to zero difference

- **Actor/start:** `finance.treasury` with imported lines, `BOSS_ACCT_BANK_RCPT1`–`3`, an unmatched line and a
  draft statement session; leave the `BOSS_ACCT_CLOSE_BANK` line for ACC-21.
- **Objective/steps:** Reconciliations → create/open statement → inspect opening/closing balance and date range →
  match, clear, unclear or exclude individual rows with reasons → clear selected → review difference → finish →
  reload completed session and print. From BankAccountDetail prepare an eligible receipt deposit and inspect its slip.
- **Expected:** matched, cleared, excluded and still-open states are distinct; bank and payment identities remain
  paired; zero difference is a prerequisite to finish; completed results and deposit records survive reload.
- **Recovery:** nonzero difference, out-of-range/foreign line, conflicting match, stale session, canceled finish,
  receipt already deposited and lost permission. A finished-statement reopen or bank-fee creation is a separate
  capability check, not an assumed available recovery action.
- **Screens/modes:** BankAccountDetail, Reconciliations, ReconciliationDetail, UnmatchedTransactions and deposit/output
  controls; browser/TUI/Standard, keyboard and phone sequential lists with visible balances/actions.

### ACC-17 — Transfer cash and maintain a stored-value account

- **Actor/start:** `finance.treasury` and `finance.read`; two organization-owned payment methods, a fee
  counterparty and a permitted stored-value account.
- **Objective/steps:** Payments → internal transfer → TransferReview → inspect both legs and fee → cancel/review/
  confirm → reload result and linked payments. FinancialAccounts → FinancialAccountDetail → deposit, withdraw or
  adjust value through the offered controls → inspect resulting movements, balance and print.
- **Expected:** from/to method, currency, fee recipient and posting date are explicit; a transfer's two legs and fee
  succeed atomically and repeat returns the same result. Stored-value movements have their own clear purpose and
  authority; they are not presented as the same operation as a bank transfer.
- **Recovery:** invalid amount, same/foreign/inactive method, changed method revision, unsupported currency,
  expired review, canceled transfer, denied movement and failed posting. Preserve known data and named refusal.
- **Screens/modes:** Payments, TransferReview, PaymentDetail/PaymentPrint, FinancialAccounts/FinancialAccountDetail;
  browser/TUI/Standard, masked-field and actual output checks. Do not invent deferred stored-value transfer/reversal.

### ACC-18 — Work an overdue customer and resolve a credit hold

- **Actor/start:** `finance.ar` collects (it cannot open Approvals); `finance.approve` releases the credit hold;
  `finance.admin` for CollectionPolicies; `finance.read`; `BOSS_ACCT_AR_OVERDUE`, `_DISPUTED` and `BOSS_ACCT_SO_HELD`.
- **Objective/steps:** Home/Collections → prioritize customer → Customer360/Money and Activities → record contact,
  disputed invoices, next action and promise → reload → follow Today → Credit inspect exposure/policy → request or
  perform permitted hold release → OrderDetail → verify reason and order eligibility; inspect CollectionPolicies.
- **Expected:** the work list and customer totals use the same scope/date; promise is distinct from a payment;
  collector and due follow-up persist; credit limit, exposure, hold and release reason are understandable; approval
  returns to the order/customer without broadening the caller's read access.
- **Recovery:** invalid promise/date, stale exposure, wrong customer/order, canceled release, insufficient credit
  authority and unavailable aggregate. Unsupported cross-currency exposure or promise-to-invoice matching remains
  explicit rather than shown as a completed calculation.
- **Screens/modes:** Collections, Customer360/Contact/Money/Activities/Credit, CollectionPolicies, Approvals and
  Records/OrderDetail; browser/TUI/Standard, keyboard and long-note/phone samples.

### ACC-19 — Review reminders and resolve an uncertain send

- **Actor/start:** `finance.ar` with permitted recipients, disputed/ineligible invoices and captured local mail.
- **Objective/steps:** Dunning → new reminder run → inspect level, invoices, amounts and excluded reasons → review
  recipients → send → inspect per-notice outcome and captured content → reopen same run → resolve a deliberately
  uncertain notice as sent/failed with reason through the offered Settle action.
- **Expected:** preview and send use the same organization, policy and recipient scope; already-sent notices are
  not sent again; unknown outcome is visible and requires a deliberate resolution. One notice's failure does not
  misreport the whole run or hide successfully issued reminders.
- **Recovery:** missing recipient/template, ineligible or changed invoice, canceled send, failed local delivery,
  uncertain delivery and revoked AR authority. Do not claim a printable letter or fees/interest workflow if absent.
- **Screens/modes:** Dunning, CollectionPolicies, resulting invoice/customer and notification links;
  browser/TUI/Standard, actual captured message/recipient and resume/retry evidence.

### ACC-20 — Generate a recurring invoice without duplicate billing

- **Actor/start:** `finance.ar` (RecurringInvoices also accepts `PAYABLE_EDIT`); `BOSS_ACCT_RENT_TEMPLATE` and
  monitored recurring-order examples.
- **Objective/steps:** RecurringInvoices → create invoice-only schedule → inspect next-period preview → Make draft
  now → inspect source/period and draft invoice → repeat/resume → pause/resume/end a separate disposable schedule;
  inspect recurring orders' last copy and job result without executing an unrelated scheduler.
- **Expected:** invoice schedule and recurring sales order are distinguishable; displayed dates and generated period
  agree; retry does not duplicate a period; draft generation does not imply automatic send or a gateway charge.
- **Recovery:** missing/changed template, invalid cadence, already-generated period, failed period, canceled end and
  no authority. Named failures link to correction and the same schedule can resume where supported.
- **Screens/modes:** RecurringInvoices, InvoiceDetail, Today/RecurringInvoiceFailed return; browser/TUI/Standard and
  date-zone boundary samples. AP's entry to recurring bills under Payables is later (impl-accounting §7); record it,
  do not assume a Payables route.

### ACC-21 — Resolve close blockers and protect a closed period

**Next pass.** Revisit ACC-UI-041 on a closed disposable period. Open More by keyboard and inspect the accessible action list for Reopen period. Record focus, number of operable entries and whether Enter opens the expected confirmation; cancel it.

- **Actor/start:** `finance.gl` investigates and resolves, `finance.approve` closes (`FISCAL_CLOSE`),
  `finance.admin` sets locks and exceptions and reopens (the only `FISCAL_REOPEN` holder); `BOSS_ACCT_CLOSE_PERIOD`
  with its draft-invoice and bank-line blockers plus prepared valuation and production blockers.
- **Objective/steps:** Periods → PeriodCloseDetail → inspect checklist/evidence → follow each selected Fix link →
  resolve (the draft invoice and bank line here; valuation and production as observed in ACC-23/24) → return/rerun
  → inspect TrialBalance/InvoiceReconciliation/PeriodRuns → confirm close → reload history/print → inspect
  authorized reopen. Separately configure a typed soft lock and bounded exception, and demonstrate a hard-lock
  refusal on a disposable journal.
- **Expected:** blocker counts and resolving records agree; only authorized links appear; period/date scope survives
  navigation; close/exception/reopen records identify actor/reason. Closed summaries and live open-period amounts are
  explained. Each registered check reports: AccountingCloseData's eleven, ValuationData's receipt cost basis and
  valuation tie-out, and ProductionCostingData's production WIP and cost close.
- **Recovery:** unresolved/new blocker, failed independent check, stale run, expired exception, wrong lock scope,
  canceled close/reopen and post on locked date. A failed close must not falsely mark a period closed.
- **Screens/modes:** Periods, PeriodCloseDetail, PeriodLocks, PeriodRuns, report and resolving record routes;
  browser/TUI/Standard. Advanced FX/deferral runs and absent reversal variants stay outside completion criteria.

### ACC-22 — Capitalize an asset and post a depreciation run

- **Actor/start:** `finance.admin` for AssetClasses and cost repair; `finance.gl` for capitalize, adjust, dispose,
  reverse and depreciation runs (all GL post); `finance.read`; `BOSS_ACCT_FA_FORKLIFT`, `_VAN`, `_PRINTER` and a
  disposed asset. Run this before ACC-21 closes last month.
- **Objective/steps:** AssetClasses → effective defaults → FixedAssets → EquipmentDetail → capitalize → inspect book,
  receipts/accounts and events → adjust/dispose or reverse an eligible latest book event on separate fixtures;
  DepreciationRunDetail → month/class/asset selection → preview → inspect per-asset amounts/failures → post → reload
  result and ledger/print; follow the run from PeriodRuns.
- **Expected:** acquisition cost, accumulated depreciation and net book reconcile; asset identity/location remain
  visible; failed independent assets are named; the same run is not posted twice and the book retains its history.
- **Recovery:** missing cost/method/account, stale class/book/run, closed date, invalid disposal/adjustment, canceled
  post and denied repair. Distinguish reversing a book event from the still-deferred posted depreciation-run reversal.
- **Screens/modes:** FixedAssets, AssetClasses, shared EquipmentDetail, DepreciationRunDetail and PeriodRuns;
  browser/TUI/Standard, long asset names, two-row actions and relevant second-consumer context.

### ACC-23 — Explain inventory value and allocate a landed charge

- **Actor/start:** `finance.gl`, `finance.read` and `finance.admin` (Repair product cost); `BOSS_ACCT_SUPPLY` at
  `BOSS_ACCT_WH` with on-hand/issued portions and `BOSS_ACCT_BILL_FREIGHT`; an approved standard cost for a
  `BOSS_ACCT_ORG` product must be prepared (Products' revaluation ran in Services as `catalog.cost.gl`).
- **Objective/steps:** InventoryValuation → organization/facility/product/day → compare stock, inventory/WIP accounts,
  exceptions and source movements → Product360 financial context → BillDetail/More → LandedCosts select charge and
  receipts → preview allocation basis/on-hand/issued split → confirm → inspect cost/ledger once. Separately preview,
  cancel and, in an authorized disposable execution, post standard revaluation; inspect privileged repair boundaries.
- **Expected:** quantity and valuation effects are distinct; receipt allocations sum to the charge; source documents,
  mappings and dates explain differences; standard approval alone never posts GL. Revaluation/repair authority is
  checked at the server, including requests from another app mount.
- **Recovery:** missing basis/standard, foreign receipt, stale stock or policy, locked date, cancel, same-key retry,
  denied repair and incomplete historical value. Absent landed/revaluation reversals are recorded as limits.
- **Screens/modes:** InventoryValuation, Records/Product360, LandedCosts, BillDetail and StockTransactions;
  browser/TUI/Standard, actual CSV/print where offered and Products/Warehouse shared-fix counterpart.

### ACC-24 — Review production costs and close or return the work order

- **Actor/start:** the prepared `retail.finance.approve` (posts and returns), `retail.finance.gl` (previews only),
  `retail.finance.admin` (CostingPolicies) and `retail.finance.read` (§2). A completed Retail run whose review MFG-27
  requested (in a shared runtime) or one prepared as AccountingProductionCostClose does, and a closed run with a later
  adjustment; Manufacturing's fixture specs run as focused acceptance runs (§5). MFG-28 owns the Manufacturing Cost
  close tab and closes a different run.
- **Objective/steps:** Home/notification/queue → ProductionCostClose → inspect source events, components, overhead,
  scrap, co-product allocation, variance and proposed ledger → the poster returns it to production with a note →
  inspect the corrected review → confirm cost close → verify allocations, ledger and closed work order. Inspect a
  later adjustment and dated CostingPolicies without rewriting the prior applied policy.
- **Expected:** operational completion, financial review and cost close are distinct; preview/post roles differ;
  the shown fingerprint binds all cost inputs; post balances and closes once, while an adjustment preserves history.
- **Recovery:** missing inputs/mappings, stale source/policy, open WIP, wrong organization, canceled post/return,
  retry and GL-only post refusal. Queue/read failures must not appear as “no work”.
- **Screens/modes:** Inventory/ProductionCostClose, Settings/CostingPolicies, Home and PeriodCloseDetail;
  browser/TUI/Standard. The Manufacturing mount (`Manufacturing/WorkOrders/WorkOrderDetail/ProductionCostClose`) is
  MFG-28's and the second consumer of a shared fix. Prepare operational facts as fixtures; this is not another
  production execution review.

### ACC-25 — Maintain tax inputs and inspect a retained statement

**Next pass.** Revisit ACC-UI-028 in the actual terminal with a 1099 preparation batch containing a failed vendor. At 120 columns, compare the footer and Messages history for duplicate counts and the complete vendor/reason. Retain the width and observed text.

- **Actor/start:** `finance.tax`; `finance.admin` for configuration that needs it; `finance.ar` finalizes the
  consuming invoice (it has no Tax access); `BOSS_ACCT_UT_TAX`, `BOSS_ACCT_TAXED`, `BOSS_ACCT_1099_VENDOR` (with a
  TIN) and `_NOTIN` (without).
- **Objective/steps:** TaxAuthorities/TaxRates → inspect nexus/registration/account → version rate → simulate sale →
  finalize a consuming invoice → TaxStatements → prepare sales-tax or 1099 statement → inspect detail/source lines
  and validation → confirm export → inspect actual local output and retained state.
- **Expected:** effective dates and jurisdiction are clear; invoice tax ties to the selected source lines; masked
  identifiers stay masked in ordinary views. Export identifies its sensitive contents and records exporter/time;
  it is a state-changing operation, not an ordinary list download.
- **Recovery:** missing registration/account/taxpayer number, invalid/stale rate, foreign statement, canceled export,
  delete of retained statement and missing permission. Record limitations on credits/returns and jurisdiction packs;
  do not label a preview or generic CSV as a completed statutory filing.
- **Screens/modes:** four Tax screens, AccountingPreferences, InvoiceDetail and output;
  browser/TUI/Standard, dated-rate boundary, phone validation and exact exported bytes.

### ACC-26 — Revise a budget and explain commitment versus actual

- **Actor/start:** `finance.gl` edits (`BUDGET_EDIT`); `finance.approve` approves and overrides (it holds both; to
  separate the two, prepare a single-grant user); `finance.read`; `BOSS_ACCT_BUDGET`, `BOSS_ACCT_PO_BUDGET`,
  `BOSS_ACCT_BILL_OVER` and a draft budget.
- **Objective/steps:** Budgets → BudgetDetail → edit draft account/period amounts and parties → approve budget →
  change approved amounts with a revision reason → inspect the retained revision/PDF → BudgetControls → inspect a
  permitted source's commitment → warning/stop → BudgetOverride notice in Approvals → override → convert/release
  through the owning source action → BudgetVariance drill and invoice Budget tab.
- **Expected:** draft budget, approved amounts and retained revisions are distinct; saving approved amounts creates
  their revision directly, without an invented second approval step. Actual, committed and available amounts
  reconcile; override records authority/reason; historical revision output remains stable; source links preserve
  organization and period.
- **Recovery:** unbalanced/invalid allocation where constrained, stale approval, duplicate commitment, canceled
  override, unsupported dimension and denied source. Which Purchasing callers of the budget check exist is to verify
  at execution (impl-accounting §7 P15 lists them as later); inspect what exists without expanding its workflow, and
  record overlapping budgets (F315) rather than choosing one silently.
- **Screens/modes:** Budgets, BudgetDetail, BudgetControls, BudgetVariance, invoice/bill Budget tabs and bounded
  Purchasing/Projects handoff; browser/TUI/Standard with row/period editing and retained PDF bytes.

### ACC-27 — Explain a financial result from report to source

- **Actor/start:** `finance.read` and `finance.gl`; `finance.ar` (no Reports grant) as the refusal; known postings,
  open/closed periods, zero values, comparison period and incomplete-data fixture.
- **Objective/steps:** Reports catalog → choose organization/date/period/currency/dimensions/comparison → read result
  → drill account/month/party/product/source → inspect record → Back with options intact → export and print. Cover
  TrialBalance, GeneralLedger, PartnerLedger, BalanceSheet, IncomeStatement, CashFlow, RetainedEarnings,
  FinancialRatios, AccountBalance, PostedSummary and SalesAnalysis, each with the question it answers. Aging,
  InvoiceReconciliation, StockTransactions and BudgetVariance are exercised in ACC-18, 21, 23 and 26; here only
  their catalog entry is checked.
- **Expected:** totals tie to controlled fixtures, conversions and as-of basis are named, comparisons use matching
  scope, zero denominators say unavailable, and restricted sources do not leak through drills or bytes. Exported
  rows reflect the advertised full/filtered scope and do not silently stop at a visible page.
- **Recovery:** empty/no-match result, absent period/rate, failed source, restricted drill, invalid comparison,
  changed organization and unavailable PDF. Incomplete reports name their limitations instead of asserting a full tie.
- **Screens/modes:** the catalog and the eleven reports above plus output/drill destinations; browser/TUI/Standard,
  narrow, keyboard and multipage output. This is planned manual coverage, not a new regression render sweep.

### ACC-28 — Follow operational evidence and settle a return

- **Actor/start:** `finance.ar` settles, `finance.approve` approves a receiptless credit (`RETURN_CREDIT_APPROVE`),
  `finance.read`; `BOSS_ACCT_RETURN` on `BOSS_ACCT_SO_RETURN` (`BOSS_ACCT_ORG` settles returns separately), an
  owned shipment and product. Settlement in Customer Service's context is CS-22's (`customerservice.returnsar`), a
  supplier return's credit PUR-24's (`retail.finance.ap`), and Warehouse's read-only settlement view WH-26's.
- **Objective/steps:** source invoice/bill → OrderDetail/ShipmentDetail → inspect lines, accepted receipts, invoice
  and hold links → return to finance; ReturnDetail → inspect authorized/received/accepted/rejected/eligible quantity
  → preview settlement → confirm received portion → inspect linked credit and refund handoff. Separately inspect
  receiptless-credit review and source-linked paid-access effects where the existing contract applies.
- **Expected:** record keys, counterparties, quantities and financial effects agree; settle is distinct from physical
  receipt, authorization and refund; retries do not duplicate credits. Operational writes remain in their owning app.
- **Recovery:** wrong-side/foreign return, insufficient receipt, changed eligibility, canceled settlement, missing
  approval and stale source. Missing return-list entry or manual-response/fee feature is a navigation/capability note,
  not a reason to add a new workflow.
- **Screens/modes:** Records/OrderDetail/ShipmentDetail/ReturnDetail/Product360, Customer360, invoice/bill tabs;
  browser/TUI/Standard. The Warehouse, Purchasing, Customer Service and Commerce ReturnDetail consumers are second
  consumers of a shared fix, not part of this activity.

### ACC-29 — Keep evidence and discussion attached to the right record

- **Actor/start:** the record's editor (`finance.ar`, `finance.ap`, `finance.treasury` or `finance.gl`),
  `finance.read` and `catalog.reader` or a Services user without the record; ordinary supporting file
  (`BOSS_ACCT_AR_SUPPORT`, `BOSS_ACCT_PAY_EVIDENCE`) plus immutable issued invoice/payment evidence.
- **Objective/steps:** record Files/Conversation/History → upload ordinary evidence → inspect/download its exact bytes
  → add/edit/reply/follow Chatter where offered → return from notification → inspect record history. Compare source
  versions, sent invoice attachments and treasury-only issued checks through their actual download links.
- **Expected:** record and audience identity remain visible; issued evidence is retained and immutable while ordinary
  allowed evidence can version; file counts are filtered before paging/limits; unauthorized filenames, drive paths,
  costs and private metadata are absent from answers and known-key download attempts.
- **Recovery:** wrong file/record, failed independent upload, deleted attachment, stale edit, canceled action,
  expired permission and late reply after switching records. Draft recovery belongs to the selected record.
- **Screens/modes:** invoice/bill/payment tabs, journal evidence, customer/supplier finance files, root Chatter and
  RecordFiles plus terminal helpers; browser/TUI/Standard. State explicit terminal browser delegation for unsupported
  upload/edit controls; readback alone does not prove editing.

### ACC-30 — Hand an invoice or purchase order to its external contact

- **Actor/start:** the prepared `retail.finance.ar` and `retail.finance.ap` (§2; `send#Invoice` and
  `create#AccessCapability` check `RECEIVABLE_EDIT`/`PAYABLE_EDIT` in the record's organization, and the published
  site `ZIZI_PORTAL` on `portal.zizi.localhost` targets `ORG_ZIZI_RETAIL`), or a disposable Billing/Supplier site for
  `BOSS_ACCT_ORG`; PASS contacts `joedist.payer` (invoice "Portal demo distributor replenishment" to JoeDist) and
  `ziddleman.billing` (order "Portal demo shelving restock" from ZiddlemanInc), both with generated IDs, not the
  `ZIZI_PORTAL_INVOICE`/`_PO` that AccountingImplementation names; captured mail and test gateway `ZIZI_PORTAL_HOSTED`.
- **Objective/steps:** send an issued invoice (`send#Invoice` mails the pay link) → external Billing/InvoicePay →
  test-gateway outcome → Accounting invoice/payment; Records/OrderDetail of an approved purchase order → Supplier
  bill link (shown once) → Supplier/BillUpload → Bills intake, file and source order. Use newly issued links; the
  demo tokens in AccountingImplementation are fixtures, not evidence of issuance.
- **Expected:** external access needs its own relationship/capability, not a BOSS group; payer/upload may reach only
  the named records; internal balances/intake reflect the same outcome; token/recipient details stay out of evidence
  committed to the repository.
- **Recovery:** expired/revoked/wrong-party token, unavailable site/gateway, duplicate submission, declined/pending
  payment and invalid file. Missing published host/runtime is a blocked handoff, not a failed Accounting screen.
- **Screens/modes:** Accounting InvoiceDetail/Records/OrderDetail/Bills and PASS Billing/InvoicePay/Supplier/BillUpload;
  browser at desktop/390px. PASS has no implied TUI requirement; review only this handoff, not its whole public suite.

### ACC-31 — Reconcile permission, organization and context boundaries

- **Actor/start:** each narrow `finance.*` holder/non-holder pair, `catalog.reader`, `ORG_ZIZI_SERVICES` records,
  launcher-less finance holders (`purchasing.buymatch`, `catalog.cost.gl`), the same record
  after grant revocation, `finance.paymentar` as the composed actor and `finance.admin` with active scope narrowed.
- **Objective/steps:** pair successful/otherwise-valid refused reads and writes across direct routes, transition
  calls, choices and selected-value labels, palette/search counts, report drills, Chatter/files, print/export and
  known review/output keys. Probe inherited excluded children and forged `appRoot`; verify a legitimate owning-app
  counterpart. Change one grant or active organization after loading a review, then restore it.
- **Expected:** server permissions protect the operation even when artifact authorization alone is bypassed;
  edit-only neighboring grants do not create financial read access; a view grant does not create approval/post
  authority; denied values and identities are absent, not replaced with revealing counts or zeros.
- **Recovery:** authorization loss keeps recoverable draft state without committing; restoration permits a fresh
  authorized review. A refusal must name the intended rule/reason or be paired with the same valid successful payload;
  validation errors do not count as permission evidence.
- **Screens/modes:** mapped routes/helpers/outputs and shared-context exclusions throughout; browser plus focused
  server-response support, actual TUI/Standard representatives. This is not a new users × routes × modes test matrix.

### ACC-32 — Preserve cross-app continuity and reconcile remaining modes

- **Actor/start:** `finance.read` or a narrow operator and an explicit neighbouring holder (`catalog.cost.gl`,
  `manufacturing.costclose`, `purchasing.buymatch`, `insights.finance`), with scoped records and the remaining
  mode/recovery gaps from earlier activities.
- **Objective/steps:** enter from Insights report/attention or Admin settings → retain organization/filter context →
  complete the permitted finance step → return with one Back; inspect Products standard → valuation, Manufacturing
  cost review → finance, Purchasing match/budget → AP, Projects billing → invoice and Warehouse facts → source ledger
  using the receipts from their owning activities. Revisit changed shared surfaces in a second consumer.
- **Expected:** links choose the current mount and preserve record context; unavailable adjacent apps explain limits;
  shell/tray navigation works in terminal; light/dark, phone, keyboard, Standard and output gaps are explicitly
  reconciled rather than inherited from a browser or service pass.
- **Recovery:** cold cross-app navigation, missing launcher despite a valid business permission, deleted/inaccessible
  linked record, stale asynchronous response, failed provider and interrupted confirmation.
- **Screens/modes:** shared mounts, shell providers, report/settings entries and outstanding variants; actual browser/
  TUI/Standard as applicable. Record unsupported/tool-blocked variants without claiming their outcomes.

Handoffs with the four companion reviews; each side is exercised once, by the activity named, and the other review
only opens it as far as the handoff:

| Handoff | Counterpart side (review) | Accounting side |
| --- | --- | --- |
| Production cost review and close (`ProductionCostReview` notice; Shared ProductionCostClose) | Manufacturing MFG-27 requests (`manufacturing.cost`); MFG-28 previews, posts or returns on the Cost close tab | ACC-24: Inventory/ProductionCostClose queue with the prepared Retail finance identities |
| Bill match and hold release (Shared InvoiceMatch) | Purchasing PUR-22 on a Retail bill (`purchasing.buymatch`, `retail.finance.ap`/`.approve`), over WH-12's receipt | ACC-11/12 on `BOSS_ACCT_ORG` bills (`finance.*`) |
| Budget commitment | Purchasing PUR-12 | ACC-26 on `BOSS_ACCT_BUDGET` |
| Landed charge (Allocate to receipts) | Purchasing PUR-22, link only | ACC-23 |
| Inventory value (Shared InventoryValuation) | Warehouse WH-32: Warehouse mount, no revaluation or repair | ACC-23: Accounting mount, revaluation and landed cost |
| Return settlement (`settle#Return`) | Customer Service CS-22 (`customerservice.returnsar`); Warehouse WH-26's read-only view; Purchasing PUR-24's supplier credit | ACC-28 on `BOSS_ACCT_RETURN` |
| PASS Billing pay link and Supplier BillUpload | Purchasing PUR-28 submits one bill through BillUpload only as PUR-22's intake input | ACC-30 reviews both pages, on fresh links |

## 5. Existing checks and future verification

This is an available-test map, not a results ledger. Paths are relative to the named component and names omit
`.spec.js`; read current assertions before relying on a spec name.

| Component / suite | Existing specs | Activities / limits |
| --- | --- | --- |
| mr-boss regression `test/Accounting/` | AccountingAccess | ACC-01–06, 28, 30–31; access, scope, choices, returns and setup cases; not a live role walk |
| mr-boss regression `test/Accounting/` | AccountingClientFixtures | One feature: theme assets are local; not review evidence |
| mr-boss regression `test/Accounting/` | AccountingReceivables, AccountingSettlement | ACC-07–09, 13; documents, batches, statements, retained settlement review and results |
| mr-boss regression `test/Accounting/` | AccountingPayments, AccountingPaymentGateway, AccountingPaymentRefunds, AccountingPaymentTransfers | ACC-10, 17; draft/lifecycle/review identity, gateway, refund and transfer contracts |
| mr-boss regression `test/Accounting/` | AccountingPaymentFiles, AccountingIssuedFiles, AccountingOutputs | ACC-07–11, 17, 21, 29, 31; immutable issued bytes, scope/counts and authorized print content |
| mr-boss regression `test/Accounting/` | AccountingPayables, AccountingMatching, AccountingPaymentRuns | ACC-11–14; hold/approval/match, supplier settlement and interrupted execution |
| mr-boss regression `test/Accounting/` | AccountingBanking, AccountingCollections | ACC-15–20; import/reconciliation/stored value, reminder outcomes, credit and recurring context |
| mr-boss regression `test/Accounting/` | AccountingPeriodClose, AccountingFixedAssets, AccountingValuation, AccountingProductionCostClose | ACC-21–24; blockers, per-asset outcomes, valuation/landed cost; cost close with spec-local Retail `boss_pcc_*` users |
| mr-boss regression `test/Accounting/` | AccountingTax, AccountingBudgets, AccountingReporting | ACC-25–27; tax context/output, budget revisions/commitments, report/print/drill and Home |
| mr-boss regression `test/client/Accounting/` | AccountingReceivablesWalk | The golden path: AR create/finalize/send an invoice; reuse it |
| mr-boss acceptance `test/acceptance/Accounting/` | AccountingScreens | The app's sweep: every route with `routeFixtures` in qvt and tui, as john.doe with authz off; not browser or terminal interaction |
| mr-boss acceptance `test/acceptance/Accounting/` | AccountingAccessWalk, AccountingServerStatic | Access/isolation walk (creates `BOSS_P21_OTHER`) and server-static qvt; acceptance despite their `./moq test` run comments |
| mr-boss acceptance `test/acceptance/client/Accounting/` | AccountingLedgerWalk, AccountingSettingsWalk, AccountingSetupWalk, AccountingCurrencyWalk | ACC-02–06 |
| mr-boss acceptance `test/acceptance/client/Accounting/` | AccountingSettlementWalk, AccountingPaymentsWalk, AccountingPaymentGatewayWalk | ACC-09–10 |
| mr-boss acceptance `test/acceptance/client/Accounting/` | AccountingPayablesWalk, AccountingMatchingWalk, AccountingPaymentRunsWalk | ACC-11–14; AP → approver → treasury handoffs |
| mr-boss acceptance `test/acceptance/client/Accounting/` | AccountingBankingWalk, AccountingCollectionsWalk | ACC-15–19 |
| mr-boss acceptance `test/acceptance/client/Accounting/` | AccountingCloseWalk, AccountingFixedAssetsWalk, AccountingValuationWalk | ACC-21–23 |
| mr-boss acceptance `test/acceptance/client/Accounting/` | AccountingTaxWalk, AccountingBudgetsWalk, AccountingReportsWalk, AccountingReturnsWalk | ACC-25–28 |
| mr-boss regression `test/Shared/`, `test/Commons/` | Chatter, RecordFiles; QuickCreate, TodayPanel, Notifications | ACC-01, 29, 32; only for an affected shared surface |
| mr-boss acceptance root | AppStructure, ServerStatic, TuiRender | Suite-wide structure/render checks; reconcile overlap before changing AccountingScreens |
| mr-mantle regression `test/ledger/` | AccountingApplicationRules, AccountingControls, AccountingBookDates, AccountingFiscalPeriodDays, AccountingSetup, AccountingCurrency | ACC-02–06, 21, 31 |
| mr-mantle regression `test/ledger/` | AccountingReceivables, AccountingPaymentCorrections, AccountingReports, AccountingActivities, AccountingProjectCost, FinancialReports | ACC-07–10, 18, 27–28 |
| mr-mantle regression `test/ledger/` | AccountingPeriodClose, AccountingFixedAssets, AccountingValuation, ProductionCostClose, ReceiptAdjustments, LedgerMaintenance | ACC-21–24 and protected history |
| mr-mantle regression `test/account/` | AccountingSettlement, AccountingSettlementConcurrency, AccountingPaymentLifecycle, AccountingPaymentGateway, AccountingPaymentRefunds, AccountingInternalTransfers, FinancialAccountServices | ACC-09–10, 13, 17 |
| mr-mantle regression `test/account/` | AccountingPaymentOutput, AccountingPaymentNotifications, AccountingDelivery | ACC-07–10, 14, 29 |
| mr-mantle regression `test/account/` | AccountingPayables, AccountingMatching, AccountingPaymentRuns, AccountingPaymentRunControls, AccountingBankReconciliation, AccountingTermDueDays | ACC-05, 11–16 |
| mr-mantle regression `test/account/` | AccountingCollections, AccountingCredit, AccountingCustomerFinance, AccountingRecurringAging, DunningRenewalExclusion, AccountingPortals | ACC-18–20, 30 |
| mr-mantle regression `test/other/`, `test/order/`, `test/sales/` | AccountingTax, TaxStatementServices, AccountingBudgets, BudgetServices; AccountingReturns; AccountingStatements | ACC-08, 25–28 |
| mr-pass regression `test/Billing/`, `test/client/` | Portals, PortalFixtures; PortalHttp | ACC-30's PASS side (pay link and BillUpload pages and refusals) |
| webroot regression `test/client/` | WebrootVue.qvt, WebrootVue.qvt.shell, WebrootVue.qvt.layout, WebrootVue.qvt.records, WebrootVue.qvt.static, WebrootVue.qvt.views, WebrootTerminal, QvtKeys, Keys | Only for affected shared-widget/shell/renderer behavior |
| webroot acceptance `test/acceptance/client/` | ThemeLayout | Offline theme/geometry coverage; no implied authorization to run it |

Counts: 23 server regression specs in `test/Accounting/` (with AccountingSpecLib), one browser golden path
(registered in `test/client/suite.js` with captured mail), three server acceptance specs and 19 browser walks
registered in `test/acceptance/client/suite.js`, whose server also loads Products, Warehouse, Manufacturing and Insights
fixture specs; inspect a selection's `dependsOn` and fixtures before a run. AccountingSpecLib is the shared
identity/route-fixture source (`ids`, `asUser`, `routeFixtures`, the tab lists and generated-ID lookups); its fixture
functions are not an instruction to add route-fixture specs.

None of these establishes actual TUI keyboard workflows, app-wide narrow coverage, multipage output quality,
every recovery branch, a browser cost-close journey from the Accounting mount or the cross-runtime PASS handoff; a
tested pending gateway result is not a provider integration. No new automation is prescribed: an observed finding
names its activity and the existing or new spec first, with focused rule/bug checks in regression and complete
jobs, phone, access, isolation and terminal walks in acceptance.

### Verification rules for later refinements

These rules govern the refinement pass, and the commit rule applies in both; the review pass corrects nothing and
commits no source (§2). The suite rules are the [testing skill](../../../../../.agents/skills/testing/SKILL.md) and
[Build-Test](../../../../../docs/Build-Test.md#the-two-suites) with [rendering screens in
tests](../../../../../docs/Build-Test.md#rendering-screens-in-tests). Accounting specifics:

- **While working.** From the mr-moqui root on a built binary: `./moq test mr-boss --spec AccountingSettlement
  --nobuild`, the owning Mantle spec when its rule changes, and the golden path
  `./moq test-client mr-boss --serve --spec AccountingReceivablesWalk --nobuild`. PDF specs need Chromium; the
  client suites set `email-client@capture-sends`.
- **Before committing a refinement.** Follow the current [repository checks](../../../../../docs/Build-Test.md#before-a-commit) for the files changed.
- **Acceptance.** Existing scenario and fixture specs are references for the reviewer. Run one when the user asks or when it was added or changed, in which case only that spec runs. Each full component suite needs permission for that run.
- **Rendering.** AccountingScreens is the one sweep per mode and stays in acceptance. Across regression a screen
  renders at most once per mode with all its checks, in a second mode only where it has its own qvt/tui section (the
  authored variants in §3). No role × mode matrix, duplicate golden path, Mantle rule retested through a BOSS wrapper
  or screenshot baseline.
- **Budgets.** Use the current [regression budget](../test/budget) and the budget of each other component touched. A regression spec over 15 seconds fails the run: move it to acceptance or delete it. No budget is raised without the user's agreement.
- **Lint.** `moqui lint --screens <report-file>` for changed screens (the argument is an overwritten output report,
  never a screen path), compared with the baseline; Markdown-only edits need none.
- **Evidence** stays in ignored `plans/ui-refinement-evidence/boss-accounting/` in the framework repository; never
  commit credentials, issued link tokens, private financial data, captured messages or screenshots.

## 6. Coverage, findings and running record

**December 4 preparation.** Source checked at `320ea2e8`. The [next pass](#next-pass--december-4-2026) lists the priority activities. Record fresh outcomes here with the activity ID, actor, mode, observed result and evidence. Earlier dated outcomes retain their original scope.

### Activity coverage ledger

**Pending** means not reviewed; **inspected** means source/render/visual inspection only; **exercised** means steps
executed with an explicit pass/fail/partial outcome; **blocked** means a missing prerequisite; **deferred** means
deliberately postponed with reason and follow-up. Exercised does not by itself mean passed: use `exercised / partial`
and name the open continuations, recovery and mode gaps. Blocked and deferred coverage remains unresolved. Source
research and document review do not advance this ledger; record actual modes and results, not only a test name.

| Activity | Status | Outcome / recovery / mode gaps | Evidence / findings |
| --- | --- | --- | --- |
| ACC-01 — Workday/scope | exercised / partial | Finance Read followed Home links, Finance GL matched one draft and Admin switched scope both ways and cleared it. AR quick create canceled and reopened blank. Second retest verified full overdue label and named zone at 390 × 844, plus direct Today keyboard navigation in actual TUI. Remaining narrow-role quick creates and saved finds open. | ACC-UI-001, 002, 008, 009. `retest-2/live-browser.txt` |
| ACC-02 — Setup/activation | exercised / partial | Mixed check-only multipart named one refused row, created neither and preserved the $250 open item. Activation opened posted $1,250 journal and Back retained the wizard. Second retest confirmed wrapping in terminal Basis and exact 403 for the out-of-scope multipart. Actual import, replay and decision-edge branches open. | ACC-UI-007, 021, 022. `retest-2/scope-http.json` |
| ACC-03 — Chart/periods | exercised / partial | GL followed General Checking Account and reviewed classification. Created a new account and found its scoped link. Duplicate existing code was refused without visible feedback. Generated FY2028 month, quarter and year rows. Repeating the basis date preserved the same visible rows. Assignments, inactive and incompatible branches open. | ACC-UI-034. `retest-2/live-browser.txt` |
| ACC-04 — Journals/templates/batches | exercised / partial | Finance GL previewed, canceled, posted, corrected and reversed the $125 demo entry in the first pass. Retest verified organization, day and USD posting basis, cancellation and posted result. A separate October draft tested lock invalidation under ACC-21. Template and partial batch branches remain open. | ACC-UI-003; AccountingLedgerWalk |
| ACC-05 — Defaults/consumers | exercised / partial | Admin inspected terms and preferences and verified change-reason validation. Second live check saved and reloaded Enforced Sequence with prefix. A new finalized invoice and print still used the numeric record number. Restored empty prefix and Standard. Clone, gateway and supplier-term variants remain open. | ACC-UI-035. AccountingSettingsWalk. `retest-2/invoice-numbering.json` |
| ACC-06 — Rates/conversion | exercised / partial | Finance Admin attempted a zero rate, then saved dated EUR → USD rate 1.125. Finance AR finalized €80 invoice 100106; ledger detail was withheld from AR and Finance GL followed it to balanced posted USD $90 journal 100128. Live ECB proposal, mixed import, later-rate history and refusal variants remain open. | AccountingCurrencyWalk; Material Currency and Journal entry |
| ACC-07 — Invoice lifecycle | exercised / partial | Initial $49 invoice journey and mixed-recipient delivery tested. On fresh rebuilt boot, AR finalized and sent the demo invoice with separate success and malformed address outcomes before any restart. Original PDF links now resolve to valid, gated bytes. Credit/reversal and retained revision variants remain open. | ACC-UI-004, 005; `retest-2026-11-15/{live-browser.txt,invoice.json}` |
| ACC-08 — Source billing/batches/statements | exercised / partial | AR billed the $85 approved hour and previewed the $135 statement. Exact selected CSV and mixed-recipient alert retests passed, including same-operation replay. Batch print produced two individually downloadable PDFs and denied outsider. Unknown output key returned 200 without bytes. Batch stale-selection and delivery variants remain open. | ACC-UI-025, 026, 038. `retest-2/batch-csv.json` and print receipts |
| ACC-09 — Receivable settlement | exercised / partial | Prior receipt and credit yielded $15 due, with retained replay. Second live check refused $65 over-allocation, preserved edits, and retained the source/target while updating $55 to $50. Old preview still posted $55. Expiry, lost grant and alternate mode recovery remain open. | ACC-UI-033. AccountingSettlementWalk. `retest-2/live-browser.txt` |
| ACC-10 — Payments/gateway/refunds | exercised / partial | Treasury reviewed seeded $35 receipt and confirmed its Promised state with retained review/result. Gateway capture and incoming delivery have focused automation. Manual unknown/decline, refund and changed-key variants remain open. | AccountingPaymentsWalk, AccountingPaymentGatewayWalk; Material Payment review |
| ACC-11 — Bills/holds/approval | exercised / partial | AP placed Supplier dispute hold on SUPP-1001, requested release, and the independent approver released it. Focused headless walk covered full intake/approval. Authenticated print readback tested by curl (Download PDF corrected, ACC-UI-005). Browser intake/approval completions, same-user refusal and bulk variants remain open. | ACC-UI-005; AccountingPayablesWalk; `terminal/curl/` |
| ACC-12 — Matching | exercised / partial | AP opened the bill's Match tab, inspected order/receipt lines and confirmed a matching accepted receipt. Price hold/release had focused automation. Manual legacy/unapply/recovery and Purchasing-mount counterpart remain open. | AccountingMatchingWalk; Material Match |
| ACC-13 — Payable settlement | exercised / partial | AP selected a $25 advance for the dedicated $80 bill, confirmed and read the applied result and $55 remainder. Supplier credit/refund, reversal, role-loss and alternate modes remain open. | AccountingPaymentRunsWalk; Material Settlement review |
| ACC-14 — Payment runs | exercised / partial | AP, independent approver and Treasury executed the local ACH run. Curl verified a 94-character bank attachment, malformed return refusal, synthetic R03 import and zero extra payments on replay. Declined payment reopened a $500 bill and ledger readback showed three linked reversals. Interrupted resume, self-approval and more viewports remain open. | AccountingPaymentRunsWalk. `retest-2/banking/acc-14-15.md` |
| ACC-15 — Statement import/rules | exercised / partial | CSV, OFX and BAI2 previews refused malformed lines and committed valid ones. Same files or stale OFX review added no duplicates. Wrong account and Finance Read multipart were refused. Rule test identified 2 ambiguous matches and 1 independent match, and Apply reconciled only the latter. Ended the temporary rule. Unmatched hides the contention reason. | ACC-UI-027. AccountingBankingWalk. `retest-2/banking/acc-14-15.md` |
| ACC-16 — Reconciliation/deposits | exercised / partial | Treasury started October payroll statement 100000, confirmed the first finish attempt was refused, cleared the fee with a reason, and finished at zero difference. Matching/deposit covered in headless walk. Manual deposits, reopen limits and output finish variants remain open. | AccountingBankingWalk; Material Reconciliation detail |
| ACC-17 — Transfers/stored value | exercised / partial | Treasury completed a $13.27 transfer plus $0.49 fee in actual TUI, after wrong-method and negative-amount refusals and a canceled confirmation. Retry kept original result and balanced postings. Customer Credit account retained $16 after deposit, withdrawal and adjustment. Read user deposit refused and authorized issued bytes matched. Browser/Standard write and additional correction branches remain open. | ACC-UI-010; `terminal/acc17-live-transfer.txt`, `terminal/curl/acc17-results.json` |
| ACC-18 — Collections/credit | exercised / partial | AR navigated overdue Granite Peak Supply and recorded contact. The independent approver reviewed Summit Retail's $250 exposure against its $100 limit, released its seeded order's hold with a reason, and saw Placed by Customer on readback. Manual promise, follow-up via Today and stale/refusal cases remain open. | AccountingCollectionsWalk; Material Collections and Records |
| ACC-19 — Dunning | exercised / partial | AR previewed one Granite Peak notice and one excluded disputed invoice; sent to capture, returned Sent on the recipient row and reported 1 sent/1 left out. Unknown-outcome resolution, grant failure and captured content/alternate modes remain open. | AccountingCollectionsWalk; Material Dunning 100000 |
| ACC-20 — Recurring invoices | exercised / partial | Earlier seeded draft generation worked. New template picker is empty in Material and TUI despite a valid fixture. Dedicated schedule confirmed later-period generation under a stale earlier prompt. Explicit earlier-period replay kept the original draft and Finance Read was refused. Material pause/resume and dedicated endpoint lifecycle persisted, with TUI actions missing. Notification/job recovery remains open. | ACC-UI-031, 032, 036. `retest-2/terminal/review-summary.txt` |
| ACC-21 — Locks/close/runs | exercised / partial | Prior pass resolved both October blockers, closed, drilled and reopened with separate roles. Retest aged a balanced October draft, applied a hard cutoff after review, observed stale-input refusal, then HARD_LOCK on a fresh preview. Reload kept the entry Draft. Soft exception and legacy re-post protection remain open. | ACC-UI-009; AccountingCloseWalk; `retest-2026-11-15/live-browser.txt` |
| ACC-22 — Asset books/depreciation | exercised / partial | Finance GL capitalized van and processed retained depreciation with named printer failure in actual TUI. Retest confirmed pre/post-capitalization amounts, refused a forklift adjustment missing its reason, posted +$100 and reversed the latest event back to the $24,000 book. Disposal, stale run and browser posting remain open. | ACC-UI-012; AccountingFixedAssetsWalk; `retest-2026-11-15/wave6/retest-notes.txt` |
| ACC-23 — Valuation/landed cost | exercised / partial | Finance GL posted $28 landed allocation with $8 issued and $20 on hand. Retest verified explicitly excluded unpriced stock, refused GL repair on the valid payload and performed the Admin repair in an isolated fixture. Revaluation, historical and second-mount variants remain open. | ACC-UI-013; AccountingValuationWalk; `retest-2026-11-15/wave6/retest-notes.txt` |
| ACC-24 — Production cost close | exercised / partial | Dedicated fixture covered Retail return → re-request → post with the distinct Approver and GL authority. TUI retest verified human dates, retained close allocation and the empty adjustment label. Saved/reloaded a future costing policy without altering the booked close. Later adjustment, replay and Material action remain open. | ACC-UI-014, 015; `retest-2026-11-15/wave6/retest-notes.txt` |
| ACC-25 — Tax | exercised / partial | Utah statement retained CSV and read-only refusal covered. FY2026 1099 retained one $750 statement, replay preserved it and preview masked tax ID. Vendor and reason now show at 180 columns. Message duplication and clipping at 120 remain. Effective rates and full browser workflow open. | ACC-UI-024, 028. AccountingTaxWalk. `retest-2/terminal/review-summary.txt` |
| ACC-26 — Budgets | exercised / partial | GL and Approver created, approved and revised $900 to $1,200 in TUI. Missing reason and wrong monthly sum refused. Bill Stop and authorized override worked. Curl verified archived PDFs and authorization, and the revision dates now show. Budget Variance print caption still lacks currency. Stale, duplicate and dimension cases open. | ACC-UI-016, 037. AccountingBudgetsWalk. `retest-2/reporting/retest-summary.txt` |
| ACC-27 — Reports/drill/outputs | exercised / partial | Finance Read opened all eleven report routes across prior review. Rebuilt Trial Balance PDF has scoped caption and no controls. Dated GL PDF fits two pages. 107 GL rows and 20 trial accounts both total $33,447.30 debit/credit. Actual TUI followed the $318.30 taxed invoice to source and returned. Explicit GL Back narrows scope and comparison output omits dataset/date labels. Remaining full numerical and pagination cases open. | ACC-UI-011, 029, 030, 037. AccountingReportsWalk. `retest-2/reporting/retest-summary.txt` |
| ACC-28 — Related records/returns | exercised / partial | Reader lacked Settle while AR previewed and settled the received portion with $25 credit. Browser retest followed both original invoice and issued credit to distinct matching records. Receiptless approval, refund recovery and additional source paths remain open. | ACC-UI-017; AccountingReturnsWalk |
| ACC-29 — Evidence/discussion | exercised / partial | AR multipart attachment and exact download verified. On a separate fixture, curl verified original, revision, prior bytes and restoration. Read user saw revision and could not edit, and outsider got neither data nor name. Actual TUI note and author edit persisted, reader saw it and was denied an edit. Browser version and Chatter reply, follow and notification continuity remain open. | ACC-UI-006. `retest-2/terminal/review-summary.txt` |
| ACC-30 — PASS handoff | exercised / partial | Prior harness browser covered $240 hosted payment and $480 incoming PDF bill. Rebuilt dedicated PASS HTTP retest verified first-boot send, invalid upload recovery, linked PO, duplicate file, expired and revoked links, pending and declined payment, and disabled gateway or unpublished site. PortalHttp phone automation passed; live 390 px retest and unknown provider response remain open. | ACC-UI-004, 018, 019; `retest-2026-11-15/portal/acc-30.md` |
| ACC-31 — Access/isolation | exercised / partial | Paired settings, file, GL, cost-close, return and portal rights retained. Scoped GET and multipart scope denial now report 403 once with no foreign record content. Known missing batch print key had no bytes but still answered 200. Replay after grant loss and broader mount probes remain open. | ACC-UI-009, 022, 038. `retest-2/scope-http.json` |
| ACC-32 — Cross-app/mode reconciliation | exercised / partial | Prior Standard, Material, terminal and PASS samples retained. Actual Insights TUI and options handoff now keeps Retail and fiscal period without presenting unsupported From or Through fields. Back restores options. Admin/Projects and some narrow and recovery variants remain open. | ACC-UI-006, 008, 020, 023. `retest-2/terminal/review-summary.txt` |

### November 16 restart coverage

All rows below are exercised / partial on the current release. They record fresh representatives and remaining
branches. The preceding ledger preserves earlier evidence. Evidence paths in this table are relative to the ignored
`plans/ui-refinement-evidence/boss-accounting/restart-2026-11-16/` directory. The harness measured 1280 × 720 even
after a 390 × 844 override attempt. The PASS regression separately passed both 390 px cases. Live phone coverage
and full wider-desktop coverage remain open in this restart.

| Wave and activity | Actor, fixture, mode and result | Remaining branches and evidence |
| --- | --- | --- |
| 1 · ACC-01 | Finance Read followed the Company Home draft card and returned. Finance Admin switched Startup and Company, then cleared the active preference. Material light/dark at 1280, actual TUI palette, tray and AR/AP/Treasury/GL quick create. | Live phone and saved finds remain open. `live-browser.txt`, `terminal/review-summary.md`. |
| 1 · ACC-02 | Finance Admin in Startup, Material and curl. Mixed open-item import accepted one $25 row and refused its malformed neighbor. Exact replay added zero records. Readiness named the $25 mismatch. Matched the balances and activated to posted opening journal 100053, $1,275 per side. | Carry-forward and alternate activation cases remain open. Finance Read's same multipart returned 403. `setup-import-and-scope.json`; stale automated fixture recorded below. |
| 1 · ACC-03 | Finance GL, Material Company chart. Existing 111100000 returned a visible duplicate message and retained the form. Unique 699980116 saved and was found. | Fiscal calendar creation and chart hierarchy edges remain open. `live-browser.txt`, ACC-UI-034. |
| 1 · ACC-04 | Finance GL, Material journal BOSS_ACCT_ENTRY. Reviewed Company, November 16 and $125 each side. Canceled once, then confirmed and read Posted. | Reversal and dimensions recovery remain open in the restart. `live-browser.txt`. |
| 1 · ACC-05 | Finance Admin and AR, Material. Standard sequence made new invoice ACR3-100054 with the configured prefix. Blank prefix restored and verified after reload. | Other document consumers and policy branches remain open. `live-browser.txt`, ACC-UI-035. |
| 1 · ACC-06 | Finance Admin and instance admin, Material Company. Same dated EUR/USD 1.125 quote blocked for scoped Finance Admin and saved by the instance admin. | CSV, proposal review and FX document consumer remain open in the restart. `live-browser.txt`, ACC-UI-039. |
| 2 · ACC-07 | Finance AR, Material and curl. Created and finalized the $49 invoice ACR3-100054, generated the retained revision and verified the 43,051-byte PDF. Catalog reader got 403. | Main server queued the reserved-address send under the current mail policy. Captured invoice mail and credit/reversal remain open for the restart. `invoice.json`, `live-browser.txt`. |
| 2 · ACC-08 | Finance AR, Material selected two issued invoices and prepared both retained PDFs. Curl retrieved each and a CSV with exactly those same IDs. Outsider returned 403 and an unselected invoice in the same operation returned 404. | Fresh source billing, statements and live mixed delivery remain open. `batch-scope.json`, `batch-*.json`, ACC-UI-038. |
| 2 · ACC-09 | Finance AR, Material receipt 60 and invoice 100 fixture. Edited $55 to $50. The old preview explained the change and offered no Confirm. Current preview applied $50 once and reload retained application and $50 due. | Fresh expiry, permission-loss and other-mode branches remain open. `live-browser.txt`, ACC-UI-033. |
| 2 · ACC-10 | Treasury, Material $35 BOSS_ACCT_PAY_DRAFT. Validated to Promised, then reviewed delivery and reloaded before confirming. Saved result replay kept Delivered and its receipt. | Gateway failure, refund and expiry branches remain open. `live-browser.txt`, `payment-delivered.jpg`. |
| 3 · ACC-11 | AP and Approver, Standard. Intake, duplicate refusal, dispute hold, independent release and approval persisted. | Bulk and browser recovery remain open. `banking/acc-11-17.md`. |
| 3 · ACC-12 | Match-only, AP and Approver, Standard. Accepted receipt matched. Price hold and independent release exercised. | Legacy match, unapply and Purchasing counterpart remain open. `banking/acc-11-17.md`. |
| 3 · ACC-13 | AP, Standard. Applied $25 advance to $80 bill and reloaded $55 due. Replay retained result; Read denied. | Supplier credit, refund and lost-rights recovery remain open. `banking/acc-11-17.md`. |
| 3 · ACC-14 | AP, Approver, Treasury and instance admin, Standard, TUI and curl. Independently approved ACH and check runs yielded NACHA and Positive Pay. Malformed ACH return refused, R03 reopened the $500 bill and replay added zero. Stock roles hit the REST artifact guard, administrator's GETs returned 405 without mutation, and same POSTs generated files. | Interrupted execution and self-approval remain open. Automatic review rejected the proposed unconditional API artifact grant. Kept the default grants and exercised the service guard in BankOutputFiles. `banking/acc-11-17.md`. |
| 4 · ACC-15 | Treasury and Read, Standard and curl. Competing OFX previews and BAI2 replay added no duplicates. Malformed, wrong-account and read-role requests were refused. Unmatched now explains both competing $120 rows. Temporary rule ended. | Fresh CSV recovery and rule priority limits remain open. `banking/acc-11-17.md`, ACC-UI-027. |
| 4 · ACC-16 | Treasury, Standard, TUI and curl. Matched an independent wire, refused premature statement finish, explained the fee and finished at zero. Deposit slip replay retained one $120 slip. | Reopen limits and alternative print modes remain open. `banking/acc-11-17.md`. |
| 4 · ACC-17 | Treasury and Read, Standard, TUI and curl. Same-method transfer refused. $6.55 plus $0.45 fee retained its result on replay. Stored-value deposit and withdrawal left $15.75. Read was refused. | Additional correction and browser branches remain open. `banking/acc-11-17.md`. |
| 5 · ACC-18 | Finance AR and Approver, TUI. Overdue contact and Today follow-up, negative then valid $30 promise, cancellation, credit-hold release and AR readback of the reason. | Approvals notification offers no keyboard path to the order. `terminal/review-summary.md`, ACC-UI-040. |
| 5 · ACC-19 | Finance AR and Read, TUI with served capture fixture. Promise and dispute exclusions, captured $300 reminder and body verified. Two independent staged interruption notices settled Failed and Sent. Blank reason blocked and Read could not settle. | Missing template/recipient, transport failure and immediate grant loss remain open. `terminal/review-summary.md`, `mail-fixture.log`. |
| 5 · ACC-20 | Finance AR, TUI. Selected rent template, refused zero cadence, created schedule 100051. Two same-day confirmations returned the same November 17 draft. Pause, resume, cancel End and End worked. | Failed-period notification and recurring-order job history remain open. `terminal/review-summary.md`, ACC-UI-031, 032, 036. |
| 6 · ACC-22 | Finance GL, TUI. Pre-capitalization van shows $36,000 acquisition cost and no net book amount in list or detail. | Fresh capitalization, depreciation and disposal remain open. `verification/restart-summary.txt`. |
| 6 · ACC-23 | Finance GL, TUI. $80 priced valuation tied and excluded one unpriced unit. Product drill and return worked. | Live landed-charge post and stale source remain open in the restart. `verification/restart-summary.txt`. |
| 6 · ACC-24 | Retail Finance Approver, staged TUI. Queue to work order 100012 opened a dated $24 absorption, $44 output and $6 variance preview. | Post, return and cross-consumer writes remain open. `verification/restart-summary.txt`. |
| 6 · ACC-25 | Finance Tax, TUI. Simulated $6.10 Utah sale tax and $1.53 shipping tax. At 120 columns 1099 Messages wrapped the whole vendor warning and still duplicated it. | Final statement correction and filing-adjacent artifacts remain open. `verification/restart-summary.txt`, ACC-UI-028. |
| 6 · ACC-26 | Finance GL in TUI and Finance Read via curl. FY2026 Operating budget retained $4,400, $600 commitment and visible approval/revision dates. Rendered PDF showed Company and USD once; Finance AR refused. | New revision and override remain open in the restart. `budget-variance.png`, `verification/restart-summary.txt`, ACC-UI-037. |
| 7 · ACC-21 | Finance Approver, AR, Treasury and Finance Admin, Material. Read two October blockers, finalized $125 draft, finished $12 fee statement at zero, closed with all 16 checks clear and reopened. History retained both reasons and the close actor. | Lock exceptions, stale and legacy re-post remain open in the restart. `live-browser.txt`, `close-completed.jpg`, ACC-UI-041. |
| 7 · ACC-27 | Finance Read, TUI and curl. GL drill Back retained the blank account, date ranges and all rows. Comparison PDF named both bases and CSV tagged both data sets. CSV repeats its header midway. | Additional reports and compare variants remain open. `verification/restart-summary.txt`, ACC-UI-029, 030. |
| 8 · ACC-28 | Finance Read and AR, Material. Reader saw no Settle. AR settled the received portion for $25 and the credit and original invoice links retained distinct IDs. | Receiptless approval and refund recovery remain open. `live-browser.txt`, `return-credit.jpg`. |
| 8 · ACC-29 | AR, Read and outsider, TUI and curl. Uploaded, replaced, downloaded and restored scoped record bytes. Author edit and read-only note viewing worked, with write/outsider refusals. | Browser version readback, replies and notification continuity remain open. `terminal/review-summary.md`. |
| 8 · ACC-30 | Dedicated BOSS/Mantle/PASS fixture, harness browser and curl. $125 payment stayed pending after provider return. Malformed bill was explained, valid $99 bill replayed to the same receipt, and internal bill 100102 linked the same purchase order. | Fresh issuance with Retail finance roles, declined and expired branches, and live 390 px verification remain open. `portal-supplier.json`, `live-browser.txt`, `portal-client.log`. |
| 8 · ACC-31 | Scope, file, method and grant pairs above. Finance Admin could work Company and Startup. Same explicit Services report denied scoped admin and allowed instance admin. | Revoked-grant replay and further inherited mounts remain open. `setup-import-and-scope.json`, `banking/acc-11-17.md`, `verification/restart-summary.txt`. |
| 8 · ACC-32 | Insights Finance, Material. Options opened the Retail-scoped Accounting report and one Back reopened the Options panel. Selecting Retail in Options left its fiscal picker empty. The same role selected the month in the Accounting report. | Other handoffs and live phone remain open. `live-browser.txt`, ACC-UI-042. |

### Findings register

The review pass records findings with Owner /
correction / retest empty; the refinement pass fills them in. Number later findings **ACC-UI-001** onward with the
guide's fields and severities ([record, fix and verify](../../../../../docs/dev/UI-Review.md#record-fix-and-verify)): P1
blocks work or makes essential information unusable, P2 causes substantial friction or misleading presentation, P3 is
a localized refinement. Distinguish observed failures, source suspicions and design judgments. Financial data or
access corruption takes priority regardless of whether the screen looks correct.

| ID | Severity / status | Actor, activity and step | Route / mode / theme / viewport | Reproduction, observed impact and evidence | Owner / correction / retest |
| --- | --- | --- | --- | --- | --- |
| ACC-UI-001 | P2 / verified fixed | Finance Read, ACC-01 Home balances | Material dark, 390 × 844 | The $380 card shows “Receivables ove...” while “Receivables due” is fully visible. The distinction between due and overdue is cut off at the point the actor needs to choose. At 1920 the full label is displayed. | Framework `6bb1915f7` (webroot CSS), after this retest's revision: a number card title wraps to two lines before it is cut; the title attribute keeps the whole text. Retest before it: Reproduced after this round at 390 × 844, dark. The label needs 149 px and is constrained to 132 px with ellipsis. Evidence `retest-2026-11-15/live-browser.txt`. Live retest 2. Finance Read on dark Material Home at a measured 390 × 844. The overdue label displays on two lines and fits within its box. The due label remains on one line. Evidence `retest-2/live-browser.txt`. |
| ACC-UI-002 | P3 / verified fixed | Finance Read, ACC-01 as-of basis | Material Home, desktop and phone | Home shows “As of 2026-11-15 21:14” on a machine at about 15:14 America/Chicago, without indicating UTC. Setup Open items on the same runtime displays its import time in local time. | BOSS `4dfa96db`, after this retest's revision: the as-of time names its zone. An account with no zone of its own reads in the server's; a browser-zone fallback is a framework question, not taken here. Retest before it: Reproduced after this round. Home showed 23:01 with no zone at about 17:01 America/Chicago. Evidence `retest-2026-11-15/live-browser.txt`. Live retest 2. The same Home displays “As of 2026-11-16 00:56 UTC” with a named zone. Evidence `retest-2/live-browser.txt`. |
| ACC-UI-003 | P2 / verified fixed | Finance GL, ACC-04 post preview | Material, JournalEntryDetail, 1920 × 1080 | On BOSS_ACCT_ENTRY, Posting review says the entry is ready and asks for a reason. Confirmation says only “Post Office expense review?” The review and confirmation omit the organization and explicit posting day and currency; the summary outside them shows a timestamp and dollar figures. | BOSS `bfb76bf4`. Material posting review identified Accounting Demo Company, 2026-11-15, USD, both $125 totals and $0 difference. Confirmation repeated the company, day and currency-formatted amount; Cancel preserved the draft and a second confirmation posted it. Evidence `retest-2026-11-15/live-browser.txt`. |
| ACC-UI-004 | P1 / verified fixed | Finance AR, ACC-07 send; ACC-30 Retail pay-link send | Material InvoiceDetail, fresh configured runtime | First retained invoice send reports no Chromium binary even though startup detects Chromium and lists PDF enabled. Retrying the same browser action after restarting the same disposable database with the same configuration succeeds. Also reproduced independently on the fresh PASS-linked runtime. | Framework `c0e90ab58`. Rebuilt release on empty BOSS DB; after factory reinitialization and before any restart, Material sent the invoice to the captured valid recipient and reported the invalid recipient separately. Dedicated PASS also issued a captured invoice and valid PDF on first boot. Evidence `retest-2026-11-15/`. |
| ACC-UI-005 | P1 / verified fixed | Finance AR and Finance AP, ACC-07/11 download | InvoiceDetail and BillDetail More → Download PDF; authenticated curl | The offered `/fop/Accounting/…` links return 404 for authorized roles. Same query on `/fop/apps/Accounting/…` after restart renders actual PDF and refuses disallowed roles. The Standard print links resolve. Evidence in `terminal/curl/results.json`. | BOSS `52574f52`. Material offers `/fop/apps/Accounting/…` on both original records. Curl against those exact URLs returns PDF for AR and AP and HTTP 403 without PDF for catalog reader and AR respectively. Evidence `retest-2026-11-15/{invoice,bill}.json`. |
| ACC-UI-006 | P2 / verified fixed | Finance AR, ACC-29/32 terminal file/conversation access | Actual TUI, InvoiceDetail Files and Conversation | The placeholders say `o=Open in browser` but are unfocusable. `o` follows the focused Invoices backlink and loses record context. The direct terminal helpers show the original record's file and conversation. Evidence in `terminal/acc07-acc29-terminal-helpers.txt`. | Framework `c0e90ab58` and BOSS `52574f52`. Actual TUI invoice tabs open native Files and Conversation for the selected record. A synthetic note persisted on that invoice after reopening and was absent from another invoice. AR/READ got exact file bytes and the outsider got 403. Evidence `retest-2026-11-15/terminal/retest-summary.txt`. |
| ACC-UI-007 | P3 / verified fixed | Finance Admin, ACC-02 setup basis | Actual TUI, 120 and 180 columns | Chart description collides with the Base currency label; at 80 columns the fields stack legibly. Evidence in `terminal/acc02-setup-widths.txt`. | Framework `6bb1915f7`, after this retest's revision: a display value wraps in its own cell, as the layout counted its rows (moqui-tui screens test). Retest before it: Reproduced in actual TUI at 120 and 180 columns. At 80 columns the fields stack. Evidence `retest-2026-11-15/terminal/retest-summary.txt`. Live retest 2. At 120 and 180 columns the chart description wraps within its cell while Base currency remains legible. At 80 columns the fields stack. Evidence `retest-2/terminal/ACC-UI-007-setup-columns.txt`. |
| ACC-UI-008 | P3 / verified fixed | Finance Read, ACC-01/32 Today keyboard | Actual TUI, Today tray | The tray opens focused on quick-add text, where the advertised Right key does not switch tabs. One Tab to Add makes Right switch to Chat and Notifications. Evidence in `terminal/acc32-tray-focus.txt`. | Framework `6bb1915f7`, after this retest's revision: in the tray Left/Right switch tabs from an empty text field; in a field with text they move the cursor (moqui-tui shell test). Retest before it: Reproduced in actual TUI. Initial Right stays on Today while quick-add has focus, then Tab/Right works. Evidence `retest-2026-11-15/terminal/retest-summary.txt`. Live retest 2. Right from the empty Today entry reaches Chat and Notifications. Left with text entered moves the cursor within the text. Escape exited without creating a task. Evidence `retest-2/terminal/ACC-UI-008-today-keys.txt`. |
| ACC-UI-009 | P1 / verified fixed | Finance Admin, ACC-01/21/31 organization switch | Material Home, then PeriodCloseDetail | Choose Accounting Demo Startup. Then pick Accounting Demo Company and submit. Picker displays the Company, while Home keeps Startup setup and card links. Server reports `ORGANIZATION_DENIED` before `select#Organization` runs. Direct Company close view can show a null-property stack trace. Clearing the picker did not reset scope. Setting the demo user's own preference through the framework endpoint and signing in again recovered access. | BOSS `52574f52`. Material Startup → Company updated Home and period scope in one session, then clear restored no active organization. Same Company close path refused under Startup with its reason and without the former render trace, then opened under Company. Evidence `retest-2026-11-15/live-browser.txt`. |
| ACC-UI-010 | P2 / verified fixed | Treasury, ACC-17 issued transfer output | Retained Payment-100051-detail.pdf, downloaded by curl | Issued evidence for the $13.27 transfer shows the source method only, missing the destination method and separate $0.49 fee from the retained review. A reader cannot reconstruct the destination or full cash outflow from the PDF. | BOSS `bfb76bf4` and Mantle `90f053ca`. New retained transfer and Payment Print show the cash source, masked gateway bank destination, $13.27 principal, $0.49 fee and $13.76 total. Treasury and Finance Read got identical PDFs; outsider got 403. Evidence `retest-2026-11-15/terminal/retest-summary.txt`. |
| ACC-UI-011 | P2 / verified fixed | Finance Read, ACC-27 Trial balance output | Authenticated HTML-print → PDF | The PDF prints interactive filter fields, splits “Organization,” “Account,” and “Currency” mid-word, and gives an internal organization ID in place of the display name. See `terminal/curl/`. | BOSS `4dfa96db`, after this retest's revision: in html-print the ledger, statement and variance option forms and the Print link give way to a caption (organization name, period or dates, currency); the split titles were the form's (AccountingReporting). Retest before it: Reproduced in the fresh Finance Read PDF, including split filter words and the internal organization ID. AR received 403. Evidence `retest-2026-11-15/terminal/retest-summary.txt`. Live retest 2. Finance Read downloaded and inspected a populated Trial Balance PDF with named organization, period and USD caption, and no printed form controls. Finance AR received 403 on the same URL. The comparison and Budget Variance caption gaps are recorded separately. Evidence `retest-2/reporting/retest-summary.txt`. |
| ACC-UI-012 | P2 / verified fixed | Finance GL, ACC-22 van before capitalization | Actual TUI, EquipmentDetail | The uncapitalized $36,000 acquisition cost is labeled net book value beside “Not capitalized” / “Not on the books yet.” See `wave6/live-review-notes.txt`. | BOSS `bfb76bf4` and Mantle `90f053ca`. TUI list and detail retain the $36,000 acquisition cost but omit net book before capitalization. After capitalization and reload the detail shows $36,000 net book. Evidence `retest-2026-11-15/wave6/ACC-UI-012-tui.txt`. |
| ACC-UI-013 | P2 / verified fixed | Finance GL, ACC-23 valuation basis | Material Inventory valuation | The summary says the stock value and inventory accounts agree and shows 11 on hand and $100 stock value. Below the summary, Valuation exceptions lists a one-unit receipt marked No Acquire Cost. The total has no visible qualifier tying it to priced stock. | BOSS `bfb76bf4` and Mantle `90f053ca`. Actual TUI tie-out names priced stock and states that one unit has no cost and is in neither total. Authorized repair and refresh remove the exception; equivalent GL repair is refused. Evidence `retest-2026-11-15/wave6/retest-notes.txt`. |
| ACC-UI-014 | P3 / verified fixed | Retail Finance Approver, ACC-24 date basis | Actual TUI, Production cost close | Queue Proposed date, posted allocation dates and Manufacturing feedback can show raw millisecond epochs such as 1794700800000, while the Accounting date in detail is formatted. See `wave6/live-review-notes.txt`. | BOSS `bfb76bf4` and Mantle `90f053ca`. Actual TUI showed 2026-11-15 in the Retail queue, Manufacturing feedback and posted allocations. Evidence `retest-2026-11-15/wave6/ACC-UI-014-015-tui.txt`. |
| ACC-UI-015 | P2 / verified fixed | Retail Finance Approver, ACC-24 closed work order | Actual TUI, Production cost close | After closure, the empty adjustment panel says “Nothing to post: the work order closes with no journal entry,” while the same view lists posted transaction 100102. This obscures whether the operation posted. | BOSS `bfb76bf4`. After posting and reload of Retail WO 100012, TUI says No adjustment to post and keeps allocation transaction 100102 visible. Evidence `retest-2026-11-15/wave6/ACC-UI-014-015-tui.txt`. |
| ACC-UI-016 | P2 / verified fixed | Finance GL, ACC-26 budget history | Material and actual TUI, BudgetDetail | Budget 100000 shows blank When cells for the approval and revision after reload. Both archived PDFs retain their actual timestamp. See `wave6/live-review-notes.txt`. | Mantle `90f053ca`. Actual TUI revision history shows dates for both Approval and Revision 1. Focused budget regression and acceptance passed. Evidence `retest-2026-11-15/wave6/ACC-UI-013-016-tui.txt`. |
| ACC-UI-017 | P2 / verified fixed | Finance AR, ACC-28 settlement source | Material ReturnDetail → InvoiceDetail | After settling BOSS_ACCT_RETURN, the visible original invoice link 100001 carries `recordId=100001` and `invoiceId=100105`. It opens the $25 credit 100105 instead of the invoice named in the link. | BOSS `bfb76bf4`. Material settled the return and followed the original invoice 100001 and resulting credit 100051 to their matching headers. Focused AccountingReturnsWalk passed. Evidence `retest-2026-11-15/live-browser.txt`. |
| ACC-UI-018 | P2 / verified fixed | Supplier contact, ACC-30 invalid upload | PASS BillUpload, terminal multipart request | Invalid PDF bytes return HTTP 500 and raw rollback-only JSON in place of the form's recovery. A valid synthetic PDF on the same capability succeeded. See `portal/acc-30.md`. | PASS `9fe9f57`. Malformed multipart returned through a redirect to a usable form with the specific wrong-file reason. Valid PDF succeeded and replay returned the same receipt. Evidence `retest-2026-11-15/portal/acc-30.md`. |
| ACC-UI-019 | P2 / verified fixed | Retail AP, ACC-30 source order handoff | Material BillDetail → Orders | Incoming portal bill names PO 100000 in its title but provides no navigable order. Its Orders tab says no lines are linked and the source order shows nothing invoiced. An AP actor has to look the order up manually. | BOSS `bfb76bf4` and Mantle `90f053ca`. Retail AP's Standard Orders shows the submitted PO and a navigable link to the approved order and supplier; Material fragment contains the same target. Interactive Material retest remains open. Evidence `retest-2026-11-15/portal/acc-30.md`. |
| ACC-UI-020 | P2 / verified fixed | Insights Finance, ACC-32 report handoff | Actual TUI, Insights Retail report catalog → Trial balance | Catalog offers Retail Trial balance to the seeded Insights Finance actor. Following it returns 403 at Accounting SharedContext; same Retail report route renders under the authorized fixture. See `terminal/acc32-insights-finance.txt`. | BOSS `bfb76bf4`. Actual TUI Insights Finance opens Trial balance and returns to the catalog. Options sends Retail and the chosen fiscal period; regression denies targets without the app grant. Cited date controls issue remains in ACC-UI-023. Evidence `retest-2026-11-15/terminal/retest-summary.txt`. |
| ACC-UI-021 | P2 / verified fixed | Finance Admin, ACC-02 opening-balance journal | Material Setup Activate → JournalEntryDetail | First pass could not follow the link because browser origin review encountered `http://accounting`. | Framework `c0e90ab58`. Fresh activation produced a relative same-origin link. Browser followed it to posted journal 100057 with $1,250 debits/credits and zero difference, then Back restored the activation state. |
| ACC-UI-022 | P3 / verified fixed | Finance Read, ACC-02/31 cross-organization denial | Authenticated curl, `/apps/Accounting/Settings/Setup/OpenItems/importItems` | Same mixed CSV check returned HTTP 200 for Finance Admin in Startup and HTTP 500 with “Error: Error: ORGANIZATION_DENIED” for the out-of-scope reader. The refusal names the correct rule and leaks no row data, but classifies a permission refusal as a server failure. Evidence `retest-2026-11-15/setup-open-items.json`. | BOSS `85ae6926`: the Accounting root throws a scope or permission refusal as Unauthorized, so a page or transition outside the reader's scope answers 403 with its rule once. The 500 came from the refinement's ACC-UI-009 change, which threw the refusal as a plain error. Retest: AccountingAccess (rule named once); an uncommitted HTTP check gave 200 in scope, 403 for another organization's report and for `importItems`. Live retest 2. Own Trial Balance and authorized Setup multipart check gave HTTP 200. Same cross-scope GET and multipart check gave HTTP 403 with one ORGANIZATION_DENIED and no foreign row data. Evidence `retest-2/scope-http.json`. |
| ACC-UI-023 | P2 / verified fixed | Insights Finance, ACC-27/32 report options | Actual TUI, Insights catalog → Trial balance Options | Trial balance Options presents editable From and Through. Entering November 1 and 16 then opening the report discards both dates without feedback. Retail organization and November fiscal period are passed correctly. Evidence `retest-2026-11-15/terminal/ACC-UI-020-options-scope-live.txt`. | Framework (`ScreenTui.js`, commit in the §6 batch row): a single form's field with a `hide` expression is no longer drawn in the terminal when it holds; the terminal honoured only `hide="true"`, so Insights' Options showed From/Through for a report whose contract has no dates and the transition never read them. Retest: moqui-core `a_form_field_its_hide_expression_hides_is_not_drawn` (fails on the old template). Live retest 2. In actual Insights TUI Options, From and Through are absent, including from keyboard navigation. Retail organization and fiscal period reach Trial Balance and Back restores Options. Evidence `retest-2/terminal/ACC-UI-023-trial-balance-options.txt`. |
| ACC-UI-024 | P2 / verified fixed at wide width | Finance Tax, ACC-25 1099 preparation results | Actual TUI, Tax statements | FY2026 preparation showed one created, one failed and two skipped. The TUI status and message history omit the failed vendor and reason promised by the form. Replaying the same input in curl surfaced “Demo Consultant: no taxpayer identification number.” Evidence `retest-2026-11-15/wave6/ACC-25-1099-{tui,curl}.txt`. | Framework (`moqui-tui`, commit in the §6 batch row): the message line, and so its history, shows every message a transition sends, joined as errors are; it showed only the first, the run's count. Retest: moqui-tui `a_transition_that_sends_several_messages_shows_them_all`. Live retest 2. Actual Messages history at 180 columns now includes the full vendor and reason. The narrower history still clips part of that message and both widths show duplication. See ACC-UI-028 and `retest-2/terminal/ACC-UI-024-tax-wide-replay.txt`. |
| ACC-UI-025 | P1 / verified fixed | Finance AR, ACC-08 selected-invoice CSV | Material Invoices → Row Actions → Send, print or export → Export; exact offered URL via curl | Review contains the two chosen invoice IDs. Export returns HTTP 200 with a zero-byte body and no attachment. The URL encodes `sourceVersions` as a map expression; the backend expects JSON and logs a parse error. The same authorized query with JSON returned a two-row CSV and outsider still received 403. Evidence `retest-2026-11-15/invoice-batch-export.json`. | BOSS `85ae6926`: Export names the reviewed versions as JSON (the declared `sourceVersions` was added from context as a map's text), and the batch context reads versions it cannot parse again instead of failing. Retest: AccountingReceivables (CSV with JSON and with map text). Live retest 2. Material's selected export names reviewed versions as JSON. Exact URL and legacy URL both produced 251-byte CSVs with only the two selected invoice IDs. The outsider got 403 with no attachment on both. Evidence `retest-2/batch-csv.json`. |
| ACC-UI-026 | P2 / verified fixed | Finance AR, ACC-08 mixed-recipient results | Material InvoiceBatch, capture mode | Sending two invoices to a valid synthetic recipient plus one malformed address shows each invoice as Failed in the page alerts. The result rows show the valid send succeeded for each invoice and only the malformed address failed. Same-operation replay preserved the existing successful delivery. Evidence `retest-2026-11-15/live-browser.txt`. | BOSS `1e7fee79`: each invoice's alert says how many recipients it reached and names each failed one with its reason (`Receivables.js` batchMessages). Retest: AccountingReceivables (mixed, all-sent, all-failed and refused rows). Live retest 2. Both Material alerts said sent to 1 of 2 recipients and named the invalid address. Retained same-operation replay left one successful delivery row on the checked invoice. Evidence `retest-2/live-browser.txt`. |
| ACC-UI-027 | P2 / verified fixed | Treasury, ACC-15 bank-rule conflict | Standard Unmatched Transactions and Bank Rules Test | Two open $120 lines contend for receipt RCPT1. Test explains “Another line matches the same payment” on both, while Unmatched Transactions suggests the same receipt on each and its Why column only names the rule. The operator must leave the match list to understand why auto-reconciliation withheld both. Evidence `retest-2/banking/acc-14-15.md`. | Mantle `7f91a30a`: `find#BankLines` counts the payments the rules suggest over all the organization's open lines; a line whose one payment another line takes is ambiguous with "Another line matches the same payment", as `test#Rule` says and `apply#Rules` does. Retest: Mantle AccountingBankReconciliation (the twin lines). November 16 live Standard retest showed “Another line matches the same payment” on both competing $120 rows in Unmatched Transactions. `restart-2026-11-16/banking/acc-11-17.md`. |
| ACC-UI-028 | P3 / verified fixed December 5 | Finance Tax, ACC-25 1099 batch feedback | Actual TUI, 120 and 180 columns | The combined status duplicates the count and vendor warning. Full vendor/reason is visible in 180-column Messages. At 120 the footer and Messages history clip the end of the reason. Evidence `retest-2/terminal/ACC-UI-024-tax-preparation.txt`. | Framework `80b787e63`: the message line joins a reply's messages each once, and the Messages history wraps each entry to its box instead of cutting it. Retest: moqui-tui `a_transition_that_sends_several_messages_shows_them_all` (with a repeated message). November 16 at 120 × 40, Alt+M wrapped the whole vendor warning. The stored message still repeats both count and reason, and the footer still truncates the end. `restart-2026-11-16/verification/restart-summary.txt`. Refinement 4, framework `8cfb16eb3`: a `<message>` written across lines was sent with its line break and indentation (the 1099 count's sixteen spaces), which the terminal's footer and history showed; XML Actions now makes it one line (99 such messages in the apps). The repeated count and reason did not reproduce in a client probe with the transition's redirect, and the server sends a JSON answer's messages once: the live retest decides it. The footer's one-line cut stays (user decision, 2026-11-16: Alt+M shows the whole message). Refinement 4 live retest. At 120 × 40, Finance Tax ran FY2026. The count's internal line break and indentation are gone. Alt+M shows the full warning but repeats the count and the Demo Consultant warning inside one message. A same-form curl replay returned those two notices both as individual `messageInfos` and as the same newline-joined `messages` string. `crates/moqui-host/src/tui.rs`'s `outcome_of` appends both representations, so the combined string survives the terminal's exact-text deduplication. The one-line footer remains by decision. `refinement-4-retest-2026-11-16/{terminal-result.json,1099-wire-probe.json}`. |
| ACC-UI-029 | P2 / verified fixed | Finance Read, ACC-27 ledger drill return | Actual TUI, General Ledger → AccountDetail → Back to report | Starting with Account blank, open a 121000000 row and use AccountDetail's visible Back to report. The returned report silently applies Account 121000000. F3 on the same drill returns to the original blank account and all 107 rows. Evidence `retest-2/reporting/acc27-general-ledger-scope-tui.txt`. | BOSS `9bf3ca5f`: the report's own account filter goes to its drills as `reportGlAccountId` and Back to report sends only it; AccountDetail declares `glAccountId`, so the drill carried the row's account and Back narrowed the report. Retest: AccountingReporting (Back link from AccountDetail, fails without the fix). November 16 actual TUI Back to report retained blank Account, USD, both date ranges and all 85 rows. `restart-2026-11-16/verification/restart-summary.txt`. |
| ACC-UI-030 | P2 / verified fixed | Finance Read, ACC-27 comparison outputs | Standard General Ledger, curl CSV and PDF | Nonoverlapping selections produced 52 primary rows and two comparison rows. CSV concatenates them under identical headers with no dataset field or period separator. A normal column sum mixes the two periods. The comparison PDF has a separate table but its heading omits the selected date range. Evidence `retest-2/reporting/general-ledger-comparison-analysis.txt`. | BOSS `9bf3ca5f`: with a comparison each general ledger row names its period (a Period column the export carries), and the comparison heading names its dates. Retest: AccountingReporting (CSV with both periods). November 16 CSV showed Period values for 83 primary and two comparison rows. Line 85 repeats the header and must be excluded as a non-data row. The PDF showed the comparison dates. `restart-2026-11-16/verification/restart-summary.txt`. Refinement 4, BOSS `2258d1a3`: in csv the comparison's rows follow the report's in the one list, under the one header; the screen still shows two lists. Retest: AccountingReporting (one header line, the comparison after the report). Refinement 4 live retest. Finance Read downloaded the same comparison through the Standard report's output route using curl. CSV had exactly one header, 81 primary and two comparison rows, two explicit Period labels and consistent field counts throughout. Finance AR got 403 on the same CSV, PDF and print routes; Finance Read got 200 for each. `refinement-4-retest-2026-11-16/csv-result.json`. |
| ACC-UI-031 | P1 / verified fixed | Finance AR, ACC-20 new recurring schedule | Material and actual TUI, Copy the lines of | Searching for the existing BOSS_ACCT_RENT_TEMPLATE offers no selectable option. The authenticated choices response is empty HTTP 200, the TUI reports options JSON EOF, and the server logs an unknown condition operator. The form requires the template and its normal path cannot start a schedule. Evidence `retest-2/terminal/ACC-20-invoice-schedule.txt` and `retest-2/live-browser.txt`. | BOSS `85b32334`: the template choice compared with a two-argument `makeCondition(field, value)`, which read the organization as the operator, so every search failed. Retest: AccountingCollections (searched and unsearched choices list the rent template). November 16 AR selected the rent template in the actual terminal, rejected a zero cadence and saved a valid schedule. `restart-2026-11-16/terminal/review-summary.md`. |
| ACC-UI-032 | P1 / verified fixed | Finance AR, ACC-20 concurrent confirmation | Actual TUI, two sessions on the same synthetic schedule | Both confirmations explicitly showed November 17. First created the November 17 draft. Confirming the second unchanged prompt created the December 17 draft. Both requested amounts were $950 and both linked records were In-Process. Direct replay with the explicit November period returned the first draft. Evidence `retest-2/terminal/ACC-20-dual-confirmation-results.json`. | BOSS `85b32334`: Make draft now sends the period its confirmation names (`occurrenceDate`), so a second confirmation of the same prompt answers that period's draft (Mantle's replay) instead of making the next one. Retest: AccountingCollections (the action carries the period, qvt and tui). November 16 two independent prompts for November 17 resolved to the same draft 100053. The second said Already made. `restart-2026-11-16/terminal/review-summary.md`. |
| ACC-UI-033 | P1 / verified fixed | Finance AR, ACC-09 stale reviewed allocation | Material workbench → SettlementReview | Review a $55 allocation from receipt RCPT60, use Back to selection and save $50 on the same draft and source/target. Reopen the old review and confirm. It posts the old $55 and leaves $45 due. The review remained actionable after the current draft changed. Evidence `retest-2/live-browser.txt`. | BOSS `85b32334`: a review whose draft changed after it was prepared is stale: it says so, offers no Confirm, and `check#SettlementReviewCurrent` refuses its confirmation (STALE_REVIEW) before `apply#Settlement`. An unchanged draft, no draft and an applied review pass. AccountingSettlement's tampered-draft feature now expects the stale review with the same reviewed amounts (a changed contract). Retest: AccountingSettlement. November 16 Material old preview 100055 explained that the selection changed and had no Confirm. The new preview posted $50 once and retained $50 due. `restart-2026-11-16/live-browser.txt`. |
| ACC-UI-034 | P2 / verified fixed | Finance GL, ACC-03 duplicate account code | Material Chart of accounts → New account | Submit existing 111100000 with valid class/type and reason. The form remains open with values intact and no visible refusal, while the server logs a duplicate primary key. The same form with a unique code and name saved and was found on search. Evidence `retest-2/live-browser.txt`. | Mantle `7f91a30a`: `store#Account` refuses a new account whose code is in use (ACCOUNT_CODE_IN_USE). Retest: Mantle AccountingControls. November 16 Material refused duplicate 111100000 in place with ACCOUNT_CODE_IN_USE and accepted unique 699980116. `restart-2026-11-16/live-browser.txt`. |
| ACC-UI-035 | P2 / verified fixed | Finance Admin and AR, ACC-05 numbering consumer | Material Document settings, AR InvoiceDetail and curl print | Save and reload Enforced Sequence and prefix R2NUM-. Preview uses R2NUM-PREVIEW. A new $12.50 invoice made and finalized while these settings are active uses 100054 in both record header and print. The configured prefix is absent from issued output. The original blank prefix and Standard mode were restored. Evidence `retest-2/invoice-numbering.json`. | Mantle `b35008a4`, BOSS `b8e3505f` (user decision, 2026-11-16: the prefix now, no enforced sequence): `create#Invoice` gives an organization's own invoice its prefix on the standard sequence; `store#Preferences` refuses another invoice sequence (SEQUENCE_UNAVAILABLE), and Document settings states the standard numbering instead of offering the others. The order prefix and sequence are still unread. Retest: Mantle AccountingControls (prefixed invoice, refused sequence). November 16 Material issued ACR3-100054 and used the prefixed ID in the exact PDF path. Blank prefix was restored and reloaded. `restart-2026-11-16/live-browser.txt`. |
| ACC-UI-036 | P2 / verified fixed | Finance AR, ACC-20 schedule actions | Actual TUI and Material Recurring invoices | TUI schedule row and F10 action lookup expose Make draft now but omit Pause, Resume and End. Identical role can Pause and Resume via Material and the normal screen transitions persisted Paused, Active and Ended on the dedicated test schedule. Evidence `retest-2/terminal/ACC-20-schedule-actions.txt` and `retest-2/live-browser.txt`. | Framework `80b787e63`: a list cell's button-menu gives its items to the row, each with its condition, so F10 offers Pause, Resume and End; every row button-menu was dropped in the terminal. Retest: moqui-core `a_button_menu_in_a_list_cell_gives_the_row_its_items` (fails on the old template). November 16 actual TUI F10 exposed Pause, Resume and End. Paused and resumed the new schedule, canceled End once, then ended it. The ended row had no Make draft. `restart-2026-11-16/terminal/review-summary.md`. |
| ACC-UI-037 | P3 / verified fixed | Finance Read, ACC-26/27 print caption | Budget Variance PDF, authenticated curl and rendered inspection | The caption repeats the organization line and omits the explicit report currency. Rows have fiscal period and currency symbols. Evidence `retest-2/reporting/budget-variance.pdf-text.txt` and `retest-2/reporting/retest-summary.txt`. | BOSS `9bf3ca5f`: the print caption has its own name (`printCaptionText`), so Budget variance keeps its budget caption, and names the report's currency. Retest: AccountingBudgets (html-print: the organization once, USD). November 16 rendered PDF showed one Accounting Demo Company · USD caption, followed by the budget name, period and revision. `restart-2026-11-16/budget-variance.png`. |
| ACC-UI-038 | P3 / verified fixed | Finance AR, ACC-08/31 missing retained print | Batch downloadPrintedInvoice, authenticated curl | Both selected outputs return PDF and outsider receives 403. Substituting a known unselected invoice ID under that same operation returns HTTP 200 with no attachment or invoice data, leaving the missing-output caller without a refusal status. Evidence `retest-2/batch-print-excluded.json`. | BOSS `9bf3ca5f`: a batch print the batch did not make answers 404 with its reason. Retest: AccountingReceivables. November 16 exact links returned two authorized PDFs and two outsider 403s; known unselected invoice under the same operation returned 404 with no PDF bytes. `restart-2026-11-16/batch-scope.json`. |
| ACC-UI-039 | P2 / verified fixed | Scoped Finance Admin, ACC-06 dated rate | Material Currencies → Add exchange rate, 1280 × 720 | In Company, enter EUR to USD 1.125 for November 15 with source and reason. The form is available through Save dated rate, then refuses because exchange rates need finance administration of every organization. The identical valid input saves as instance admin. A scoped administrator learns the grant requirement only after preparing the rate. `restart-2026-11-16/live-browser.txt`. | BOSS `e8f9af58`, Mantle `f758c82f`, framework `6517a8b2f` (user decision, 2026-11-16: an action the user lacks the authority for is shown disabled with its reason, not hidden, except where hiding saves space or the record's state rules it out): `get#RateAccess` answers ratesAdmin's rule without refusing, and Currencies' Add exchange rate and Import rates are `disable-condition` with Mantle's reason, a new attribute of `link` and `container-dialog` in every mode (the terminal draws such an action dimmed and focusable, its reason on the hint line and on Enter). Accept selected, a row-selection action, keeps the server's refusal. Retest: AccountingAccess (the disabled writers and reason for finance.admin, the dialogs for a system administrator); moqui-core and moqui-tui tests of the attribute. Refinement 4 live retest. Finance Admin's two Material controls were disabled with the instance-wide grant reason available on keyboard focus. Enter opened no dialog. In the actual TUI the reason was shown on focused Add exchange rate and Enter opened no form. Instance admin saved the synthetic dated EUR/USD 1.125 quote and opened the CSV import dialog. `refinement-4-retest-2026-11-16/{live-browser.json,terminal-result.json}`. |
| ACC-UI-040 | P2 / verified fixed | Finance Approver, ACC-18 credit-hold notification | Actual TUI, Approvals → Summit Retail | Focus the notification naming BOSS_ACCT_SO_HELD. Right says “Nothing to open on this row” and F10 has no row action. The same role opened Order Detail directly, released the hold and AR could see the reason. An approver must find the order again to act on the notification. `restart-2026-11-16/terminal/ACC-18-notification-row-actions.txt`. | BOSS `18d17a11`: the browser's title posts openNotification, and the terminal never opens a row by a post (TUI.md); in tui the title of the center's rows (an app's Approvals mounts it) and of the tray's panel is a link to the record, which Right and Enter open. Opening it there leaves a notification unread until Mark read; an approval leaves by its decision. Retest: Notifications (the panel and the center in tui; fails on the old screens). Refinement 4 live retest. Finance Approver focused the original Summit Retail notification in the actual terminal. Right and, after Back, Enter each reached Accounting Order Detail for BOSS_ACCT_SO_HELD in Company. The focused Notifications regression also passed. `refinement-4-retest-2026-11-16/ACC-UI-040-approval-tui.txt`. |
| ACC-UI-041 | P2 / verified fixed December 5 | Finance Admin and Treasury, ACC-21/10 action menus | Material Close period and Payment detail, 1280 × 720 | On a closed period or payment detail, the visible More button is announced as “Expand.” Reopen period exposes both a wrapper and a nested button with that name. Enter on the outer row left the form closed, while clicking the nested button opened it. The accessible menu name omits its purpose and keyboard operation depends on reaching the inner control. `restart-2026-11-16/live-browser.txt`. | Framework `6517a8b2f`: Quasar names a dropdown labelled through its slot "Expand"; the button-menu gives `toggle-aria-label` its text, and a menu row is `tabindex="-1"`, so focus reaches the item's own button or link (no outer row whose Enter does nothing). Retest: moqui-core containers_links_and_labels and the goldens. Refinement 4 live retest. More is the accessible name on both close and payment detail. Enter → Tab reaches the inner button, and Enter opens Reopen period or the payment cancellation review. The browser accessibility tree still exposes two Reopen period buttons. The outer q-item has role button and tabindex -1; Enter on it after programmatic focus still opens no dialog. Normal Tab navigation is corrected. The accessibility tree should present one operable Reopen period action. `refinement-4-retest-2026-11-16/live-browser.json`. |
| ACC-UI-042 | P2 / verified fixed | Insights Finance, ACC-32 report options | Material Insights → Reports → Trial balance → Options, 1280 × 720 | Start with Organization blank and select Ziziwork Retail & Wholesale. Fiscal period has no choices when opened or searched for 2026-11. Open carries Retail and no period. The same actor can choose Ziziwork Retail 2026-11 on the Accounting report. Starting in Insights requires a second visit to the report's own filters to open the intended month. `restart-2026-11-16/live-browser.txt`. | BOSS `d5edead1`: the periods were read once for the organization the form opened with; the fiscal period is a `dynamic-options` drop-down on `periodChoices`, which answers the chosen organization's periods through get#ReportOptions (another organization refused), depending on the organization field. Retest: InsightsCatalog (Retail's periods, none, another refused). Refinement 4 live retest. Starting blank in Material Insights Options, choosing Retail offered Ziziwork Retail 2026-11. Open carried both ORG_ZIZI_RETAIL and BOSS_SAL_TP_2026_11 and displayed both selections. Back reopened Options, and changing the organization to Returns Center cleared the selected Retail period. `refinement-4-retest-2026-11-16/live-browser.json`. |
| ACC-UI-043 | P2 / verified fixed | Finance GL and Read, ACC-22 | Fixed assets book and register, Chromium | Disposed forklift still labels USD 24,000 as net book value. Its journal, filtered register and both current financial totals reconciled to zero. | BOSS fixed-asset presentation. [Book and reports](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/asset-disposal.json) · [Disposal and reversal recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/asset-book.json) |
| ACC-UI-044 | P2 / verified fixed | Finance Read following an invoice, ACC-29 | Commons Notifications, Chromium | Two genuine record-discussion Updates both reopened Notifications with “This notification has no link.” The permitted invoice displayed the note and reply. | Commons record-follow notification destination. [Duplicate navigation attempts](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-invoice-updates.json) · [Note and reply recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/invoice-follower.json) |
| ACC-UI-045 | P2 / verified fixed | Finance AR makes a linked customer credit, ACC-07 | Receivables invoice detail, Chromium | The enabled Finalize invoice control asks AR to confirm before reporting the separate INVOICE_APPROVE requirement. The independent approver approved the same USD 5 credit. | BOSS credit approval action. [Role readbacks](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/accounting-branch-actions.json) · [Independent approval recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/credit-approval.json) |
| ACC-UI-046 | **P1 / fixed and verified** | Finance AR, ACC-19 | Reminder run and local SMTP | A definitively rejected delivery had been counted as sent. The corrected run counts a 550 as Failed, keeps an uncertain final answer Sending for settlement, and retries a confirmed failure without a duplicate accepted message. | Mantle Collections and its regression. [Local SMTP/Chromium readback](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-dunning-transport.json) |
| ACC-UI-047 | P2 / verified fixed | Finance AR, ACC-07/08 repeat print | Receivables → Invoice batch → Print and both original download links | Reprinting unchanged HTML regenerated the PDF at its previous path. Reopening the first operation returned the second print’s SHA-256. Extracted invoice text and USD 125 total matched. Independently issued and sent versions preserved distinct footer text after reload. | Mantle get#InvoiceOutput and the batch download. [PDF comparison](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/remaining-finance-screens.json) · [Original link recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/batch-prints.json) |

Source concerns to carry into execution, without treating them as observed defects:

- Shared context branches and inherited children can differ from the visible tab menu; pair direct route/transition
  probes with actual owning-app positives. Reused invoice tabs and bill outputs need explicit direction checks.
- Duplicate menu indexes: root Approvals and Inventory (9), Payables LegacyMatches and PaymentRuns (4), Settings
  CostingPolicies and MatchPolicies (8). Tax defaults to TaxStatements (index 3), not its first item, and
  FixedAssets lists DepreciationRunDetail as a menu item. Inspect actual navigation order before proposing a
  correction; a source index alone is not evidence of a confusing rendered menu.
- Durable settlement/payment reviews, unknown outcomes, issued evidence and resumed runs require visible recovery
  checks beyond a normal happy path. Outputs, selected-value labels and search counts are part of financial scope.
- Home mixes independently loaded sources and counts receivables, payables and bank balance in the base currency
  only (`Home.js` filters other-currency bank rows); reports mix live data with stored closed-period summaries.
  Inspect basis and incompleteness explanations.
- impl-manufacturing F121, carried in impl-accounting §7 "Later" (not impl-accounting's own F121, a fixed date
  finding): with `postingGuardEnabled`, the legacy `repost#AssetReceipt` under a hard lock unposts and deletes the
  posted transaction and its new posting lands unposted in the error journal. Current Mantle
  `PostingGuard.assertMutable` still returns early for an unpost, so the source suggests it is open. It is an input
  for ACC-21's hard-lock branch (Mantle owns the fix), not an observed finding or authorization for historical repair.
- Documentation lags source: impl-accounting §7 still lists ProductionCostClose/CostingPolicies, MyFinanceWork's
  cost-close entry and the production WIP/cost-close close checks as later, though impl-manufacturing P15 and
  Mantle's `ProductionCostingData` built them; AccountingImplementation's verification list, "No route fixtures" and
  demo users are out of date (§3 reconciliation). Record further source-to-design differences when encountered; do
  not turn them into feature expansion.

### Bounded batch record

| Batch | Scope | Evidence / verification | Outcome / continuation |
| --- | --- | --- | --- |
| Plan — 2026-11-10 | Coordinator plus two read-only research subagents: Products pattern, current Accounting inventory, workflows, fixtures, permissions, tests and historical deferrals | Source/document inspection only; no live runtime, tests, outputs or financial mutations | Initial plan written; all ACC activities pending |
| Plan check — 2026-11-11 | One read-only pass against screens, data, services, specs and suite registrations | Confirmed 134 local definitions, the route/default tables, 23/1 regression and 3/19 acceptance files and budgets. Corrected the role table to the seeded grants, each activity's actors and fixture IDs, the Manufacturing cost-close route, Approvals topics, the Retail scope of ACC-24/30 and the F121 citation; condensed §2/§5 to Accounting specifics; added fixture consumption and an eighth wave so ACC-21 follows its blocker activities | No runtime, test or application change; all ACC activities pending |
| Cross-review reconciliation — 2026-11-11 | The five companion reviews reconciled with one another and with source: handoff sides, shared fixtures, prepared identities, the shared-runtime disposition and the method wording | Source and document inspection only | Added the prepared Retail finance identities and the handoff table (ACC-32); ACC-24 and ACC-28 keep only Accounting's side; all ACC activities pending |
| Review bootstrap and first live batch — 2026-11-15 | Framework `3ac4acf2a`, BOSS `4201e09f`, Mantle `1583f1c9`; release SHA and actual runtime in `environment.json`. Fresh loopback BOSS and Mantle, `accounting.localhost:57821`, cluster loopback 57822, America/Chicago, captured mail, installed Chromium. | Shell sandbox refused localhost bind; local listener started with host execution. Demo loaded November 15. Restored PDF backend by restarting the same database on the same ports. Material browser measured 1920 × 1080, 1280 × 900 and 390 × 844; actual TUI, Standard/output, and independent curl sessions. | Initial exercises and findings above; browser and output work continued by wave. Commerce demo logged absent PASS starter in this BOSS instance. |
| Focused acceptance — 2026-11-15 | Accounting server and client acceptance on a separate fresh Mantle+BOSS scratch runtime. | `./moq accept mr-boss --nobuild --spec AccountingScreens,AccountingAccessWalk,AccountingServerStatic`: 19 features in 3 specs passed. Separate invocation selecting the 19 Accounting client walks listed in §5: 29 features passed, plus 16 bootstrap fixture features across 14 specs. No failures or skips. See `acceptance/` logs and JUnit. | The acceptance listener stopped. Results support the corresponding activities and supplement the harness browser and actual TUI evidence. |
| Live Accounting review — 2026-11-15 | ACC-01–29 and 31–32 in the agreed waves, with independent terminal, cost-close and acceptance work. All actors and records used disposable demo data. | `browser-review.txt`, `terminal/`, `transfers/`, `wave6/`, acceptance evidence above. Checked Material light/dark, measured representative widths, Standard Trial balance, actual terminal actions, curl multipart and exact output bytes. Posting and retry steps recorded by activity. | 20 findings registered, with branch and mode gaps per activity. Original invoice prefix and Finance Admin scope restored; Finance Read's light theme and the browser viewport override restored. Stopped the Accounting and dedicated cost-close listeners. |
| PASS handoff — 2026-11-15 | ACC-30 in separate local BOSS/Mantle/PASS runtime on loopback 57831, cluster 57832, test link bridge 57833. Retail finance roles, demo portal and hosted test gateway. | `portal/acc-30.md`, `portal/environment.json`. Captured pay link and incoming supplier bill crossed the public and internal surfaces. Retried malformed and duplicate file inputs and tested authorization. | Main and portal shared revisions, but their databases were independent. Portal listeners and the temporary link bridge stopped. Live phone override gave the measured desktop size, as recorded in ACC-30. |
| Refinement — 2026-11-15 | Refinement pass over ACC-UI-001–021 in three batches, started before the review pass ended (§7): blockers (004, 005, 006, 009, 018, 021); wrong records, links and misleading statements (003, 010, 012–017, 019, 020); presentation (001, 002, 007, 008, 011). Owners: framework (001, 004, 006–008, 021), Mantle (010, 012–014, 016, 019), BOSS (the rest and the screens of the Mantle items), PASS (018). | Focused regressions as each finding's retest names, all passing: mr-boss AccountingAccess, AccountingOutputs, AccountingReceivables, AccountingReporting, AccountingFixedAssets, AccountingValuation, AccountingProductionCostClose, AccountingBudgets, AccountingPayments, RecordFiles, InsightsCatalog, SalesReportCatalog, MaintenanceEquipment, ManufacturingWorkCenters, MaintenanceStack; mr-mantle AccountingBudgets, AccountingFixedAssets, AccountingValuation, AccountingInternalTransfers, ProductionCostClose, AccountingPaymentOutput; mr-pass Portals; client PortalHttp, AccountingReceivablesWalk, webroot WebrootVue.qvt.static; cargo test of the PDF slot and moqui-tui; acceptance AccountingReturnsWalk; `moqui lint --screens` with no new sites. Live: a framework-only runtime on an empty database (`target/`, port 8095) took the empty-database reboot and served `/fop/apps/gallery/Landing` as a PDF on its first boot; listener and database stopped, runtime removed. Not retested live: the browser and terminal walks of the other findings, the 390 px card title and a PASS-linked runtime (their regressions stand in). | Commits: framework c0e90ab58, 6bb1915f7; mr-boss 52574f52, bfb76bf4, 4dfa96db; mr-mantle 90f053ca; mr-pass 9fe9f57, 2034673. Not built: a match default from a portal bill's submitted order (019), a browser-zone fallback for an account with no zone (002). Every activity stays `exercised / partial` with its open branches for the next review pass. End of pass: `./moq test-apps` 4697 of 4698 server and 39 of 39 client features (mr-pass SubmitForm's rate-limit count failed under the full parallel run and passes alone and in mr-pass's suite; it uses nothing changed here); `./moq test-framework` all passing except one cargo test lost to a port another test held, which passes alone; `./moq accept-all`: every component acceptance suite passes; of the Rust opt-in tests gate2's restart test lost port 2222 (passes alone), and the gallery TUI snapshots and gate3's screen builder test fail the same with this pass's changes taken out (left for their owners). |
| First fixes retest and continuation — 2026-11-15 | Framework `c0e90ab58`, BOSS `bfb76bf4` (scope/PDF in `52574f52`), Mantle `90f053ca`, PASS `9fe9f57`. Rebuilt release with `CARGO_BUILD_JOBS=4 ./moq build --release -j 4`; SHA-256 `f748a010b56afdb3dba5e67e672f7ce5d2a0f89099d48e6b453c36dc8173cd1f`. Fresh BOSS runtime at `accounting-retest.localhost:57821`, separate PASS and Retail cost-close fixtures. | `retest-2026-11-15/` contains source revisions, browser observations, actual TUI transcripts, curl receipts/PDFs and focused regression/acceptance logs. 149 focused features passed across BOSS, Mantle and PASS, excluding fixture bootstrap. | All three original work blockers passed, along with 13 other fixes. Continued setup, quick create, batch, lock, asset, valuation, cost, tax and portal recovery checks. Five earlier findings still reproduce and five new ones are recorded, including selected CSV export. Restored scope, theme, viewport and temporary portal settings. The immutable hard-lock fixture is confined to its disposable database and all review listeners stopped. |
| Refinement 2 — 2026-11-16 | ACC-UI-022–026 from the retest, blockers first: 025 (P1) and 022 (a regression of the ACC-UI-009 change), then 026, 023 and 024. Owners: BOSS (022, 025, 026), framework (023 terminal forms, 024 terminal message line). | Focused regressions as each finding's retest names, passing: mr-boss AccountingAccess, AccountingReceivables; moqui-core TUI form hide test (fails on the old template); moqui-tui tests. HTTP status of 022 checked with an uncommitted client spec against a fresh `--serve` fixture server. | Commits: mr-boss 85ae6926, 1e7fee79; framework in the next row's run. ACC-UI-001, 002, 007, 008 and 011 still await their retest on the presentation batch. |
| Second live retest and continuation — 2026-11-15 | Framework `5cee8551e`, including `6bb1915f7` and `3a76f297c`. BOSS `88407102` with `4dfa96db`, `85ae6926`, and `1e7fee79`. Mantle `90f053ca`, PASS `2034673`. Rebuilt release `CARGO_BUILD_JOBS=4 ./moq build --release -j 4`. SHA-256, actual runtime, clock and ports in `retest-2/environment.json`. | Fresh BOSS and Mantle with captured mail. Material, actual TUI, Standard, curl transfers and rendered reporting PDF evidence in `retest-2/`. AccountingAccess/AccountingReceivables/AccountingReporting 37 passed, AccountingReportsWalk 3 passed, AccountingReceivablesWalk 1 passed. Those 41 exclude fixture bootstrap. | Live retest of all 10 corrections, including the remaining 1099 narrow history issue. Continued account/fiscal, numbering, batch printing, settlement recovery, ACH returns, OFX/BAI2 and bank rules, recurring, report comparison and evidence version branches. New ACC-UI-027–038. Restored light theme, viewport, Standard numbering and active schedule. Ended the temporary matching rule and synthetic schedule. Stopped all review listeners. |
| Refinement 3 — 2026-11-16 | ACC-UI-027–038 from the second retest, blockers first (031, 032, 033), then 027, 029, 030, 034, 035, 036 and 028, 037, 038. Owners: BOSS (029–033, 035 screen, 037, 038), Mantle (027, 034, 035), framework (028, 036). ACC-UI-035 by user decision: the prefix on the standard sequence, no enforced sequence. | Focused regressions as each finding's retest names, passing: mr-boss AccountingCollections, AccountingSettlement, AccountingReporting, AccountingBudgets, AccountingReceivables, AccountingAccess, AccountingOutputs; mr-mantle AccountingControls, AccountingBankReconciliation; moqui-core TUI button-menu test (fails on the old template); moqui-tui tests. | Commits: mr-boss 85b32334, 9bf3ca5f, b8e3505f, 3adfad06 (the screen lint's reading of two refusal patterns); mr-mantle 7f91a30a, b35008a4; framework 80b787e63. AccountingSettlement's stale-review contract changed (033). End of pass, the three suites run side by side from 20:13 to 21:08 America/Chicago on 2026-11-15 (02:13 to 03:08 UTC on the 16th): `./moq test-apps` 4698 of 4704 server features (2 failed, 4 skipped) and 39 of 39 client features; `./moq test-framework` all passing except one cargo test; `./moq accept-all` 1254 of 1269 server acceptance features (5 failed, 6 skipped behind them, 4 ignored), 373 of 375 client features (2 skipped), and three Rust opt-in tests failing. No failure is from this pass. Date boundary, 6 features: PeopleTime's missing-time reminder in test-apps, and in acceptance PeopleExpensesUsable (the advance), PeoplePayAssignmentsUsable (the salary and structure from a date, and Employee360's Compensation region), ProjectsTui (My time) and TimeWalk (the other screens). They fail from 18:00 to midnight America/Chicago, when the UTC day is the next one (on this Sunday the next week too): all six passed in the first refinement's end runs before 18:00 (16:56 and 17:09), the same six failed in the second refinement's runs at 18:51 and 18:57, before any commit of this pass, and PeopleTime fails again at 21:21 in a run of it and SalesAccess only. The errors that name a cause name a date (`APPLICATION_DATE_INVALID`, `STRUCTURE_NOT_PUBLISHED` on that date, "That week is submitted"). Left for their owners. Spec interference, 1 feature: SalesAccess's registry check found a third holder of `SALES_OWNER_CHANGE`, the `SWS` fixture group of mr-mantle's SalesWorkspace spec, which ran ahead of it on the same worker; it passes in that two-spec run, and this pass touches neither spec nor the permission's data. Load, 1 cargo test: `rtc::cascade::losing_the_leg_node_ends_only_its_legs` (the leg node did not start in time beside the other two suites); the first two passes' framework runs each lost a different single test of that binary, and `./moq test-framework` run by itself afterwards passes whole. Known, failing the same in the first two passes' runs: gate2's restart test lost port 2222 to another test of its binary, gate3's screen builder test, and the gallery TUI snapshots; the gallery test passes alone on the current tree with its owners' snapshots (framework a8565206c), so this pass's terminal change leaves no snapshot difference. |
| Restart setup and Waves 1–2 — 2026-11-16 | Existing release framework `c63589717`, BOSS `824d344f`, Mantle `755b7116`, PASS `6b45a26`. Separate fresh BOSS/Mantle over 57821 and embedded cluster over 57822. America/Chicago. User also requested a fresh embedded DB for the checkout. | `restart-2026-11-16/{environment.json,workspace-db-load.log,workspace-db-backup.txt,live-browser.txt,setup-import-and-scope.json}`. Checkout load of seed, seed-initial, install and demo reported 21,091 records. Original cluster retained under `runtime/db/embedded-before-20261116-122817`. | Setup, journal, issue, selected outputs, changed settlement and payment lifecycle exercised. Scoped Finance Admin was correctly denied instance-wide writes; the rate form still invites the out-of-scope write (039). Original Company prefix and the active-scope preference were restored. |
| Restart Waves 3–5 — 2026-11-16 | AP, Match, Approver, Treasury, Read and AR in Standard/TUI and exact curl. Local `moqui test --serve` capture fixture on 57824. | `restart-2026-11-16/{banking/acc-11-17.md,terminal/review-summary.md,mail-fixture.log}`. Accounting run output, ACH reversals, imports and reconciliation, collections, capture and recurring schedule replay. | In-memory-only test mail verified. Main runtime's capture flag was ignored and its reserved-address test queued. The Approval notification lacks its TUI handoff (040). Existing grants kept after automatic review rejected unconditional API artifact access. Temporary Positive Pay settings restored and bank rule ended. |
| Restart Waves 6–7 — 2026-11-16 | Finance GL, Tax, Read and scoped Retail Approver in TUI/Standard and report curl. Close blockers reviewed and resolved before the Material close. | `restart-2026-11-16/{verification/restart-summary.txt,live-browser.txt,budget-variance.png,close-completed.jpg}`. Close and reopen by distinct roles. | Retested caption and GL return; comparison export and terminal message each retain a presentation issue. Material action menu accessibility finding 041. |
| Restart Wave 8 — 2026-11-16 | AR and Read return/record evidence. Separate BOSS/Mantle/PASS test runtime on loopback 57831. Insights Finance handoff. | `restart-2026-11-16/{live-browser.txt,portal-supplier.json,portal-client.log,terminal/review-summary.md,cleanup.txt}`. Actual PASS browser plus curl. Light theme and viewport override restored. No review listener remained open. | Public pending and bill intake were verified with hosted test and supplier fixtures. Portal browser measured 1280 px; focused 390 px checks passed separately. Insights fiscal option finding 042. |
| Restart focused checks — 2026-11-16 | Existing release, `--nobuild`. Mantle AccountingSetup/BankOutputFiles/PaymentMethodServices; BOSS AppOrganizationFilters/AccountingAccess/AccountingPaymentFiles/AccountingReporting and staged AccountingProductionCostClose. AccountingAccessWalk, AccountingSetupWalk, AccountingCloseWalk and AccountingPaymentRunsWalk. PASS PortalHttp. | `restart-2026-11-16/verification/restart-summary.txt` and `portal-client.log` record commands and outcomes. 93 focused features passed, one failed, fixture startup checks excluded from the total. | AccountingSetupWalk creates a new organization as instance admin without assigning the Finance Admin's `PrtAgent` relationship. Expected new scope enforcement returns 403 and the test times out. The seeded, scoped Startup activation passed live. Full suites remain for refinement. |
| Refinement 4 — 2026-11-16 | The restart's findings in the user's order: ACC-UI-040, 042, 039, the residuals 030 and 028, 041, and the AccountingSetupWalk fixture. Owners: BOSS (039 screen, 040, 042, 030, the walk), Mantle (039's get#RateAccess), framework (039's disable-condition, 041, 028's message text). User decisions: 039 shows disabled with the reason rather than hiding, and the same for other authority-hidden actions except to save space (a survey of the apps is recorded with the user); 041's framework change; 028's footer cut stays. | Focused regressions, passing: mr-boss Notifications, InsightsCatalog, AccountingAccess, AccountingReporting; moqui-core an_action_disabled_for_a_reason_shows_it_and_does_nothing, cached_templates_get_request_and_row_specific_disabled_controls, containers_links_and_labels, a_message_across_lines_is_one_line and the screen goldens; moqui-tui tests; cargo lint. Acceptance: AccountingSetupWalk alone, passing (it is the one changed). | Commits: mr-boss 18d17a11, d5edead1, e8f9af58, 2258d1a3, 2d6d18c6; mr-mantle f758c82f; framework 8cfb16eb3, 6517a8b2f. The walk's organization gets its finance administrator through Admin's addMember (PrtAgent). The suites (test-apps, test-framework) follow this batch. |
| Refinement 4 live retest — 2026-11-16 | Rebuilt release with `CARGO_BUILD_JOBS=4 ./moq build --release -j 4`. Framework `6517a8b2f`, BOSS `3eb52ce4`, Mantle `f758c82f`. Fresh disposable BOSS/Mantle fixture on loopback 57821, separate test databases, America/Chicago. Built-in Material browser, actual 120 × 40 TUI, and scoped Standard output via curl. | Evidence in `refinement-4-retest-2026-11-16/`. `./moq test mr-boss --nobuild --spec Notifications,InsightsCatalog,AccountingAccess,AccountingReporting --db snapshot`: 45 of 45 passed. `./moq accept mr-boss --nobuild --spec AccountingSetupWalk`: 1 of 1 passed. | Verified 030, 039, 040 and 042. 028 normalizes the count but still repeats both notices. 041 fixes the More name and Tab order, and its outer action still appears in the accessibility tree. The setup fixture's Finance Admin completed activation. Both review listeners stopped. Only this review record changed. |

For each execution batch append: its pass (review or refinement); actor and fixture identities; source and binary
revisions; runtime, clock and modes; activities and branches attempted; findings and owning layer; important
before/after evidence; persisted outcomes and inspected artifacts; exact checks, results and skips;
design/implementation updates; commits when made; temporary grants, settings and policy rows restored; unresolved
continuations. Keep notes bounded and refer to evidence files rather than pasting logs or tokens.

**December 5, R8 links follow-up.** The report prints (TrialBalance, GeneralLedger, BudgetVariance and the reports of AccountingReportParts) link to the report's own print view with its options; InvoiceDetail's and BillDetail's Print is the print screen's sharedLinks link in html-print, where it was the html page at a /apps address; the print screens build their own qvt and tui link with the resolver (084e904e; AccountingOutputs checks BillDetail's, BillPrint's and JournalEntryDetail's). Download PDF stays a `/fop/apps` URL built from the sharedLinks path: `/fop` has no resolver form. RecurringInvoices' Manage in Sales is a //Sales path (d8463623). The report prints other than the checked ones wait for the activity retest.

## 7. Decisions

- **Planning record and method:** planning only, written 2026-11-10, checked against source and reconciled with the
  four companion reviews on 2026-11-11; no runtime, walkthrough, test, build, application change or commit, and every
  activity pending. Products' seven-part structure; §2 and §5 keep only Accounting specifics and link the guide and
  Products for the generic method (user decision, 2026-11-11); earlier reviews' statuses, authorizations and
  exceptions do not carry over.
- **Source and handoffs:** current mounts, services and grants govern scope, and older records are reconciled here
  without being rewritten. Each side of a cross-app handoff is exercised once, by the activity the handoff tables name
  (ACC-32 here); the other review opens it only as far as the handoff.
- **Financial basis:** record organization, dates, currency and authority in each receipt. Use disposable local data,
  captured mail, synthetic gateways and local bank/tax files. Review a business operation's full result, including
  retained reviews, partial outcomes and repeated requests.
- **Wave order (2026-11-11 check):** eight waves rather than Products' seven, so ACC-21's close follows the
  activities that resolve its blockers (22–26) and closes `BOSS_ACCT_CLOSE_PERIOD` only after nothing else posts in
  it; ACC-27 then explains the closed and open periods. Activity numbers are unchanged.
- **Report ownership:** ACC-27 owns the catalog, the ledger/statement reports and the Accounting entry to Sales’ SalesAnalysis; Aging,
  InvoiceReconciliation, StockTransactions and BudgetVariance belong to the activities whose data they explain, so
  ACC-27 stays one bounded batch.
- **Retail scope:** ACC-24 and ACC-30 use the prepared Retail finance identities (§2), or for ACC-30 a disposable
  portal site for `BOSS_ACCT_ORG`, because the demo finance users serve `BOSS_ACCT_ORG` only while the requested runs
  and the portal demo are Retail's.
- **Modes and completion:** Material is the visual target; actual TUI and brief Standard/output checks stay explicit.
  PASS is a bounded browser handoff. Completion needs evidence for the selected activities, resolved or accepted
  findings and a candid ledger of what remains; a source inventory or passing suite is not a usable workflow.
- **Phases (user decision, 2026-11-11):** a complete review pass with concurrent agents comes first and corrects
  nothing; all findings are triaged together and addressed in a separate refinement pass (§2).
- **Refinement before the review pass ended (user decision, 2026-11-15):** the review pass stopped on its blockers, so
  ACC-UI-001–021 were corrected first, blockers first, without the companion reviews' registers; the open branches stay
  in the ledger for the next review pass. ACC-UI-020's outcome: Insights offers a route only to a viewer who can open
  its app, and the demo finance readers of Insights and Manufacturing have the Accounting app.

### Execution setup dispositions

The user decided every setup question on 2026-11-11. Record the actual values (instances, paths, ports, hostnames and
dates) in the first live batch and whenever an instance is added, as Products did:

- **Bootstrap and instances (decided):** the release binary, embedded Postgres and disposable databases throughout.
  The coordinator decides which agents share an instance and which get their own, and when (major data staging or a
  conflicting setup), and starts further instances on the fly on free non-default ports with their own hostnames (user
  decision, 2026-11-11). Record each instance's runtime and database paths, linked components, loaded demo data and
  any selected fixture specs; listener ports and hostnames.
- **Shared runtime (decided):** the coordinating agent decides whether the five reviews share one runtime and
  manages the concurrent agents, the cross-review order and the restore of Retail-wide changes (§2).
- **Dates and zones (decided):** the real clock in the machine's current zone, recorded with the load and execution
  dates, and no DST or second-zone checks; rows recreated relative to execution, and closing and month work back-dated
  into periods that ended before now (user decision, 2026-11-11).
- **Tool capability:** measured viewports, terminal keyboard and Chromium/PDF. 200% browser zoom is not checked
  (user decision, 2026-11-11).
- **Posting and mutation extent (decided):** postings and temporary setting, grant and policy changes in the
  disposable runtime are allowed (user decision, 2026-11-11); the coordinator sequences them and restores the changes.
- **Prepared fixtures (decided):** prepared users and records may be created for testing (user decision, 2026-11-11):
  the Retail finance identities (§2), a multi-organization user, a held bill, a Projects billing editor, an approved
  `BOSS_ACCT_ORG` standard cost, valuation/production close blockers and a second currency's documents.
- **Acceptance selection.** The November automation-selection and test-cadence decisions (user decisions, 2026-11-11 and 2026-11-27) are superseded by §5 and the current repository rules: use those when selecting any later run.
- **Commit checks.** Follow the current pre-commit checks for the files changed (§5).

## Live review · December 4, 2026

Framework `5ecb33cae`, mr-boss `e8a8f1d9`, Mantle `8bf3624c`. A fresh disposable demo database was loaded with local email capture. The review used named roles in Chromium at 1920 × 1080 unless a different size is stated. [Run receipts](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/ACC.md).

The Payables map comparison used a synthetic point on Accounting Demo Supplier. Finance AP opened the named map from a bill, saw the recorded coordinates and returned to the same supplier. Demo Consultant, Demo Contractor and Accounting Demo Freight had no View map action in this fixture. [Map receipt](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/ACC-mapped-supplier.png).

| Activity | December outcome | What was observed and what remains |
|---|---|---|
| ACC-04 | exercised | finance.gl opened posted journal 100000 from the first ledger page, saw its posted state and audit history, and returned to the same page of entries. December spot check passed. |
| ACC-05 | exercised | john.doe saved a write-off tolerance of 5 and toggled self-approval. After reload the toggle remained On and the tolerance remained 5. Original Off and blank tolerance were restored and reloaded. finance.admin had no self-approval radio control. |
| ACC-11 | exercised / partial | finance.ap placed a hold on the $240 BOSS_ACCT_BILL_REVIEW and asked for release. finance.approve independently released it. After reload the bill showed Received and its hold history named Finance Approve with the reason “Evidence reviewed.” Final bill approval remains open. |
| ACC-14 | exercised / partial | finance.ap and finance.approve compared proposed run 100000, its $120 included bill and excluded suppliers. The independent approver approved it and the reloaded header showed Approved. Treasury execution, files and recovery remain open. |
| ACC-21 | exercised / partial | finance.admin saw a $125 invoice and a payroll bank-line blocker alongside 14 clear checks. On staged closed October 2025, Tab then Enter and pointer both opened Reopen; Escape preserved Closed. ArrowDown focused the wrapper and Enter closed the menu without opening the form. ACC-UI-041 remains P2. |
| ACC-25 | exercised / partial | finance.tax ran 1099 preparation for FY2026 in the actual 120 × 40 terminal. One $750 statement was made, one vendor failed and two were not reported. The footer duplicated the counts and clipped the end. Messages showed the full reason that Demo Consultant had no taxpayer identification number. ACC-UI-028 remains P3. |

## December 5 release verification

- **ACC-UI-028.** Finance Tax prepared FY2026 in the actual 120 × 40 terminal. The footer and Alt+M history each displayed the count once (1 made, 1 failed, 2 not reported) and the full Demo Consultant warning once, including “no taxpayer identification number”. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/tui-1099.txt)
- **ACC-UI-041.** At 1280 × 720, Finance Admin opened More with Enter. On closed period `BOSS_ACCT_CLOSE_PERIOD` the accessibility tree exposed one Reopen period button. Tab and Enter opened the reason form. On proposed payment `BOSS_ACCT_GW_RECOVER`, Tab passed Edit draft and reached the single Cancel payment button. Enter opened the cancellation review. Escape dismissed each form. The closed period and proposed payment remained available. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/keyboard-actions.json)
- **R8.** Genuine print windows preserved the Accounting Demo Company and report options for Trial balance, General ledger, Balance sheet, Income statement, Cash flow, Partner ledger, Retained earnings, Financial ratios, Account balance and Posted summary. The budget filter selected `BOSS_ACCT_BUDGET` on the Budget variance PDF. Period, receivables invoice and supplier bill print links opened their standalone documents. The administrator followed Manage in Sales on Recurring invoices. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/README.md)

## December 5 activity and branch audit

The December continuation’s 219 entries excluded Accounting. All 32 Accounting activities have a recorded primary outcome across the ledger, including role and terminal evidence from November. The 19 individually selected Chromium scenarios added 29 passing features, using two private Accounting databases. An additional access walk passed 15 features. The 12 supporting families in §3 are cross-referenced to the same numbered activities. The 16 named owner rule specs also passed 201/201. Each row below names its witnessed branch and the boundary of that evidence. [Browser scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/browser-scenarios.json) · [Transaction readbacks](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/accounting-transactions.json) · [Access scenarios and recovery rules](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/accounting-rules.json)

| Activity | Verified transaction or outcome | Remaining branch or evidence boundary |
| --- | --- | --- |
| ACC-01 | Finance AR saved and reapplied its USD receivable find. At 390 px AR, AP, GL and Treasury each left their permitted quick-create form and reopened it blank. November also exercised the actual terminal Today and quick creates. | The four phone forms are scoped to the named roles. |
| ACC-02 | Finance Admin activated a newly scoped organization in Chromium. Startup’s earlier mixed open item import accepted USD 25, refused the malformed neighbor, and reapplied the same file with no added records. After balancing, journal 100053 posted USD 1,275 per side. Finance Read was refused. Two Finance Admin sessions opened Startup’s balanced USD 1,250 activation before either submitted. Both completed and pointed to the same opening journal 100051; reopening retained that single result. | Carry-forward belongs to period close. |
| ACC-03 | GL saw the duplicate-account refusal, saved a unique account and regenerated the same fiscal calendar without duplicating its periods. GL dated account 672000000’s assignment to 2030. Posting review of journal 100102 flagged ACCOUNT_INACTIVE for 2026-12-05, with equal USD 5 lines. The scoped administrator could not change a shared account. On posted account 611110000 the instance administrator’s self-parent edit returned “Account hierarchy would contain a cycle”; changing its class then returned “Account meaning cannot change after posting”. | The source journal named the account and its posted status. |
| ACC-04 | GL submitted a mixed journal batch. Entry 100051 posted, 100052 stayed unposted. Changing its credit from USD 9 to 10 made 100052 ready; a missing reason was refused; the corrected entry alone then posted. Template 100000 remained Published beside draft revision 100051; instantiating the published template produced balanced USD 5 journal 100102. | The initial mixed batch and the second attempt show which member posted in each operation. |
| ACC-05 | Admin saved document and due terms. The copy review into Startup named 498 conflicting entries it would preserve, and the confirmed copy succeeded. Admin chose an organization-permitted demonstration gateway for the masked bank ending 6781; the method showed the gateway after reload. A second Finance Admin changed the source tolerance after the first reviewed 498 conflicts. The open confirmation refused the stale copy and asked for a new preview. The source tolerance was restored and re-read. | Gateway credentials are administered separately. |
| ACC-06 | The system administrator’s mixed dated CSV stored the valid rate and refused the negative row. The local provider proposed rates, one was accepted. After a later CHF/USD rate of 1.27, the original CHF 100 invoice still showed its historic rate and balanced USD 110 journal. | The provider file and currency checks ran on isolated local data. |
| ACC-07 | Finance AR created a linked USD 5 credit from BOSS_ACCT_AR_FINALIZED. Finalize on the credit failed for AR; an independent Finance Approver approved 100051 and its header read Finalized. Earlier receipts cover USD 49 issued PDF, denied download and mixed mail recipients. AR separately issued the same USD 125 invoice with two named footer versions. After the second send, Finance Read downloaded both immutable PDFs; each retained its distinct footer and USD 125 total. Settings were restored. | See ACC-UI-045 for credit authorization and ACC-UI-047 for batch print bytes. |
| ACC-08 | AR billed one approved hour at USD 85; reloading removed the time from the eligible queue. After another session changed one of two reviewed invoices, the capture-only Send queued BOSS_ACCT_AR_FINALIZED and named BOSS_ACCT_INVOICE with STALE_REVISION. Reload retained both results; selecting only the changed invoice afresh queued it. Prior downloads matched the two selected IDs. | The output page queued mail to the local capture, separate from actual external delivery. |
| ACC-09 | AR applied USD 50 once and replayed its retained result. An expired AR preview was refused. An AP operator lost its permission after preview and its open confirmation returned HTTP 403: USD 38 remained unpaid, zero applied. | Both refusal results were independently read back. |
| ACC-10 | Treasury delivered and replayed the incoming receipt. For the two-original-payment return, the first refund stayed delivered; after release of its allocation only the failed original was retried, issuing payment 100077 with the same credit. An independent lost response preserved credit 100079 and reconciled by lookup with no additional gateway refund. | Gateway tests used the local adapter. |
| ACC-11 | AP uploaded and held a bill; a separate approver released and approved it. Selecting a paid bill and BOSS_ACCT_BILL_OVER in Bills → Place hold returned “1 of 2 bills held”, named HOLD_STATE_INVALID for the paid bill and showed BOSS_ACCT_BILL_OVER in Held. | Bills offers a bulk hold. Approval follows the individual bill’s review flow. |
| ACC-12 | AP previewed six units of BOSS_ACCT_BILL_MATCH. Three were supported by PO/receipt 100001, and three explicitly remained unexplained. Link bills confirmed one bill. Finance Match opened its allocations, confirmed Unapply match, saw the success and reopened the bill. The earlier price-hold/independent release and Purchasing-side handoff remain recorded. | PurchasingBillsWalk submitted the Purchasing Match exceptions screen’s Link legacy bills action. A buyer was refused. The matcher attributed the four-unit line tied to one receipt and marked the eight-unit line tied to two receipts from different orders as ambiguous. The accepted screen transition and database assertions cover this branch. [Purchasing match scenario](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/supply/purchasing-scenarios.md) |
| ACC-13 | AP applied the USD 25 advance and reopened USD 55 due. AP also confirmed a USD 12 supplier credit and a USD 9 advance-to-supplier-refund settlement. Finance Admin released only the USD 9 application, and USD 22 unapplied returned from USD 13. A revoked pending confirmation persisted no application. | The receipt preserves incoming and outgoing identities. |
| ACC-14 | Treasury executed the approved run. On a second fixture Finance AP had no Resume. Treasury resumed after the USD 28 freight supplier was already paid on payment 100051/check 5001; that exact payment remained once, three remaining bills shared the new 100102/check 5002, and the run reopened Executed. The November ACH, check, malformed and R03 receipts remain applicable. The same Finance Admin who started a separate USD 670 run attempted approval, received SELF_APPROVAL_DENIED and reopened the run as Proposed. | The two pay-run checks have independent fixture data. |
| ACC-15 | Treasury replayed a mixed import and retained only new bank lines. It created two suggestion rules with the same match text, moved the second from priority 40 above the first at 5 to priority 1 and reloaded the ordering. Test reported one ambiguous USD 250 line and zero reconciliations. | The test interface expressly kept the ambiguous line unchanged. |
| ACC-16 | Treasury finished the zero-difference statement and reopened its detail. The genuine Print document for 100000 showed opening USD 100, cleared in 30, cleared out 5, closing 125 and difference zero. The finished detail offered only Back, Print and finding controls. | Finished-statement reopen and bank-fee creation from an open line are deferred capabilities in §3. |
| ACC-17 | Treasury’s terminal transfer with fee and retry is retained. After depositing USD 3.25 to stored-value account 100000, it confirmed an adjustment of -3.25; reload showed three movements and a return from USD 28.25 to USD 25. The earlier withdrawal and reader refusal remain recorded. | The planned stored-value actions were exercised; dedicated stored-value transfer/reversal is deferred in §4. |
| ACC-18 | AR recorded a USD 10 Granite Peak promise and scheduled its contact follow-up. Today showed “Check Granite Peak promise”; the link opened task 100012. The November terminal also exercised invalid and valid promises, cancellation, and the independent USD 250 credit-hold decision against a USD 100 limit. | Finance released the USD 250 hold on BOSS_ACCT_SO_HELD. Sales Change operator filed change 100011 for 10 → 12 units at USD 25, Sales Approver approved it and the operator applied it. Fresh Sales showed Applied. Fresh Accounting showed one new Credit hold at USD 300 against the USD 100 limit and preserved the earlier release in history. [Sales and Accounting screens](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/ACC-18-changed-release.json) |
| ACC-19 | Finance AR settled an interrupted notice as sent with a note and reloaded its counts; Read had no Settle action. A missing template returned TEMPLATE_INVALID. A local SMTP 550 now leaves zero sent, one failed; dropping the final SMTP response keeps the notice Sending with only Settle. After explicitly settling Failed, a retry delivered once and the final run showed one sent, zero failed. | ACC-UI-046 verified the refused and uncertain live transport branches against the independent Sent settlement. |
| ACC-20 | A missing recurring-invoice template line caused RecurringInvoiceFailed; AR followed its notification to occurrence 100051 and the source template, and Back returned to Notifications. The separate monthly sales-order job for 100052 finished and created child 100053. Accounting showed no automatic invoice for that order. | Different monthly records produced the invoice-failure and order-generation evidence. |
| ACC-21 | The browser resolved both close blockers and closed the period. A named expiring sales exception let the AR operator finalize invoice 100074 under a soft cutoff. The hard cutoff refused both the AR write and legacy repost; existing journal 100066 was unchanged. | The narrow-keyboard reopen prompt and both lock layers have independent evidence. |
| ACC-22 | GL capitalized the van, recorded the partially successful depreciation, and scrapped then reversed the forklift. Current register, ledger, trial balance and balance sheet reconciled. Two class edit forms started from the same forklift version: seven years saved; the stale eight-year form returned CLASS_OVERLAP and kept its inputs. | ACC-UI-043 concerns the disposal book/register label. |
| ACC-23 | The freight charge allocated by weight to two receipts posted once; product and valuation showed it. Following an issue of three out of ten units, the originally submitted allocation returned HTTP 400 STALE_PREVIEW. The next allocation showed USD 7 on hand and USD 3 issued. | The receipt identifies the original and recomputed allocation. |
| ACC-24 | Manufacturing returned, resubmitted and posted cost-close for its work order. Finance approval posted USD 5 of late labor on closed order 100012. No adjustment remained pending, the allocations were posted, and Manufacturing Costs still showed Closed. | The review covered the financial and production views of the same order. |
| ACC-25 | Tax staff simulated Utah tax, finalized a taxed invoice, prepared 1099s, canceled once, then downloaded the retained 1,360-byte CSV. Admin opened two rate-version forms; 6.35% saved, the stale attempt at 6.75% returned RATE_OVERLAP and kept its form. The terminal showed the full missing-tax-ID warning. | Statutory filing remains outside the preparation flow. |
| ACC-26 | GL created and revised a budget, an approver resolved the over-budget bill, and a reader traced its committed amount. Two confirmations reviewed the same new USD 450 draft: the first approved 100000 and the second returned STATE_TRANSITION_INVALID. Reload showed one approved version. Earlier terminal work covers missing reason, an invalid monthly sum and retained revision PDFs. The current revision form exposes account/period amounts and reason. Asset/facility detail is a deferred capability (F316). | The separate source approval, budget revision and stale approval records remain linked. |
| ACC-27 | A reader traced the balance sheet to its ledger and the partner ledger to its invoice. Ten real report prints retained their options. The earlier two-basis PDF and tagged comparison CSV complement the USD 24,000 trial balance/GL/balance sheet tie. Finance Read also inspected a multi-year General ledger and comparison. The rendered page contained 85 table rows including headers. Primary and comparison use unpaginated lists, as do Trial balance and Partner ledger. | Additional bases and reports retain the ledger’s per-report mode samples. |
| ACC-28 | AR settled the received portion and Read had no Settle control. For receiptless settlement the reader, missing receipt, missing reason and disallowed self-approval were refused; the privileged reviewer produced credit 100056 with receiptless=Y. Independent refund checks retained the issued credit across a declined second refund and a separate lost gateway response. | The local adapter recorded the number of refunds per original payment. |
| ACC-29 | AR posted a note and reply on BOSS_ACCT_AR_FINALIZED; Finance Read saw both. Two Updates were recorded, and both clicks returned “This notification has no link.” The scoped original and replacement downloads matched the expected bytes. | See ACC-UI-044 for the follower notification action. |
| ACC-30 | Local PortalHttp covered the 390 px phone. The independent PASS-only frontend opened the billing link, started a hosted payment, showed its unconfirmed result, refused a bad token and took a supplier bill through REST. | The public pending state was observed; a lost gateway response and lookup were checked at the rule layer. No production payment was sent. |
| ACC-31 | An open Finance AR form succeeded at preview and then returned 403 after the administrator ended AR membership; it created no new run. The named accounting access walk separately exercised all 15 role/scope checks, including shared mounts, real record reads, prints and exports. | Coverage is scoped to the groups and routes named by the walk and the live revoked form. |
| ACC-32 | At 390 px, Admin reference data opened Accounting currencies and Back returned to its original screen. Projects billing opened invoice 100000 for SUPP and Back returned to the same row without horizontal overflow. The Insights fiscal options handoff was already verified. | These are the sampled narrow counterpart routes; the earlier ledger retains the specific mode sample for each activity. |

The November restart’s “partial” rows retain their dates. The paid-run recovery, received-return settlement, tax export, budget revision, fixed-asset disposal and source-billing actions above supersede their corresponding old open clauses. A service refusal or transition test establishes only the rule it asserts. The dated activity record continues to distinguish its browser, terminal and Standard samples.

[Reminder settlement](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-reminder-settlement.json) · [Recurring failure](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-recurring-notice.json) · [Invoice discussion](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-invoice-thread.json) · [Invoice updates](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-invoice-updates.json) · [Invoice versions](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-invoice-versions.json) · [Revoked form](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-open-form-revocation.json) · [Narrow handoffs](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-narrow-handoffs.json) · [Portal and named checks](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-named-checks.json) · [Remote billing and supplier handoff](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/pass-remote.json) · [Manufacturing cost-close follow-up](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/production/mfg-executed-scenarios.md)

**ACC-UI-043 · P2 verified fixed.** The disposed forklift previously showed USD 24,000 under “Net book value” in its book and “Net book” in the all-assets register. The labels gave no disposal date for that amount. Its disposal journal credited USD 24,000 to equipment and debited the loss. The in-use filter dropped the forklift, and both the current ledger and trial balance reduced the account to zero. Total assets fell by USD 24,000 on the balance sheet and returned by the same amount on reversal. [Book, register and financial comparison](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/asset-disposal.json) Disposing the USD 24,000 forklift shows USD 0 in its book and the disposed register. The cost and disposal journal retain USD 24,000. Reversing the disposal restores its USD 24,000 net book value. [Recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/asset-book.json)

**ACC-UI-044 · P2 verified fixed.** Finance Read followed finalized invoice BOSS_ACCT_AR_FINALIZED. Finance AR posted a note and reply. Both appeared on the invoice after reload, and two real Updates appeared for the follower. On two attempts “Finance Ar added to a record you follow” returned to Notifications with “This notification has no link.” Directly reopening the permitted invoice showed the reply. [Updates and repeated click](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-invoice-updates.json) · [Invoice thread](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-invoice-thread.json) After the fix, both new Updates named the invoice. Finance Read opened each and reached the correct note or reply on the invoice Conversation tab. [Recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/invoice-follower.json)

**ACC-UI-045 · P2 verified fixed.** Finance AR created a linked USD 5 customer credit. Its active Finalize invoice action asked for confirmation and then returned “INVOICE_APPROVE authority is required”. The draft remained intact. Finance Approver approved the same credit separately and its header changed to Finalized. Credit approval permissions were enforced. [Role and record readback](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/accounting-branch-actions.json) On a new linked USD 5 customer credit, Finance AR saw “A finance approver must approve this invoice.” The finalize and draft-send actions were hidden. Finance Approver approved the same credit and reopened it as Finalized. [Recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/credit-approval.json)

[Further financial actions](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/accounting-branch-actions.json) · [Settlement expiry and permission change](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-settlement-guards.json) · [Supplier credit and refund](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-supplier-settlements.json) · [Gateway retry and receiptless decision](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/ACC-10-28-refunds.json) · [Soft exception and hard lock](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/ACC-21-posting-lock.json) · [Stale freight preview](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-stale-freight.json) · [Late closed-order cost](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-late-work-order-cost.json)

[Supporting surface evidence index](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/supporting-surfaces.md)

[Historical currency rate](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-historical-exchange-rate.json) · [Recurring sales monitor](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-recurring-sales-monitor.json) · [Partly paid run before and after Resume](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/payment-run-resume.json)

**ACC-UI-046 · P1 fixed and verified.** An SMTP refusal had been counted as a sent reminder. After the correction the local server’s 550 produced zero sent and one failed. Dropping the final SMTP answer left the notice in Sending, offered Settle and withheld Send. An explicit Failed decision then enabled a retry. Exactly one message was accepted; the final count was one sent, zero failed. The independent Sent settlement and missing-template refusal were separately verified. [Transport, controls and counts](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/ACC-dunning-transport.json)

### Local evidence boundaries after this pass

All 32 numbered activities have primary outcomes. ACC-12’s conflicting receipt attribution has a Purchasing screen-transition witness. Its Accounting browser counterpart also inspected an attributable receipt and an unexplained remainder. ACC-18 also covered a post-release quantity increase through the independent Sales decision and application, followed by a fresh Accounting read of the higher exposure and new hold. [Cross-check of the Sales and Purchasing evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/accounting-crosscheck.json) The remaining report and viewport results apply to the modes and selections recorded for each activity. The explicitly deferred asset/facility budget detail, finished-statement reopen and stored-value reversal are product boundaries.

**ACC-UI-047 · P2 verified fixed.** Two Print operations generated separate 33,038-byte PDFs of the same invoice. Each download succeeded. After the second print, the first operation’s original link returned the second PDF bytes. The extracted invoice text was identical. Two separately issued invoice copies kept their own bytes and different documented footers. [Original batch print](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/batch-print-1.pdf) · [Second batch print](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/batch-print-2.pdf) · [Issued A](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/issued-invoice-a.pdf) · [Issued B](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/issued-invoice-b.pdf) · [Additional screen and hash results](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/remaining-finance-screens.json) Finance AR printed the same USD 125 invoice twice. Both PDFs were 33,037 bytes with distinct SHA-256 hashes. Reopening the original batch download returned the first hash. The operation links use the existing download transition. [Recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/accounting/batch-prints.json)

The December 5 fix recheck used one disk-backed demo fixture. Mantle passed 72 features across AccountingFixedAssets (11), AccountingReceivables (23), AccountingDelivery (13), RecordNotes (9) and RecordVisibility (16). BOSS passed the other 18 Accounting features in AccountingFixedAssets (3) and AccountingReceivables (15). BOSS Chatter passed all 32, including the invoice follower check with Finance Read and Finance AP.

## Fix review · December 5, 2026

A review of the December 5 fix commits against the application practices, the testing skill and the UI review method (fix a shared cause in its owning layer) left these follow-ups. The fix commits each finding names are the original corrections; the follow-ups do not change the behavior verified above unless the entry says so.

- **ACC-UI-043** fixed in mr-boss `521cac7c` and mr-mantle `2b5c2957`. Follow-up: the register's net book and state come from Mantle's `get#AssetBookValues`, the same values the asset's book shows, so the disposed-asset rule is written once (mr-mantle `f3e26da2`, mr-boss `0c067e5b`).
- **ACC-UI-044** fixed in mr-mantle `1c7837b1`. Follow-up: Mantle's RecordNotes spec checks each recipient under their own organization filter (mr-mantle `7d46b804`); BOSS's Chatter spec keeps only the Accounting screen's part (mr-boss `0b256f51`).
- **ACC-UI-045** fixed in mr-boss `521cac7c` and mr-mantle `af821dba`. Follow-up: Approve invoice is shown disabled, with Mantle's reason (a finance approver must approve it, or the user changed it), in place of a caption beside a hidden action (mr-mantle `4ad25029`, mr-boss `3d08f725`).
- **ACC-UI-047** fixed in mr-mantle `af821dba`.
