# IronStone BOSS — UI review: Purchasing

Contents: [scope and sources](#1-purpose-scope-and-sources) · [method](#2-review-method-and-refinement-criteria) ·
[screen inventory](#3-screen-and-surface-inventory) · [activities](#4-end-to-end-activities) ·
[verification](#5-existing-checks-and-future-verification) · [running record](#6-coverage-findings-and-running-record) ·
[decisions](#7-decisions).

## Next pass · December 4, 2026

The [December 4 live results](#december-4-2026-live-review) record each activity visited, the evidence and the branches still open.

Initial source baseline **mr-boss `320ea2e8`**. The first-pass instructions began with **PUR-30 first to establish which organization each actor can see, then the pending request, order, receiving and bill handoffs**. Before December 4 this file had a source inventory and no recorded live pass. Plan a first walk of every activity in §4. Start with the changed paths listed here.

Prepare the actors from [groups and root grants](../data/BossSetupData01GroupsAndLaunchers.xml), [area grants](../data/BossSetupData05PurchasingAndCustomerService.xml), [buyer permissions](../data/BossSetupData04WarehouseAndManufacturing.xml), [staff accounts](../data/demo/42Users.xml) and [app fixtures](../data/demo/40Purchasing.xml). See the [test inventory](../test/README.md) for current spec locations. The numbered demo files load in filename order. For the app’s hidden `LocalMap` mount, open View map from a permitted record with a location, then from one without coordinates. Check the record title, offered actions and Back in the consuming app. The [Maps plan](../../../../../plans/ui-review-maps.md) covers the framework controls.

**All 31 activities have been exercised and remain partial against their full planned branches.** The [continuation](#december-4-2026-continuation) records the latest browser actions, actual outputs, terminal samples, named-scenario coverage and remaining branches. Record a fresh outcome against the existing activity ID, with its role, fixture, viewport or terminal width and evidence. Add a finding only for an observed problem. The [review guide](../../../../../docs/dev/UI-Review.md) defines the evidence and coverage states for this pass.

## 1. Purpose, scope and sources

Review and refine Purchasing through the work of requesters, buyers, planners and approvers: identify a need, choose
a supplier, obtain and compare offers, authorize a commitment, communicate the current order, resolve receipt and
bill exceptions, and explain the result. Follow the same demand through requests, RFQs, awards, purchase orders,
receipts, returns and financial handoffs. The workspace should make the buying organization, supplier, document
revision, quantity basis, currency, authority and next useful action clear without requiring knowledge of the data
model. Substantial navigation and layout refinements may be proposed where they improve an implemented workflow.

This follows [Products](ui-review-products.md) and the
[document convention](design-doc-guide.md#ui-review-and-refinement-phase); it is the plan and running record of the
Purchasing review: inventory, activities, coverage, findings, decisions and bounded execution notes.

**November planning status: planning only, 2026-11-10 America/Chicago; source recheck and revision 2026-11-11.** Written as part of the
four-app documentation batch. All live activity and mode coverage starts pending. No runtime, browser walkthrough,
output generation, test run or business mutation was performed to write or revise it. Prior implementation results
and available tests identify useful starting points; they do not establish a passed Purchasing review. This document
does not authorize construction of absent features; acceptance runs follow §5.

### Inputs and reference patterns

- [Purchasing design](design-purchasing.md), [implementation](impl-purchasing.md) (P0–P17 built Nov 4, 2026; what is
  left is its §7) and [research](research-purchasing.md). Historical design-review decisions are traced through
  these current records; removed review files are not required inputs.
- Companion reviews [Accounting](ui-review-accounting.md), [Warehouse](ui-review-warehouse.md),
  [Manufacturing](ui-review-manufacturing.md) and [Customer Service](ui-review-customer-service.md);
  [Products review](ui-review-products.md), [Projects review](ui-review-projects.md),
  [drawers, Commons and Comms review](ui-review-drawers-commons.md),
  [framework UI review guide](../../../../../docs/dev/UI-Review.md),
  [application practices](../../../../../docs/dev/Practices-App-Dev.md), [style guide](style-guide.md) and
  [crosscut design](design-crosscut.md).
- Current `screen/Purchasing.xml`, `screen/Purchasing/`, mounted `screen/Shared/` definitions and their descendants,
  `template/Purchasing*.xml` (21 files), `service/ironstone/purchasing/` (`Purchasing.js` maps permissions and area
  authorizations to capabilities), `service/ironstone/products/SharedContext.js` (Purchasing's Product360 tabs) and
  `MoquiConf.xml`. Shared source ownership and app context matter more than the physical filename.
- `data/BossSetupData01GroupsAndLaunchers.xml` (groups, root authz), `data/BossSetupData05PurchasingAndCustomerService.xml` (area authorizations, some permissions), `data/BossSetupData04WarehouseAndManufacturing.xml` (buyer and administrator permissions), `data/BossSetupAllOrganizationsData.xml` (PURCHASING_ALL_ORGANIZATIONS), `data/demo/42Users.xml` (users and
  `BOSS_PUR_REQ_A`), `data/demo/40Purchasing.xml`, `data/demo/66SupplierPortal.xml` (runs
  `service/ironstone/purchasing/SupplierPortalDemo.js`) over Accounting's `data/demo/64AccountingPortal.xml`, and the existing
  Warehouse/Accounting/Manufacturing demo families.
- Current BOSS Purchasing regression, acceptance and client registrations; Mantle purchase, sourcing, supplier,
  agreement, replenishment, receipt, return and portal services and specs; PASS Supplier pages and registrations.
  Relevant baseline services remain Mantle's, not a new Purchasing implementation beside them.
- Neighboring [Warehouse](design-warehouse.md), [Manufacturing](design-manufacturing.md),
  [Customer Service](design-customer-service.md) and [Accounting](design-accounting.md) contracts, plus
  [PASS deployment](../../mr-pass/docs/Deployment.md) for the bounded external-supplier handoff.

Use the existing research as a comparison lens: ERPNext's requests, quotations and supplier scorecards; Carbon's
supplier/order continuity and revisions; Odoo's receipt/bill navigation and procurement actions; and the Moqui
baseline's record and service contracts. These are previously researched patterns, not fresh claims about current
third-party products or a request to reproduce their feature inventories.

### Ownership and boundaries

| Surface | Owner and review boundary |
| --- | --- |
| Purchasing shell, lists, sourcing, settings and app context | BOSS Purchasing screens/services and `Purchasing*.xml` templates |
| Purchase rules, commercial revisions, approval decisions, supplier policy, requests and awards | Mantle (`mantle.order.PurchaseServices`, `OrderServices`, `SourcingServices`, `mantle.request.RequestServices`, `mantle.party.AgreementServices`/`SupplierServices`); business rules and their regression checks remain usable without BOSS |
| Supplier360 | Shared BOSS parent with Purchasing's profile, approval, quote, agreement, receipt, bill, return, drop-ship and performance consumers; Accounting has a different `Payables/Supplier360` |
| Product360, SupplierPrices, PriceExplain, stock and method reads | Products-owned shared screens under Purchasing context; sales prices, master edits, standard costs and methods retain their separate permissions |
| Receipts, stock and quality | Warehouse/Mantle owns physical movement and inspection; Purchasing reads progress and offers operations only to holders of the relevant grants |
| Subcontract service orders | Purchasing owns commercial order, approval, supplier communication and bill follow-up; Manufacturing owns operation/output facts, Warehouse owns custody movements |
| Bills, matching, holds, prepayment and supplier credit | Accounting/Mantle owns finance; Purchasing imports, reads and asks for resolution within its grants. Match, AP approval, payment and settlement remain distinct |
| Requests, approvals, Chatter, RecordFiles and notifications | Existing shared/Commons owners; review Purchasing identity, audience, decisions and return paths without another full Commons review |
| SupplierHome, QuoteResponse, OrderAcknowledgement and BillUpload | PASS Supplier app (`mr-pass/screen/Supplier/`) over Mantle `SupplierPortalServices`; public accounts with no user group and record-scoped capabilities, never internal BOSS authority. BillUpload is Accounting's (impl-accounting P18) |
| Layout widgets, dialogs, charts, print/PDF, upload/download and TUI | Framework and client owners; a shared correction needs a representative second consumer |

Preserve routes, native record keys, saved finds/columns, preferences, revision and operation identity, effective
dates and entity/service contracts. Record unavoidable compatibility changes before implementing them. App context
selects a presentation; it does not grant authority. Restricted money, supplier bank/tax information, another
organization's demand and competing suppliers' offers must not enter unauthorized responses, choices or output bytes.

Do not build absent features to complete the review. Lease administration, draft-order merging, vendor consignment,
purchase-promotion quantity tiers (F140), recurring agreement releases (F134) and the other impl §7 items remain
separate. Review current cross-app consumers even where the implementation's §7 still calls them later (Customer
Service is built; Sales now has its own [review](ui-review-sales.md)). Actual supplier communication, carrier operations and
financial settlement are not fixtures: later execution uses disposable records, captured mail and local/synthetic
external outcomes.

## 2. Review method and refinement criteria

The generic method is the [UI review guide](../../../../../docs/dev/UI-Review.md):
[preparing an isolated review](../../../../../docs/dev/UI-Review.md#prepare-an-isolated-review), activities and coverage,
[judging the result](../../../../../docs/dev/UI-Review.md#judge-the-result) (viewports, themes, keyboard, contrast,
terminal) and [recording, fixing and verifying](../../../../../docs/dev/UI-Review.md#record-fix-and-verify). Products
shows it executed: its [§2](ui-review-products.md#2-review-method-and-refinement-criteria) and
[execution setup dispositions](ui-review-products.md#execution-setup-dispositions). This section keeps only what is
specific to Purchasing.

### Environment and execution setup

- **Bootstrap.** Link Mantle, BOSS and, for PUR-28 only, PASS individually into an isolated runtime with copied
  configuration, a fresh disposable database, captured mail and local outputs; the guide's framework-only bootstrap
  leaves `component/` empty and is not enough. A linked component is source: uploads, issued files and exports land in
  the disposable runtime. Fixture specs beyond demo data run as focused acceptance runs (§5); no Purchasing fixture
  spec exists, and the acceptance walks create their own users and orders. Use the release binary and embedded
  Postgres; the coordinator starts further instances as needed (§7).
- **PASS site.** The Supplier pages need a `<public-site>` for `portal.zizi.localhost` mounting `/supplier` in the
  review runtime's copied configuration ([PASS deployment](../../mr-pass/docs/Deployment.md)); Accounting's
  `ZIZI_PORTAL` site must load first, or the Purchasing portal loader makes nothing (logged warning). Local and remote
  PASS authority are separate variants; remote is out of scope unless the user adds it.
- **Mail.** `MANTLE_PURCHASE_ORDER_EMAIL`, `_REMINDER`, `MANTLE_RFQ_EMAIL` and `MANTLE_RFQ_REGRET_EMAIL` all use the
  demo server `BOSS_PURCHASING_DEMO` at 127.0.0.1:9. Run with `email-client@capture-sends` so sends are captured; whether an
  uncaptured send against port 9 gives a usable failed-recipient branch is to verify at execution, otherwise prepare
  an invalid address.
- **Outputs.** Order, RFQ, agreement and comparison prints are PDFs (`xslFoTransform`) kept on the record for issued
  revisions; reports and ReturnAuthorization print as `renderMode=html-print`. Verify Chromium/PDF availability first;
  do not inherit an earlier PDF result.
- **Posting and Retail-wide changes.** Receipts, returns, drop-ship finalization, bills and supplier credits post
  stock or ledger entries and are allowed (user decision, 2026-11-11). Purchasing policy changes are Retail-wide:
  turning on the approval gate or Stop, adding award steps or `planBuyToRequest` changes the Retail orders the
  Warehouse (fresh orders for WH-10–12 and WH-36) and Manufacturing (MFG-25's service PO) reviews use. Use dated rows,
  record and restore them.
- **Prerequisites seen in executed reviews.** Embedded Postgres may need host (unsandboxed) shared memory, with every
  runner at one process-visibility level; delegated agents may have no browser tools; an isolated runtime may need
  webroot assets materialized before the terminal works; an automated tool-approval review may block a posting or
  send. Choose a free non-default port (another local Moqui may hold the defaults and is not stopped; Products used
  57820) and a hostname per browser identity, plus `portal.zizi.localhost` for the supplier. Record which apply in
  the first batch.
- **Shared runtime and concurrency.** The coordinating agent decides whether the five companion reviews share one
  runtime and manages the concurrent review agents (user decision, 2026-11-11). In a shared one it owns the lifecycle,
  no demo record is consumed by two reviews, and Retail-wide changes (PUR-27's purchasing policy rows, CS-21/22's
  `returnSettlementRequired`, MFG-06's production policy, MFG-17's forward repost flags) stay in their own batch and
  are restored, or isolated in another organization, before another review's dependent activity. In separate runtimes
  a review prepares the other side of a handoff as setup without reviewing it. Orderings: "Fixtures" below.

### Organizations, policies and dates

- **Retail buys.** Every seeded Purchasing user but `purchasing.services` is a `PrtAgent` of `ORG_ZIZI_RETAIL`,
  buying into `ZIRET_WH`. Accounting's `BOSS_ACCT_ORG` is outside this hierarchy, and every `finance.*` user is an
  agent of it only, so no seeded finance user can act on a Retail bill or return: use the prepared Retail finance
  identities of [Accounting §2](ui-review-accounting.md#prepared-retail-finance-identities).
- **Services is the foreign side.** `ORG_ZIZI_SERVICES` has only the reader `purchasing.services` and the records
  `BOSS_PUR_PO_SVC`, `BOSS_PUR_AGR_SVC` and supplier `BOSS_PUR_SUP_SVC_ORG`. No Services buyer is seeded; prepare one
  only if a positive Services write is needed.
- **Suppliers.** Shared (`_NA_` owner): `ZiddlemanInc`, `BOSS_PUR_SUP_C` (Common Fasteners). Retail-owned:
  `BOSS_PUR_SUP_B` (Brightline), `BOSS_PUR_SUP_SERVICE` (Precision Calibration, the service supplier),
  `BOSS_PUR_SUP_PENDING` (Northwind, SupaPending), `BOSS_PUR_SUP_BLOCKED` (Halvorsen, approved but blocked from
  2026-11-01 with no end). Retail SupplierProfiles exist only for Ziddleman, Brightline, Northwind and Halvorsen; no
  profile is required to buy (impl §4). Only Ziddleman and Brightline have an order email, so the others are natural
  missing-address cases. `purchasing.buyer` is the dated buyer of Brightline and Ziddleman. A shared supplier does not
  make another organization's orders, bills or profile rows shared.
- **Retail buying policy** (from 1265184000000): approval gate **off** (`approvalGateEnabled=N`, F34), supplier
  approval required with an unapproved supplier **warned** (`PusWarn`), self-approval off, commercial revisions only,
  RFQ response 5 days, quote-expiry warning 7 days, reminders after 3 days. Approval steps exist only for orders
  (`PasOrder`): below $5,000 one purchase approver (`BOSS_PUR_APR_SMALL`); from $5,000 the approver group, then
  `purchasing.admin` as a separate approver (`_LARGE_1/_2`). There are no supplier, request or award rows, so one
  purchase approver decides a supplier or request under the no-policy rule and an award places at once.
- **Dates.** Use the real clock in the review machine's current zone (America/Chicago on current machines; it will
  vary) and record both; no DST or second-zone checks (user decision, 2026-11-11). Fixed demo dates are already past
  or close: `BOSS_PUR_PO_RCV` was required 2026-10-25 (Home's late receipts and PurchaseLateReceipt);
  `BOSS_PUR_PO_ACK` was approved 2026-10-29, is sent and required 2026-11-20, and is unacknowledged; `BOSS_PUR_REQ_A`
  is required 2026-11-25; `BOSS_PUR_AGR_A` runs 2026-10-01 to 2027-10-01. The portal RFQ's response date (+10 days)
  and capability expiry (+366 days) are relative to data load. Create current, future and expired policy, price and
  agreement rows relative to the execution date, and check an exclusive end boundary in the current zone.

### Actors

The root group `BOSS_PURCHASING` opens Home and Requests. Areas are narrower (`BOSS_PUR_<Area>`, each denying the
root group): the buying lists (Suppliers, Sourcing, Orders, Agreements, Receiving, Returns, Bills, Performance,
Products) admit every group but the requester's; Replenishment the planner, buyer, reader and administrator;
Approvals the approver and administrator; Settings the administrator. Quick creates: NewPurchaseOrder and
NewQuoteRequest for the buyer and administrator, NewPurchaseRequest also for the requester. Purchasing's Product360
tab set is Summary, Identifiers, Dimensions, Packaging, Suppliers (needs SUPPLIER_PRICE_VIEW), Stock, Documents,
BOM (needs METHOD_VIEW) and PurchaseHistory; a Replenishment-only reader sees only Stock (`SharedContext.js`).

| Role term in §4 | Username | Grants beyond the root (PRODUCT_CATALOG_VIEW except the requester) | Refusal it supplies |
| --- | --- | --- | --- |
| requester | `purchasing.requester` | none; NewPurchaseRequest | buying lists, Replenishment, the other quick creates, another requester's request |
| buyer | `purchasing.buyer` | PURCHASE_ORDER_EDIT, SUPPLIER_PROFILE_EDIT, SUPPLIER_SCORECARD_EDIT, SUPPLIER_PRICE_VIEW, PAYABLE_IMPORT, RETURN_AUTHORIZE | approve, hold release, plan run, stock policy, supplier-price edit, receive, match, policy edit, Approvals/Settings, BOM tab |
| planner | `purchasing.planner` | SUPPLY_PLAN_RUN, STOCK_POLICY_PLAN, METHOD_VIEW | conversion and every order write (no PURCHASE_ORDER_EDIT), quick creates, Suppliers tab |
| approver | `purchasing.approve` | PURCHASE_APPROVE, PURCHASE_ORDER_APPROVE, PURCHASE_HOLD_RELEASE | order/supplier edits, Replenishment area |
| reader | `purchasing.read` | SUPPLY_PLAN_VIEW | every write, quick creates, Approvals/Settings, Suppliers tab |
| administrator | `purchasing.admin` | not in the root group: ALWAYS authz on the root and every area with `MANTLE_ACTIVE_ORG`; the buyer's, approver's and planner's permissions plus PURCHASE_POLICY_EDIT | the self-approval refusal (holds submit and approve); second step of the $5,000 band; never an isolation negative; lacks supplier-price edit, receive, match and quality |
| buyer-matcher | `purchasing.buymatch` | buyer plus `BOSS_ACCOUNTING_MATCH` (INVOICE_MATCH, PAYABLE_VIEW); no Accounting root | hold release, AP approval, payment |
| buyer-receiver | `purchasing.buyreceive` | buyer plus `BOSS_WAREHOUSE` root and `BOSS_WAREHOUSE_RECEIVE` (STOCK_RECEIVE) | holds the Warehouse launcher, so it is not the standalone case |
| other organization | `purchasing.services` | reader of `ORG_ZIZI_SERVICES` | every Retail record |
| buyer without the root | `manufacturing.buyer` | `BOSS_PURCHASING_BUYER` plus Manufacturing read; no `BOSS_PURCHASING` | Purchasing root; positive on Manufacturing's mounts (MFG-24/25) |
| supplier contact | `ziddleman.billing` | PASS public account of ZiddlemanInc (Accounting's invited contact), no user group | other suppliers' records, unsent documents |
| neighbours | `warehouse.receive`, `warehouse.quality`, `manufacturing.material`, `finance.*` | their own apps' grants; no Purchasing root | used only on their side of a handoff |
| prepare (Retail) | — | a standalone buyer with receive and match groups but no other root (as PurchasingAccessWalk's `purchasing.p17standalone`); a buyer with `BOSS_PRODUCTS_SUPPLIER_PRICE_EDIT` (`catalog.supplier.price.edit` is a Services user); a buyer with Warehouse's inspect or quality-manager group; a second supplier contact; and the shared Retail finance identities `retail.finance.ap` (AP intake, supplier credit), `retail.finance.approve` (hold release, bill approval) and `retail.finance.gl` (landed costs) | each names the grant its counterpart lacks |

Verify loaded memberships, permissions and organizations before interpreting a refusal. Pair each refusal with an
otherwise-valid success by a holder and name the grant the refused fixture lacks; a validation error is not
permission evidence. `john.doe` is ADMIN and drives the render/static acceptance checks, so its results are never
least-privilege evidence.

### Fixtures

| Family | Starting evidence and variations |
| --- | --- |
| Orders | `BOSS_PUR_PO_A` (draft, Brightline, 25 `DEMO_1_1` at 10.00); `BOSS_PUR_PO_RCV` (approved, Ziddleman, 10 due 2026-10-25, ASN `BOSS_PUR_RCV_SHIP` with nothing received); `BOSS_PUR_PO_ACK` (sent revision 1, Brightline, unacknowledged); `BOSS_PUR_PO_SVC` (Services, foreign); Warehouse's `BOSS_WH_PO` (PurchasingSpecLib's approved order) and service PO `BOSS_WH_SUB_PO` |
| Requests | `BOSS_PUR_REQ_A` (requester's, approved, one 12-unit Ziddleman line, requirement `BOSS_PUR_REQ_A_01`, nothing sourced); prepare multi-line, partly sourced, mixed-supplier and no-supplier requests |
| Agreements | `BOSS_PUR_AGR_A` (active revision 1, 100 ea / $1,000 cap, 5% tolerance, price row $9.00, Net 30); template `BOSS_PUR_AGR_TPL`; Services draft `BOSS_PUR_AGR_SVC` |
| Prices | Ziddleman's `DEMO_1_1` tiers (`DEMO_1_1_CS1`, `_CS100`) and the agreement price; verify values at execution; prepare a pack product, two currencies with dated rates and missing-freight offers |
| Drop-ship | facility `BOSS_PUR_DROPSHIP` (Ziddleman, no integration, so orders are emailed); `DEMO_3_1_CS` marked `canDropShip`; prepare a Retail sales line of `DEMO_3_1` |
| Portal | `ZIZI_PORTAL` on `portal.zizi.localhost`; RFQ `BOSS_PUR_PORTAL_RFQ` (25 `DEMO_1_1`) with requested quote `BOSS_PUR_PORTAL_QUOTE` and capability `ZIZI_PORTAL_QUOTE_LINK`; `ZIZI_PORTAL_ACK_LINK` (OrderAcknowledgement and BillUpload) on Accounting's "Portal demo shelving restock" order. Tokens are fixed in source: use newly issued links and redact tokens in evidence |
| Prepare | approval-band orders either side of $5,000; a quote answering an earlier sent RFQ revision; a receipt with accepted, rejected and held quantities; bill price/quantity exceptions and a duplicate supplier reference; a Retail budget (the budget demo is `BOSS_ACCT_ORG`'s); a second pending supplier; inaccessible/deleted records, long names, two rows per repeated dialog and choices outside the first page |

**Consumption.** Each demo record exists once; a live run on it consumes it. Sequences that share one record:

- PUR-01 reads Home's late, unacknowledged and unsourced counts before PUR-19 receives `BOSS_PUR_PO_RCV`, PUR-15
  acknowledges `BOSS_PUR_PO_ACK` and PUR-06 sources `BOSS_PUR_REQ_A`.
- PUR-03 approves `BOSS_PUR_SUP_PENDING`; its refuse branch needs a second pending supplier made in PUR-02.
- PUR-11 places `BOSS_PUR_PO_A`; PUR-14's untouched-cancel branch needs another draft.
- PUR-16 releases from `BOSS_PUR_AGR_A`'s allowance; leave room for the excess-cap refusal.
- PUR-28 sends `BOSS_PUR_PORTAL_QUOTE` and acknowledges the portal order; Accounting's ACC-30 uses BillUpload with the
  same `ziddleman.billing` contact and "Portal demo shelving restock" order, so each review issues fresh links.
- `BOSS_WH_PO` belongs to Warehouse's WH-10–12 and `BOSS_WH_SUB_PO` to WH-30; use fresh orders here.
- Across reviews: PUR-27's rows are restored before Warehouse or Manufacturing activities use fresh Retail orders; PUR-19 prepares the receipt WH-10 reopens; PUR-21 places MFG-25's draft before MFG-26 dispatches and
  reads its acceptance after MFG-26's receipt; PUR-24 authorizes the return WH-27 requests before WH-27 sends it back.
  In separate runtimes the other review prepares these steps as setup.
- PUR-19 → 20 → 22 → 24 can chain on one fresh order (PurchasingReturnsWalk's sequence: 8 of 10 received into
  quarantine, 7 accepted, 1 rejected, returned and credited for the billed unit only); keep a separate order for
  the over-receipt and duplicate-bill refusals.

### Area criteria

Apply the guide's judgment criteria. Purchasing adds:

- **Document states.** Headers keep the document key/name, supplier, buying organization, revision, state and next
  action. Distinguish request, RFQ, requested quote, proposed offer, placed, approved, sent, acknowledged, received
  and settled; a state chip never implies the next action happened. Check approval, block, missing-price and held
  chips in both themes; color is never the only signal.
- **Quantity basis.** Follow one quantity through demand, purchase pack, stock unit, partial delivery, rejection,
  service acceptance, bill match and return, with its unit and conversion basis. Display rounding must not change a
  submitted quantity. Expected, received, accepted, rejected, held, released, billed and returned stay separate.
- **Comparison and price.** Ranking never chooses a supplier, unknown freight is not zero, and published supplier
  price, recorded offer and award allocation are different histories with their own dates.
- **Withheld values.** Restricted amounts, supplier finance and competing offers are absent (or explicitly withheld),
  never zero, on screen, in the response payload and in CSV/XLSX/PDF bytes.
- **Outputs.** Local CSV is offered on the five report pages, Scorecards, ScorecardDetail and QuoteComparison; CSV and
  XLSX on SupplierPrices (three Purchasing mounts) and the inherited Product360/Prices. Mounted shared screens add
  CSV of their own: PriceExplain, Packaging, InventoryAvailability Locations/Movements, the BOM/routing/where-used
  reads, InvoiceDetail and the excluded Costs (StandardCosts) tab. PDFs: order, RFQ and agreement as-of and issued
  prints, comparison print. html-print: reports and ReturnAuthorization. Inspect bytes and captured attachments; a
  toast or filename is not a correct document.
- **Operation keys and batches.** Sends, award groups, reminders, conversions, bulk approvals, evaluations and
  reevaluations name each failed member and keep successes. Retries follow each operation's own contract (an
  operation key answers the first result; a reminder that mailed then failed its record write may mail again, F118).
- **Selections and choices.** A changed organization, supplier or facility clears incompatible selections; dependent
  receipt locations, agreement items, suppliers and products track the selected record; selected labels survive
  outside a choice's first page; a selection changed while a confirmation is open invalidates it.
- **Schedules.** PlanSchedule and scheduled plans show their last run and error; saving a schedule is not a run.

### Waves

| Wave | Activities | Exit evidence for later execution |
| --- | --- | --- |
| P0 — Context and supplier basis | PUR-01–04, 27; PUR-30's pairs established | Actor grants and areas, Home counts before consumption, supplier states, price basis; PUR-27's dated policy rows (gate on, Stop, award rows) recorded for later consumers |
| P1 — Request and source | PUR-05–10 | Request → sourcing → RFQ → offers → comparison → award, with named group results and captured mail |
| P2 — Commit and communicate | PUR-11–16 | Placed, approved (both bands), issued, held/closed and revised orders; agreement release |
| P3 — Replenish and receive | PUR-17–21 | Plan conversion, reorder levels, receipt, quality disposition, service and subcontract acceptance |
| P4 — Supplier responses and obligations | PUR-28, 22–24 | Supplier quote, acknowledgement, bill upload and delivery report first; then bill match, drop-ship confirmation and supplier return/credit |
| P5 — Explain and collaborate | PUR-25, 26, 29 | Scorecards and risks, report bytes, evidence on the right record |
| P6 — Reconcile coverage | PUR-30–31 | Remaining boundaries, modes and the §4 handoff table |

Cross-wave continuations (record each open one in the originating ledger row):

- PUR-27's policy rows → PUR-03 (Stop), PUR-10 (award approval), PUR-11–12 (gate), PUR-17 (`planBuyToRequest`),
  PUR-23 (gate on drop-ship), PUR-25 (score actions); restore after the consumers.
- PUR-05 → 06 → 07 → 08 → 09 → 10 on one demand; PUR-10's placed quotes are PUR-11/12's orders.
- PUR-07's sent RFQ and PUR-13's sent order → PUR-28's quote response and acknowledgement on fresh links.
- PUR-14's close-remainder and PUR-15's partly received branches need a receipt: prepare it with the buyer-receiver
  before P2, or complete those branches after PUR-19.
- PUR-28's bill upload → PUR-22 intake; its delivery report → PUR-23 confirmation.
- Every output → PUR-29; every hidden or inherited route → PUR-30; every handoff → PUR-31.

Pair role/scope refusals with otherwise-valid successful requests in every wave; PUR-30 reconciles remaining gaps,
not a new role×route×mode matrix. Do not consume a shared record in two concurrent waves. A blocked external branch
need not stop independent internal activities but stays unresolved in the ledger.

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

Routes are relative to `/qapps/`; Standard uses `/apps/`. **B** means this component's `screen/`; append `.xml` to
local names for the source. Current source contains **54 local XML definitions**, `Purchasing.xml` and 53 below
`Purchasing/`, with no local `.qvue` or `.tui.json`. Recursively following physical children and explicit mounts
yields **131 route instances**: the 54 locals, 76 Shared-source instances and Commons Notifications. **21 local
screens and 6 templates** carry `render-mode` sections (html/qvt/tui; the ReceiptDetail and ReturnDetail templates
also html-print). Four screens are marked `server-static="qvt"`: the three quick creates and ProductFind. These are
source inventory counts, not evidence that every descendant is admitted to every Purchasing user or visible in its
menu; recompute after source changes.

### Current mounts for the next pass

The source census follows XML children and explicit mounts, counting the same definition once per mounted path. It includes hidden candidates. Use the consuming role to determine visibility.

**Purchasing.** 131 static route instances, including 54 instances of 54 app-local definitions. The UI and runtime extensions still need observation.

| Parent route | Additional children to inspect | Activity |
|---|---|---|
| `(root)` | `LocalMap` | PUR-30–31 |
| `Products/Product360` | `SpareParts` | PUR-30–31 |

### Local routes and defaults

| Route prefix / source directory | Local definitions | Activities |
| --- | --- | --- |
| root | `Purchasing` | PUR-01, 30–31 |
| `Purchasing/` | `Home` | PUR-01, 12, 15, 25–26 |
| `Purchasing/` | `Suppliers`, `Requests`, `Sourcing`, `Orders`, `Approvals`, `Agreements`, `Replenishment`, `Receiving`, `Returns`, `Bills`, `Performance`, `Settings`, `Products` | Containers/defaults below; PUR-01, 30–31 |
| `Purchasing/` | `NewPurchaseOrder`, `NewPurchaseRequest`, `NewQuoteRequest` | PUR-01, 05, 07, 11 |
| `Purchasing/Suppliers/` | `SupplierList` | PUR-02–03 |
| `Purchasing/Requests/` | `PurchaseRequests`, `RequestSourcing` | PUR-05–07, 23 |
| `Purchasing/Sourcing/` | `QuoteRequests`, `QuoteRequestDetail`, `Quotes`, `QuoteDetail`, `QuoteComparison`, `Award` | PUR-07–10, 28–29 |
| `Purchasing/Orders/` | `PurchaseOrders`, `OrderChanges`, `Acknowledgements` | PUR-11–16, 23 |
| `Purchasing/Agreements/` | `AgreementList`, `AgreementDetail` | PUR-16, 29 |
| `Purchasing/Replenishment/` | `ReorderRules` | PUR-18 |
| `Purchasing/Replenishment/ReorderRules/` | `Rules`, `SuggestLevels`, `PlanSchedule` | PUR-18 |
| `Purchasing/Receiving/` | `Receipts`, `Inspections` | PUR-19–20 |
| `Purchasing/Returns/` | `SupplierReturns`, `ReturnAuthorization` | PUR-24 |
| `Purchasing/Bills/` | `BillList`, `MatchExceptions` | PUR-22 |
| `Purchasing/Performance/` | `Scorecards`, `ScorecardDetail`, `Spend`, `Commitments`, `ProcurementTracker`, `PurchaseHistory`, `SupplierStatement` | PUR-25–26 |
| `Purchasing/Settings/` | `SettingsHome`, `PurchasePolicy`, `ApprovalPolicies`, `ScorecardPolicies` | PUR-03, 12, 25, 27 |
| `Purchasing/Products/` | `ProductFind` | PUR-04 |

| Container | Default child | Activities |
| --- | --- | --- |
| Purchasing | Home | PUR-01 |
| Suppliers / Requests / Sourcing / Orders | SupplierList / PurchaseRequests / QuoteRequests / PurchaseOrders | PUR-02, 05, 07, 11 |
| Approvals / Agreements | Notifications (Commons) / AgreementList | PUR-03, 05, 10, 12, 16 |
| Replenishment / ReorderRules | SupplyPlanning (Shared) / Rules | PUR-17–18 |
| Receiving / Returns / Bills | Receipts / SupplierReturns / BillList | PUR-19–24 |
| Performance / Settings / Products | Scorecards / SettingsHome / ProductFind | PUR-04, 25–27 |
| Supplier360 / Product360 / Product360/Documents | Overview / Summary / Index | PUR-02–04, 29 |
| InventoryAvailability / Product360/Stock / Product360/BOM | Summary / Summary / Overview | PUR-04, 17–18 |

### Shared mounts and inherited descendants

| Route under `Purchasing/` | Source under B | Activities / context |
| --- | --- | --- |
| `Chatter`, `Chatter/ChatterTui` | `Shared/Chatter.xml` (+ `.qvue`), `Shared/ChatterTui.xml` | PUR-29–31; record identity/audience and terminal helper |
| `RecordFiles`, `RecordFiles/RecordFilesTui` | `Shared/RecordFiles.xml` (+ `.qvue`), `Shared/RecordFilesTui.xml` | PUR-29–31; authorized files and terminal helper |
| `Approvals/Notifications` | `Commons/Notifications.xml` | PUR-03, 05, 10, 12, 16; source record decides |
| `Suppliers/Supplier360` | `Shared/Supplier360.xml`, `PurchasingSupplierApproval.xml` and `PurchasingSupplierPortal.xml` templates | PUR-02–04, 16, 20–25, 28–29 |
| `Suppliers/SupplierPrices`, `Suppliers/PriceExplain` | Matching `Shared/*.xml` | PUR-04, 08, 16; purchase direction and separate price grants |
| `Products/Product360` | `Shared/Product360.xml` | PUR-04, 17–18, 26 |
| `Requests/RequestDetail` | `Shared/RequestDetail.xml`, `PurchasingRequestDetail.xml` template | PUR-05–07, 26, 29 |
| `Orders/OrderDetail` | `Shared/OrderDetail.xml`, `PurchasingOrderDetail.xml` and its Approvals, Revisions, Receipts, Bills, DropShip, Sources, Returns and Agreements templates | PUR-11–16, 19, 21–24, 29 |
| `Replenishment/SupplyPlanning` | `Shared/SupplyPlanning.xml` | PUR-17; Purchasing facility scope and buy/outside conversion |
| `Replenishment/InventoryAvailability` | `Shared/InventoryAvailability.xml` and six children | PUR-17–18; stock reading and permitted reorder policy |
| `Receiving/ShipmentDetail` | `Shared/ShipmentDetail.xml`, `PurchasingReceiptDetail.xml` and `PurchasingReceiptPegs.xml` templates | PUR-19, 21–22; purchase receipt context |
| `Receiving/QualityInspection`, `Receiving/InspectionTemplates` | Matching `Shared/*.xml` | PUR-20; receipt quality, action by grant |
| `Returns/ReturnDetail` | `Shared/ReturnDetail.xml`, `PurchasingReturnDetail.xml` template | PUR-24; supplier direction, RMA, receipt quantities, replacement and financial handoff |
| `Bills/InvoiceDetail`, `Bills/InvoiceMatch` | Matching `Shared/*.xml`, `PurchasingInvoiceDetail.xml` template | PUR-22; supplier bill and matching, not Accounting's full AP workspace |

The following child paths complete the recursive inventory. Follow the consuming Purchasing route for both normal
activity and excluded-context probes. Physical availability does not mean the parent advertises or permits it.

| Parent / descendants | Purchasing presentation or boundary | Activities |
| --- | --- | --- |
| Supplier360: `Overview`, `Buying`, `Prices` (SupplierPrices), `Finance` | Contacts, organization-specific buying profile (Change profile holds the dated purchase block), supplier offers and separately permitted finance details (PAYABLE_VIEW) | PUR-02–04, 30 |
| Supplier360: `PurchasingQuotes`, `PurchasingAgreements`, `PurchasingReceipts`, `PurchasingReturns`, `Bills` | Quote, agreement, receipt/quality, supplier return and bill continuity | PUR-07–08, 16, 19–20, 22, 24 |
| Supplier360: `PurchasingDropShip`, `PurchasingPerformance` | Supplier drop-ship facility/integration metadata and latest evaluation/risks | PUR-23, 25 |
| Supplier360: `Documents`, `Conversation`, `InsightsRecord` | Evidence and discussion, hidden linked insight helper | PUR-26, 29–31 |
| Supplier360: `Receiving`, `SubcontractOrders` | Warehouse/Manufacturing-specific inherited children; inspect direct access/omission and owning-app counterpart | PUR-21, 30–31 |
| Product360: `Summary`, `Identifiers`, `Dimensions`, `Packaging`, `Suppliers`, `Stock`, `Documents`, `BOM`, `PurchaseHistory` | Purchasing's admitted tab set (§2 Actors); master edits disabled by Purchasing context | PUR-04, 17–18, 26, 30 |
| Product360: `Features`, `Categories`, `Prices`, `Costs`, `KitComponents`, `Equipment`, `Associations`, `Parties`, `Connections`, `History`, `Replenishment`, `PaidAccess` | Inherited physical/mounted sources outside Purchasing's tab set; record direct-request behavior without granting catalog, sales-price or cost authority | PUR-04, 30–31 |
| Product360: `InsightsRecord` | Hidden shared insight helper; authorized link and return only | PUR-26, 30–31 |
| Product360/Documents: `Index` | `Shared/Documents.xml`; file list, upload/download and record permission | PUR-04, 29 |
| Product360/BOM: `Overview`, `BillOfMaterialsExplosion`, `BillOfMaterialsCompare`, `WhereUsed`, `RoutingDetail` | Shared method read (planner, administrator) and excluded edit/approve operations under Purchasing context | PUR-04, 21, 30 |
| Product360/Stock and Replenishment/InventoryAvailability: `Summary`, `Projection`, `Policy`, `Locations`, `Movements`, `Reservations` | Same sources through two consuming paths; scope/context retained, stock policy only where granted | PUR-04, 17–18, 30–31 |

`OrderDetail`, `InvoiceDetail`, `RequestDetail`, `ShipmentDetail` and `ReturnDetail` use inline/template sections for
these contexts rather than child routes for every design “tab.” Do not invent paths from their section titles.
Retest a shared correction through an appropriate second consumer: Products for prices/catalog, Warehouse for
receipts/quality/returns, Manufacturing for planning/subcontracting, Accounting for matching, or another authorized
Commons record for evidence. A source file used twice is two contexts to inspect, not automatic duplicate regression
renders.

### Dialogs, helpers, custom modes and outputs

All families below are part of their named activities. Inspect row identity, selected-value labels, invalid input,
cancel/reopen and confirmation in the actual owning route, including transitions shared from a template.

| Surface / source family | Supporting inspection | Activities |
| --- | --- | --- |
| SupplierList | New supplier / New individual supplier, duplicate candidates and Create anyway; selected-row bulk change (category/buyer/block) and per-row results | PUR-02–03 |
| Supplier360 Buying, approval and portal templates | Change profile (dated block)/Change buyer/Change category; Submit for approval, Approve/Refuse/Suspend; Invite to the Supplier app | PUR-02–03, 28 |
| SupplierPrices and PriceExplain | Authorized add/replace/expire/bulk offer, purchase pack/UOM, tier/effective dates and explanation basis; forbidden sales/cost fields | PUR-04, 08 |
| SupplierPrices CSV/XLSX | `Suppliers/SupplierPrices`, `Suppliers/Supplier360/Prices` and `Products/Product360/Suppliers` share `Shared/SupplierPrices.xml`'s declared exports; inspect actual rows, selected columns, filters, amounts/currencies and withheld fields | PUR-04, 29–31 |
| Inherited Product360/Prices CSV/XLSX | `Shared/Prices.xml` declares both exports even though Prices is outside Purchasing's tab set; pair authorized owning-context output with Purchasing direct-request refusal/omission checks, without granting new price authority | PUR-30–31 |
| RequestDetail and RequestSourcing | Add/edit/remove line, submit/approve/refuse/cancel/complete; Choose supplier, Drop-ship and Request quotes (`PurchasingSourcingRfq`), convert and result/retry | PUR-05–07, 23 |
| QuoteRequestDetail / Quotes / QuoteDetail | New RFQ, edit RFQ/item, Invite supplier, Declined, Send, Print as of; New supplier quote, record answer, Edit price, Freight estimate, Publish price, quote content | PUR-07–08 |
| QuoteComparison / Award | Basis/line/quantity/currency/FX-day selection, allocations, CSV/PDF print, preview, commit (Place N quotes), close RFQ; these are page states, not additional child screens | PUR-09–10 |
| PurchaseOrders and NewPurchaseOrder | Draft creation, views (Draft … Drop-ship, Closed), selected-order bulk Approve/Close remainder; requester/reader omission and source-record context on quick create | PUR-01, 11–12, 14 |
| PurchasingOrderDetail / OrderApprovals | Add/edit/delete line; place, approve/refuse, send, edit header, hold/release, cancel, clone, close remainder, Record acceptance, as-of/issued content | PUR-11–15, 21 |
| OrderReceipts / OrderBills / OrderReturns / OrderSources / OrderAgreements | Expected receipt (ASN) and receipt links; Create draft bill, Upload supplier bill, Request supplier prepayment; source request/plan/agreement and return links | PUR-06, 16–17, 19, 22–24 |
| OrderRevisions / OrderChanges / Acknowledgements | Change order, propose/apply/cancel change, Record acknowledgement, line Promise and reminders | PUR-15 |
| AgreementList / AgreementDetail / AgreementRelease | New agreement, New from template, edit, dated items/terms/signers, submit/approve/refuse/cancel/status, file upload, Release from agreement (AgreementDetail and PurchaseOrders), as-of/issued print | PUR-16, 29 |
| SupplyPlanning / ReplenishmentParts | Run/refresh scope, suggestion selection, demand/supply detail, source choice, buy/request/drop-ship/outside conversion and conversion result; transfer refused (`METHOD_NOT_CONVERTED`) | PUR-17, 23 |
| ReorderRules Rules/SuggestLevels/PlanSchedule | New/Edit rule, snooze, history preview, selected application with reason, save schedule and explicit preview run | PUR-18 |
| ReceiptDetail / ReceiptPegs | Expected receipt (ASN), Receive, Receive all as expected, Finish receipt, Create draft bill and reserve received stock for linked customer demand | PUR-19, 22 |
| QualityInspection / InspectionTemplates | Receipt measurement/result/verify/disposition, files and template maintenance by separate grants; inspect actual print destination | PUR-20 |
| BillList / InvoiceDetail / MatchExceptions / InvoiceMatch | Upload supplier bill, duplicate-reference response, Ask to release, reevaluate selection, apply/unapply match, legacy preview/link, Allocate to receipts (landed cost link) | PUR-22 |
| Supplier360/PurchasingDropShip and OrderDropShip | Store drop-ship facility metadata; Drop-ship from supplier on a customer line; Confirm delivery/Confirm line with tracking; report versus confirmation | PUR-23, 28 |
| SupplierReturns / ReturnDetail / ReturnAuthorization | New supplier return, Add eligible receipt, Record RMA, Authorize, cancel, Replace; html-print supplier authorization | PUR-24 |
| Scorecards / ScorecardDetail | Evaluate suppliers, recalculate retained evaluation, metric drill, Record risk/End and CSV | PUR-25 |
| Performance report pages | Filtered CSV and html-print Print; committed versus billed, reserved versus actual, withheld money and currency basis | PUR-26 |
| Settings pages | New purpose/category and Edit; dated defaults/controls; approval step Change/End and amount preview; score basis/criteria/response rules | PUR-27 |
| Shared evidence | Chatter/RecordFiles QVue, terminal helpers, authorized upload/download, original/issued records, scan failures and audience | PUR-29 |
| Inline authored render sections | qvt/tui status, actions and evidence links in the 21 screens and 6 templates; distinguish actual native terminal output from markup fallback | Each owning activity; PUR-31 |

Hidden helpers include the three quick-create pages, ProductFind, RequestSourcing, OrderChanges, QuoteComparison,
Award, AgreementDetail, ReturnAuthorization, detail pages and the shared evidence/insight helpers. Direct reads and
transitions must retain the same record checks as their normal entry action. Record keys include `vendorPartyId` on
Supplier360, `productId` on Product360, `requestId` on requests/RFQs/comparison/award, `orderId` on
quotes/orders/order changes, `agreementId`, `shipmentId`, `qualityInspectionId`, `invoiceId`, `returnId`,
`supplierScorecardId`, and `planFacilityId` for Purchasing planning. Read the current declaration before
constructing a direct probe; do not replace these with one generic ID.

The shell provides the Purchasing records palette source, quick creates for request/RFQ/PO, `g b` (Purchasing home),
four Today sources (approvals, acknowledgements, requests to source, RFQs due) and the PurchaseLateReceipt,
PurchaseMatchException and PurchaseSupplierResponse topics. Approval notifications use the source's revision-bound
decision. Inspect alert→record→Back and quick-create cancel/reopen, including entry from an unrelated record, in
PUR-01 and its owning workflow.

PASS surfaces are a separate browser mount: SupplierHome, QuoteResponse (save/submit), OrderAcknowledgement
(acknowledge and the drop-ship delivery report) and BillUpload, with their `.html.fancy` templates. Include external
upload staging, captured invitations, contact versus capability access, response receipt and internal buyer
follow-up in PUR-28. The public app is not a Material/TUI variant of Purchasing and does not inherit its internal
tabs or competitor data.

### Design-to-code reconciliation

| Design or historical item | Current review disposition |
| --- | --- |
| Root placeholders and proposed P1 permissions | Purchasing is built (impl P0–P17); inventory and current grants take precedence over historical introductions |
| Requests/Suppliers/Agreements design paths | Containers resolve to PurchaseRequests, SupplierList and AgreementList; retain actual detail/helper paths |
| Purchasing “all XML” | Local files are XML; shared Chatter/RecordFiles have QVue and terminal helpers, and authored inline modes remain in scope |
| Supplier prices and catalog editing | No Purchasing group holds SUPPLIER_PRICE_EDIT; Purchasing Product360 deliberately restricts the master and sales-price action set |
| “Other apps' contexts” in impl §7 | Customer Service is built and consumes shared screens; Sales now has its own [review](ui-review-sales.md). Use current shared context/ownership, bounded handoffs and same-record return |
| Supplier portal described as future | PASS Supplier is built (P16). Quote response, PO acknowledgement, drop-ship delivery report and bill upload are distinct scoped external operations |
| SupplyPlanning buy/make/transfer design | Purchasing converts buy and outside suggestions; Manufacturing owns make; transfer suggestions are shown but Mantle refuses their conversion (`METHOD_NOT_CONVERTED`) and no Warehouse mount converts them (impl §7) |
| Service versus subcontract receipt | Non-stock service acceptance uses `OrderServices.accept#ServiceItem`; subcontract acceptance is recorded by Manufacturing's `ProductionServices.receive#SubcontractOutput`, not a second manual PO acceptance |
| LeaseOverview / MergeDraftPurchaseOrders | Unmounted future work (impl §7); excluded from completion criteria |
| Recurring agreement release / purchase promotion tiers / consignment / rebates | Not built (F134, F140, R-PUR-38, impl §7). Ordinary price-row tiers and manual agreement releases are current paths |
| RFQ contact/channel/deadline per invitation, quote tax/MOQ/increment/warranty | Deferred (F143): recipients are the supplier's order addresses, else its primary ones, and the deadline is the RFQ's; describe the actual fields without inventing controls |
| Late quote responses | No policy flag refuses them; they are accepted and marked (F171) |
| Substitute acceptance and manufacturing change referral | Current award uses the buyer's explicit substitute choice; a separate requester-acceptance or released-BOM change workflow is not established by it |
| Quote revision warning and published offer after award | Open in impl §7: QuoteComparison does not mark a quote that answered an earlier RFQ revision (F189); a price published from a quote line stays in effect when the award drops the line, and the comparison-to-award SOURCE_CHANGED check rarely fires with default revision counting (F176). Record them as known limits, not new findings |
| Reminder resend after a failed record write | Open in impl §7 (F118); an applied revision awaiting approval is neither acknowledged nor reminded (REVISION_PENDING) |
| Receiving checklist / Purchasing inspection report / bill and match explanation print / supplier-price and reorder import under Purchasing | Not built (F190). QualityInspection's certificate is Manufacturing's link and Accounting's BillDetail has the bill prints; do not call them Purchasing outputs |
| OCR, NCR/CAPA, external risk feeds, arbitrary score formulas, EDI, per-document block override | Separate capability work (impl §7, F178). Existing warnings, risk records and receipt inspections are reviewed as implemented |
| Supplier delivery report prefilling confirmation / subcontract dispatch-inspection portal evidence / QuoteResponse file downloads | Not built (F174, F173). Supplier reporting itself ships/posts nothing; a report does not replace the buyer's confirmation |
| Historical verification totals and end-to-end instructions | Current specs/registrations and §5 govern; old results do not establish this review's coverage or authorize acceptance |

## 4. End-to-end activities

The §6 ledger holds status and evidence. Use visible controls and inspect intermediate states, confirmations,
persisted results and a second identity where relevant; a render, HTTP 200 or service-only mutation does not complete
an activity. Browser means Material light/dark; TUI means actual supported terminal operations; Standard means the
brief functional/output/fallback check. Record unattempted modes and recovery branches in §6. Role terms are §2's
actor table.

### PUR-01 — Start a purchasing workday in the right scope

- **Actor/start:** requester, buyer, planner, approver and reader; populated Retail and the empty-for-them Services
  scope (`purchasing.services`).
- **Objective/steps:** open Purchasing → inspect Home's eleven work cards (Unsourced requests, RFQs due, Quotes to
  compare, Quotes expiring, Shortfalls, Approvals waiting, Draft orders, Approved not sent, Unacknowledged orders,
  Late receipts, Held bills) and authorized spend summary → open a filtered work list → record → Back. Use the Purchasing palette source, `g b`, the four Today sources and notifications; open/cancel/reopen request,
  RFQ and PO quick creates where permitted. Save, change, reset and revisit a main find.
- **Expected:** cards and destination records agree on organization and authority; the requester sees only Home and
  Requests; sensitive amounts are withheld explicitly; default routes, list context and useful empty states are
  coherent ("No supply plan has been calculated yet" is not zero shortfalls). New opens a fresh record even after
  following a record notification.
- **Recovery:** no organization, no matches, unavailable recent record, changed active organization, one independently
  failed Home source and a selected filter no longer permitted. Unavailable information is not shown as zero.
- **Screens/modes:** Home, section defaults, three quick creates, shell/search/find controls; browser/TUI/Standard,
  selected narrow/keyboard cases and actual theme switching.

### PUR-02 — Create and maintain a supplier without losing its scope

- **Actor/start:** buyer, reader, buyer-matcher (Finance tab) and `purchasing.services`; shared (`ZiddlemanInc`) and
  Retail-owned (`BOSS_PUR_SUP_B`) suppliers.
- **Objective/steps:** SupplierList → New supplier/New individual supplier → inspect duplicate candidates → choose
  existing or deliberately Create anyway (also create the second pending supplier PUR-03 needs) → Supplier360 →
  contacts, Buying profile, Change buyer and Change category. Change one dated field with a reason; reload and inspect
  history. Select two suppliers for a bulk change.
- **Expected:** person versus organization input is clear; duplicates are explained before creation; supplier owner,
  buying organization and effective profile are distinct. Changes affect the intended records and preserve prior
  rows. Finance details appear only for PAYABLE_VIEW (buyer-matcher), withheld for the buyer. Maintaining a contact
  uses the existing Commons route only where authorized.
- **Recovery:** duplicate name/contact/external ID, incomplete required input, canceled duplicate decision, stale dated
  profile, invalid buyer/category, inaccessible supplier, reader refused, and a failed member of a bulk action.
  Keep successful rows.
- **Screens/modes:** SupplierList, Supplier360/Overview/Buying/Finance and shared choices; browser/TUI/Standard, two
  row dialogs, phone name/state columns and selected labels outside the current choice page.

### PUR-03 — Approve a supplier and understand a buying restriction

- **Actor/start:** buyer, approver and administrator (self-approval refusal); `BOSS_PUR_SUP_PENDING`,
  `BOSS_PUR_SUP_BLOCKED` and PUR-02's second pending supplier; PUR-27's dated Stop row for the Stop branch.
- **Objective/steps:** Supplier360 → inspect policy explanation → Submit for approval → approver follows
  Approvals/Today to the pending step → Approve or Refuse with reason → return to supplier. Apply a dated block
  (Change profile) or Suspend and attempt a valid RFQ/PO for the supplier under the demo's Warn and the prepared Stop.
- **Expected:** approval state, dated purchase block and suspension are distinguishable; the approver sees the
  current source and step (one approver decides: no supplier policy rows); a warning names its effect; Stop prevents
  the protected purchase operation. Existing orders remain visible and are not described as canceled because future
  buying is blocked.
- **Recovery:** administrator approving their own submission (self-approval off), stale source or expired decision,
  canceled suspension and supplier state changing after preview. Compare holder and non-holder requests; which grant
  Suspend requires is to verify at execution.
- **Screens/modes:** Supplier360 approval controls, Approvals/Notifications, PurchasePolicy and the consuming RFQ/PO;
  browser/TUI/Standard with clear text in both theme states.

### PUR-04 — Explain the product and supplier price used for a purchase

- **Actor/start:** buyer (Suppliers tab, no BOM), reader (no Suppliers tab), planner (BOM via METHOD_VIEW) and the
  prepared Retail supplier-price editor; `DEMO_1_1` with Ziddleman tiers and agreement price, a pack product.
- **Objective/steps:** ProductFind or purchase line → Product360 → admitted tabs → SupplierPrices → PriceExplain.
  Choose organization, supplier, quantity, date, currency and agreement basis; the editor adds/replaces/expires a
  dated offer and checks a consuming PO. Export the permitted SupplierPrices list as CSV and XLSX through its
  standalone, supplier and product contexts; inspect the workbook's rows, headers/selected columns, active filters,
  quantity units and amount/currency values.
- **Expected:** product identity and usable-for-buying reason remain visible; purchase and stock units are
  understandable; selected tier/agreement/offer and rejected alternatives explain the price. Read-only master tabs
  stay useful; supplier-price edit, standard cost and method actions do not appear through inferred authority.
  Exported rows match the selected supplier/product/organization and filter basis, with no restricted money or
  action-only columns.
- **Recovery:** no price, expired/overlapping offer, unavailable supplier/product, missing conversion, pack quantity,
  selected value outside the current search page and permission removed after opening a dialog.
- **Screens/modes:** ProductFind/Product360 admitted tabs and BOM/Stock descendants, SupplierPrices/PriceExplain;
  browser/TUI/Standard, comparison-style narrow layout, actual CSV/XLSX and document downloads, with excluded-child
  output probes in PUR-30. Terminal export delegation must identify the actual supported action. Products' PRD-11
  owns the supplier-offer workflow from the catalog side.

### PUR-05 — File, approve and complete a purchase request

- **Actor/start:** requester, buyer and approver (no request policy rows, so one approver decides); organization/
  facility, purpose and three request lines.
- **Objective/steps:** NewPurchaseRequest/list → RequestDetail → add/edit/remove lines, quantity/unit, needed date and
  permitted supplier/cost basis → submit → Approve/Refuse → follow the resulting requirements and sourcing links.
  After supply is arranged, use Complete request with its reason; inspect a linked Projects work item's completion
  separately (`complete#RequestFromWork`).
- **Expected:** requester ownership and buying organization are clear; request approval is not PO approval; approved
  quantities become sourceable requirements and later source links account for them. Completing a linked work item
  does not silently complete an unsatisfied purchase request (it stays In Progress).
- **Recovery:** no line, invalid product/unit, missing purpose/date, refusal and resubmission, another requester's
  record, repeated completion, canceled request and lost authority. Retain editable submitted values after a refusal.
- **Screens/modes:** PurchaseRequests, NewPurchaseRequest, shared RequestDetail and Notifications; browser/TUI/Standard,
  repeated line dialogs, long descriptions and requester-only navigation.

### PUR-06 — Source approved request quantities and recover partial conversion

- **Actor/start:** buyer; `BOSS_PUR_REQ_A` (one line, Ziddleman) and a prepared multi-line request with two
  suppliers and one line without a supplier.
- **Objective/steps:** PurchaseRequests row selection or RequestDetail → RequestSourcing → inspect uncovered quantities
  and supplier grouping → Choose supplier/source route → convert → inspect each resulting draft order and request
  links. Correct the failed group (MISSING_SUPPLIER) and retry only its unresolved quantity.
- **Expected:** approved demand, already covered quantity and new allocation stay separate; every result identifies its
  supplier/source line; successful groups survive another group's failure. A retry with the same operation key
  answers the recorded outcome, and another conversion cannot buy the same demand twice.
- **Recovery:** missing/blocked supplier, stale request or concurrently covered quantity, invalid selected line,
  canceled conversion and incompatible customer line for drop-ship. Preserve explicit source selection after error.
- **Screens/modes:** RequestSourcing, PurchaseRequests/RequestDetail, OrderDetail and source links; browser/TUI/Standard,
  bulk selection confirmation and narrow supplier/result grouping. RFQ sourcing continues in PUR-07.

### PUR-07 — Prepare and send an RFQ to several suppliers

- **Actor/start:** buyer with an approved request from PUR-05 or new demand; Ziddleman and Brightline (order
  emails), one supplier with no address and Halvorsen (blocked); captured mail.
- **Objective/steps:** NewQuoteRequest or RequestSourcing's Request quotes → QuoteRequestDetail → maintain
  specification, response date, product/description lines and units → Invite supplier → review recipients → Send →
  inspect per-supplier result, retained RFQ PDF and response links. Record a supplier's decline through the internal
  Declined action. Edit material content and send the new revision; view the old Print as of.
- **Expected:** the RFQ is distinct from an internal request and from each supplier's quote; send results identify
  successful and failed suppliers. Stored issued content reflects what that supplier was sent, and resending a
  changed revision is distinguishable from retrying an unchanged send.
- **Recovery:** missing address, one invalid recipient, blocked supplier, canceled invite/send, no line, expired or
  revoked response link and an edit after issue. Independent recipient failures leave the other sends available.
- **Screens/modes:** QuoteRequests, NewQuoteRequest, QuoteRequestDetail and Requests sourcing action; browser/TUI/
  Standard, PDF/captured attachments and portal continuation in PUR-28.

### PUR-08 — Record an offer and publish an authorized supplier price

- **Actor/start:** buyer, prepared supplier-price editor and reader; requested and standalone quotes, offer validity
  and freight.
- **Objective/steps:** Quotes → QuoteDetail → record supplier reference, answer/validity, line price/unit, promised date
  and supported substitute → Freight estimate → review the answer → Publish price (a selected price/tier) only as the
  supplier-price editor → follow SupplierPrices and a later order's price explanation.
- **Expected:** recorded response, proposed offer and published reusable price are distinct; the original quote basis
  and currency remain visible. A freight estimate is labeled as an estimate. Supplier attachments stay on that quote;
  the publication has its own effective dates and does not follow later award edits (F176 open).
- **Recovery:** negative/invalid values, invalid dates, wrong source item, quote already awarded/closed, unsupported
  substitute and the buyer refused Publish price (no SUPPLIER_PRICE_EDIT).
- **Screens/modes:** Quotes, QuoteDetail, Supplier360/PurchasingQuotes and SupplierPrices; browser/TUI/Standard, two line
  dialogs, localized amount input and actual authorized quote-content download.

### PUR-09 — Compare offers on an intelligible common basis

- **Actor/start:** buyer with two comparable offers, one expired offer, a missing-rate or missing-unit case and a
  quote answering an earlier sent RFQ revision.
- **Objective/steps:** QuoteRequestDetail → QuoteComparison → choose demand line, quantity, display currency and FX day
  → compare original quote basis, normalized unit price, promised date and estimated landed cost → inspect ranking
  explanations → add allocations explicitly → export CSV/print and compare the bytes to the visible basis.
- **Expected:** ranking chooses nothing. Incomparable and expired offers are not ranked; a comparable offer may have
  the lowest unit price while its landed cost remains Unknown because freight is missing. Unknown freight must not
  become zero or a lowest-landed-cost claim. Pack conversion and currency/date basis are explicit. Allocated and
  still-uncovered demand reconcile, and a substitute needs explicit acceptance rather than a hidden default.
- **Recovery:** missing rate/conversion/price, invalid quantity/currency, offer changed after comparison and long
  supplier names. The older-revision quote is not marked (F189, impl §7): record the limit, not a new finding.
- **Screens/modes:** QuoteComparison and QuoteDetail return path; browser/TUI/Standard, keyboard, 390px stacking and
  actual CSV/print. A design split is not evidence that the implemented page preserves selection on Back.

### PUR-10 — Award selected quantities and close the losing invitations

- **Actor/start:** buyer, and the approver of PUR-27's prepared award (`PasAward`) rows; split allocations with one
  valid and one blocked supplier group. Without award rows the commit places at once: run both variants.
- **Objective/steps:** comparison → Award preview → inspect groups, quantities, budget visibility and warnings → commit
  (Place N quotes) or wait on the PurchaseAwardApproval step → approver decides → inspect durable per-group results
  and resulting orders → retry unchanged result → preview closing the RFQ, review regret text/recipients → confirm
  close → inspect revoked losing links.
- **Expected:** each quote group has its own result; valid groups place despite a failed group; award approval and
  purchase-order approval remain distinct (the gate still meets each placed order). A placed quote becomes the order
  with its identity/source links retained, not an unexplained duplicate. Closing leaves awarded orders and
  uncovered demand intact.
- **Recovery:** stale request/quote basis, over-allocation, blocked supplier, budget refusal, missing policy/rate,
  canceled commit, lost response, refused award and award pending at close. Name failed regret recipients and
  preserve other sends.
- **Screens/modes:** Award states, QuoteComparison, Notifications, QuoteDetail/OrderDetail and RFQ detail; browser/TUI/
  Standard with group result inspection and explicit confirmation counts.

### PUR-11 — Create a correctly priced purchase order

- **Actor/start:** buyer and reader; usable stock product, pack product and non-stock service line
  (`BOSS_PUR_SUP_SERVICE`); `BOSS_PUR_PO_A`; the demo gate off and PUR-27's gate-on row.
- **Objective/steps:** PurchaseOrders/NewPurchaseOrder → select organization, supplier and receiving facility → create
  draft → add two lines, inspect resolved supplier price and unit → edit quantity/date/cost center → remove a line →
  review totals and source/terms → Place → reopen from list and inspect status/approval requirement, with the gate
  off and on.
- **Expected:** one purchase part identifies external supplier and internal buyer; defaults derive from policy/profile,
  not a prior record. Price/currency/unit and totals are clear; product usability is checked before purchase. With
  the gate on, placement waits for a current decision even for a prepaid or zero-total order; what a placed order
  shows with the gate off is to record, not assume.
- **Recovery:** no price, unusable product, invalid facility/cost center, empty order, supplier blocked since draft,
  invalid quantity, canceled place and the reader refused. Keep draft values and offer a useful correction.
- **Screens/modes:** PurchaseOrders, NewPurchaseOrder, shared OrderDetail and PurchasingOrderDetail; browser/TUI/Standard,
  repeated line dialogs, quick-create context and meaningful phone columns.

### PUR-12 — Decide current purchase approvals and understand budget effects

- **Actor/start:** buyer (author), approver and administrator (second step from $5,000); gate on; orders either side
  of $5,000, a no-policy case and a stale selected order; a prepared Retail budget for the budget branch.
- **Objective/steps:** placed OrderDetail → inspect approval preview/step and visible budget basis → Approvals/Today →
  approve the current revision → administrator completes the second step → inspect approved state and budget
  commitment. Select several valid orders for bulk Approve with one deliberately stale member; review each result.
- **Expected:** approvers see why their action is available or refused, which revision it covers and who acts next.
  Request reservation, PO commitment and later actual are not counted twice. Budget detail withheld from a buyer is
  not a zero allowance. Overrides require their own grant and reason (Accounting's ACC-26 owns the budget side).
- **Recovery:** self-approval, the administrator taking both steps (separate approver), stale revision, uncovered
  band, expired step, missing rate, budget Stop, refusal reason and independent failed bulk member. No successful
  order is hidden by another failure.
- **Screens/modes:** OrderDetail approval section, Approvals/Notifications, PurchaseOrders bulk result and
  ApprovalPolicies preview; browser/TUI/Standard. Reuse the existing source decision, not a second generic action.

### PUR-13 — Issue the current order and retain the evidence

- **Actor/start:** buyer with an approved order, Ziddleman/Brightline order addresses plus an invalid one, PDF
  support and captured mail.
- **Objective/steps:** OrderDetail → inspect revision and recipient selection → Send → read per-recipient result → open
  issued document/content → compare to current and earlier Print as of → repeat unchanged send → inspect recipient
  history. Whether a send issues a PASS acknowledgement link is to verify; follow it in PUR-28.
- **Expected:** sent revision and approved revision agree (the issued PDF and Approved→Sent never count as a
  revision); each recipient receives the intended PDF and the record retains it. An address already sent to is not
  sent again, and a failed recipient does not undo successful independent sends. Issued content remains
  identifiable after later commercial edits.
- **Recovery:** stale revision, missing/invalid address, PDF unavailable, canceled send, response lost after success and
  expired content link. Distinguish recorded send, queued delivery and actual captured message; inspect unknowns.
- **Screens/modes:** OrderDetail send/as-of/print/content, linked RFQ and agreement output patterns; browser/TUI/Standard,
  actual bytes and captured attachments. Terminal delegation to a browser/download must be truthful.

### PUR-14 — Hold, cancel or close the remaining commitment

- **Actor/start:** buyer and approver (PURCHASE_HOLD_RELEASE); an untouched draft, a sent order and a partly
  received/billed order (§2 continuation).
- **Objective/steps:** OrderDetail → Hold with reason → inspect current hold and next action → Release hold as the
  approver → Cancel order on an untouched order with reason; separately Close remainder on a partly received order
  → inspect canceled quantity, expected receipt and history. Clone an eligible order and review the new draft.
- **Expected:** hold, cancellation and closing a remainder describe different effects. Closing preserves receipts,
  bills and audit history; unrelated holds remain. Clone creates a draft without carrying payments, files or notes,
  and identifies any now-unusable product that must be corrected before placement.
- **Recovery:** the buyer refused Release hold, received/billed order cancellation, missing reason, no remaining
  quantity, canceled confirmation and changed source state. A failure leaves the order and posted facts intact.
- **Screens/modes:** OrderDetail actions and PurchaseOrders views/bulk Close remainder result; browser/TUI/Standard,
  explicit record identity in confirmation and list/Back context after closure.

### PUR-15 — Revise an order and reconcile the supplier's promise

- **Actor/start:** buyer and approver; `BOSS_PUR_PO_ACK` for acknowledgement and reminders; a sent, partly received
  order with a retained old issue (§2 continuation) and the buyer-receiver as concurrent receiver.
- **Objective/steps:** OrderDetail → Change order → inspect the Change hold → propose line/part changes on OrderChanges
  → review old/new values, received/billed/returned/accepted quantities and effects → apply with reason (or cancel the
  change) → approve the new revision → resend. Record acknowledgement and line Promise → inspect
  Acknowledgements/Today → send captured reminders.
- **Expected:** revision preview explains what changes and what prevents it; applying binds to the reviewed receipt
  basis and updates expected receipt/budget/match effects coherently (Warehouse's WH-12 sees the receipt follow).
  Acknowledgement is a claim about the current revision, not an unreviewed price/quantity edit. Print as of recovers
  the earlier commercial content.
- **Recovery:** cut below received quantity, concurrent receipt, stale order, invalid substitution, currency change
  with amounts (CURRENCY_CHANGE_WITH_AMOUNTS), canceled change, supplier accepting with changes/rejecting, an applied
  revision awaiting approval (REVISION_PENDING), superseded acknowledgement and one failed reminder recipient. The
  reminder resend after a failed record write is open (F118): never record exactly-once sending as passed.
- **Screens/modes:** OrderChanges, OrderDetail revision/acknowledgement sections, Acknowledgements and output links;
  browser/TUI/Standard, keyboard grid, long-form/narrow and lost-response scenarios.

### PUR-16 — Approve an agreement and release against its remaining allowance

- **Actor/start:** buyer and approver; active `BOSS_PUR_AGR_A`, template `BOSS_PUR_AGR_TPL`, dated terms and capped
  item quantity/amount.
- **Objective/steps:** AgreementList → New agreement or New agreement from this template → maintain items, terms and
  signers → Add file → submit → approve (PurchaseOrderApproval topic with the agreement as source) → inspect retained
  print → Release from agreement on AgreementDetail and from PurchaseOrders → follow the draft order's agreement
  section and return → change a cap/term with reason and inspect revision/approval implications.
- **Expected:** agreement, item and term dates are legible; approved revision and remaining allowance are distinct from
  ordered, received and billed totals. Release respects price, quantity/amount cap and tolerance and creates a draft
  order. A template is clearly a starting point rather than an active commercial authorization.
- **Recovery:** expired/inactive agreement, excess cap, invalid unit/date, stale approval, missing signer/evidence,
  canceled release, already-consumed quantity and the Services agreement refused. Released orders remain available
  after agreement expiry.
- **Screens/modes:** AgreementList/AgreementDetail, Supplier360/PurchasingAgreements, PurchaseOrders release and
  OrderDetail's agreement section; browser/TUI/Standard, row dialogs, files and current/as-of PDF. Recurring
  releases are not built (F134).

### PUR-17 — Turn a supply shortage into authorized buying work

- **Actor/start:** planner (runs), buyer (converts) and reader; `ZIRET_WH` with mixed buy/make/transfer/outside
  suggestions and customer demand; PUR-27's `planBuyToRequest` row for the request variant.
- **Objective/steps:** Replenishment → SupplyPlanning → select `planFacilityId` and horizon → run/read current plan →
  inspect demand/supply, held pending-release lines, exception and freshness → choose supplier/source → select
  eligible buy/outside suggestions → convert to draft orders (or requests sent for approval with `planBuyToRequest`)
  → follow result and refresh plan.
- **Expected:** the plan identifies its facility set and timestamp; draft converted orders count as supply and the same
  demand is not bought twice (DEMAND_ALREADY_COVERED). Purchasing's conversion creates no work order; Mantle
  converts no transfer anywhere (`METHOD_NOT_CONVERTED`, observed in MFG-24), and Manufacturing's MFG-24 converts
  make. The planner can run but not convert.
- **Recovery:** stale/superseded run, no source, missing method read, snoozed rule, held stock, blocked supplier,
  concurrent converter, already-covered demand and canceled selection. Partial results name the suggestion.
- **Screens/modes:** SupplyPlanning, InventoryAvailability, RequestSourcing/OrderDetail source links; browser/TUI/
  Standard, selected-row confirmation and narrow demand/supply detail. Customer drop-ship route continues PUR-23.

### PUR-18 — Set reorder levels and a schedule with visible effects

- **Actor/start:** planner (STOCK_POLICY_PLAN), buyer and reader (refused); one item with history and one without it at
  `ZIRET_WH`.
- **Objective/steps:** ReorderRules/Rules → New rule/Edit (min/max or fixed quantity, supplier) → inspect the
  equivalent InventoryAvailability/Policy → snooze → SuggestLevels choose history/lead/safety/cover basis → preview →
  apply selected suggestions with reason → PlanSchedule save timing and preview a run → revisit plan and schedule.
- **Expected:** rule, suggestion and applied value are distinct; missing demand/lead time is named, not zero demand;
  selected valid rows apply despite another refusal. Snoozing remains visible in shortage planning. The schedule
  identifies whose permissions execute it and its actual last result.
- **Recovery:** invalid min/max/day values, unavailable facility/product, no history, no reason, canceled apply,
  revoked scheduler authority and one failed scheduled scope. Existing values persist after an invalid submission.
- **Screens/modes:** all three ReorderRules children, InventoryAvailability/Policy and SupplyPlanning; browser/TUI/
  Standard, large localized quantity edits, selected-value labels, dates and keyboard/narrow forms.

### PUR-19 — Receive a purchase and reserve the right accepted stock

- **Actor/start:** buyer (refused receiving), buyer-receiver and the prepared standalone buyer-receiver; a fresh
  approved PO with a customer-demand peg, and `BOSS_PUR_PO_RCV` with its ASN.
- **Objective/steps:** OrderDetail → Expected receipt (ASN) (`ensure#PurchaseReceipt`) → open ShipmentDetail → inspect
  lines and locations → Receive a partial quantity or Receive all as expected → inspect accepted/rejected/held
  amounts → Finish receipt for only the intended remainder → follow quality outcome → reserve eligible received stock
  for its linked sales demand (ReceiptPegs).
- **Expected:** a repeated Expected receipt opens the same receipt, which Warehouse's New receipt also reopens
  (WH-10); receiving uses Warehouse's stock services and facility authority. Expected, received, accepted, rejected,
  held and released amounts are separate. Reservation consumes only eligible stock and names the customer order
  line; a receiving confirmation is not bill approval, and Create draft bill is AP's (PAYABLE_EDIT).
- **Recovery:** buyer without STOCK_RECEIVE, wrong location/facility, over-receipt, tracking/inspection requirement,
  stale row, canceled finish, locked posting date and a demand already reserved elsewhere. Preserve unrelated receipts.
- **Screens/modes:** Receipts, OrderDetail receipt section, Purchasing ShipmentDetail and ReceiptPegs; browser/TUI/
  Standard, row entry and actual saved stock/result. Warehouse's own receiving (WH-10–12) is a bounded handoff.

### PUR-20 — Explain an inspection and complete its permitted disposition

- **Actor/start:** buyer (read only) and prepared buyers holding Warehouse's inspect and quality-manager groups (the
  Warehouse users have no Purchasing root); PUR-19's quarantined receipt.
- **Objective/steps:** Receipts or Supplier360/PurchasingReceipts → Inspections → QualityInspection → inspect source
  quantity and template → record permitted results/evidence → verify → dispose accepted/rejected units → return to
  receipt and available stock. Open InspectionTemplates through the current entry and maintain a disposable template.
- **Expected:** inspect, verify and disposition remain separate actions; an accepted result alone does not imply
  released stock. Supplier quality context links to the right order/receipt and shows remaining held quantity.
  Template changes do not rewrite a completed inspection's recorded evidence.
- **Recovery:** missing sample/result, invalid quantity, wrong source type, missing grant, stale result, canceled
  disposition and an inspection file unavailable to the actor. Any offered certificate is Manufacturing's link (F190).
- **Screens/modes:** Inspections, QualityInspection, InspectionTemplates, Supplier360/PurchasingReceipts and receipt
  return; browser/TUI/Standard, two result rows, file delegation and narrow/keyboard samples. Warehouse's WH-13 owns
  the full quality workflow.

### PUR-21 — Accept purchased services and reconcile subcontract output

- **Actor/start:** buyer or buyer-receiver with a non-stock service PO from `BOSS_PUR_SUP_SERVICE`; the draft service
  PO of Manufacturing's MFG-25, placed/approved/sent here through PUR-11–13's controls; its dispatch and output are
  MFG-26's (on the Warehouse route WH-30 reviews). Do not use the shared `BOSS_WH_SUB_PO`.
- **Objective/steps:** OrderDetail → Record acceptance on the non-stock line → quantity/date/acceptor/evidence →
  confirm → inspect acceptance and bill eligibility. For subcontracting, follow the PO's source operation to
  dispatch/custody and the output receipt on the owners' side, then return to the PO's acceptance and matching
  evidence.
- **Expected:** ordinary acceptance uses `mantle.order.OrderServices.accept#ServiceItem` (PURCHASE_ORDER_EDIT or
  STOCK_RECEIVE, organization scope, at most as ordered). Subcontract acceptance comes from
  `mantle.work.ProductionServices.receive#SubcontractOutput` (STOCK_ISSUE, Warehouse's side): vendor-custody issue,
  production-valued output and service acceptance/accrual stay associated and happen once. Do not accept the
  subcontract line again or value output at the service PO price. Production cost close is Accounting's.
- **Recovery:** stock line submitted as service (NOT_SERVICE), over-acceptance (QUANTITY_EXCEEDS_ORDERED), canceled
  PO, missing evidence, same-operation retry, wrong organization and missing dispatch/output prerequisites. A missing
  physical step remains pending.
- **Screens/modes:** OrderDetail acceptance/source/receipt/bill sections, Supplier360/SubcontractOrders, Manufacturing
  and Warehouse handoffs; browser/TUI/Standard on the built routes, including useful read-only buyer presentation.

### PUR-22 — Resolve a supplier bill's match exception without crossing finance authority

- **Actor/start:** buyer (upload, PAYABLE_IMPORT), buyer-matcher, `retail.finance.ap` (AP intake) and
  `retail.finance.approve` (finance continuation), and reader; partial accepted receipt (PUR-19/20, or WH-12's),
  price variance, duplicate bill and PUR-28's uploaded bill.
- **Objective/steps:** Bills/PO → Upload supplier bill or (AP) Create draft bill → InvoiceDetail → inspect source,
  holds and exception lines → InvoiceMatch choose accepted receipt/service evidence → apply (and unapply) →
  MatchExceptions reevaluate selected exceptions → Ask to release with reason → finance continuation → reopen bill
  and PO. Preview/link a bounded legacy match batch with one ambiguous row and inspect its named result.
- **Expected:** bill quantity cannot be justified by merely received or rejected stock; service acceptance is explicit.
  Buyer import, matching, finance hold release, approval and payment are separate. Buyer sees useful status while
  restricted payment/GL detail is withheld. A duplicate supplier reference identifies the existing bill.
- **Recovery:** invalid/quarantined file, duplicate reference, the buyer refused matching, over-match, ambiguous legacy
  receipt, price/quantity hold, stale receipt/acceptance and independently failed reevaluation. Preserve successful
  members; which grant the legacy link needs is to verify.
- **Screens/modes:** BillList, InvoiceDetail, InvoiceMatch, MatchExceptions, PO bill/prepayment and Supplier360/Bills;
  browser/TUI/Standard with actual upload/content handling. Landed cost (Allocate to receipts, ACC-23) and AP
  payment are bounded owner handoffs; ACC-11/12 review Accounting's own mount on `BOSS_ACCT_ORG` bills.

### PUR-23 — Confirm a drop-ship delivery from its commercial evidence

- **Actor/start:** buyer and `ziddleman.billing`; `BOSS_PUR_DROPSHIP`, `DEMO_3_1_CS`, a prepared Retail sales line of
  `DEMO_3_1` and PUR-28's delivery report; the gate off and on.
- **Objective/steps:** Supplier360/PurchasingDropShip inspect facility/integration → route an eligible customer line
  from RequestSourcing, SupplyPlanning or Drop-ship from supplier on the customer order → inspect resulting purchase
  and linked sales lines → approve/send as required → read the supplier report → buyer Confirm delivery/Confirm line
  with quantity/tracking → inspect purchase delivery, sales shipment, invoice and remaining quantity → repeat the
  completed confirmation.
- **Expected:** report receipt and buyer confirmation are visibly distinct; the confirmation is not prefilled from the
  report (F174). `report#DropShipDelivery` ships/posts nothing; `finalize#DropShipPurchaseOrder` performs the
  authorized delivery and linked customer fulfillment. Drop-ship purchase delivery is not received into the local
  warehouse. Partial quantities and tracking reconcile.
- **Recovery:** missing price, blocked supplier, order waiting approval, wrong sales line/facility, ambiguous product,
  excessive quantity, canceled confirmation and uncertain response. A repeated completed outcome creates no new
  delivery.
- **Screens/modes:** Supplier360/PurchasingDropShip, PurchaseOrders Drop-ship view, OrderDetail/OrderDropShip and source
  routes; browser/TUI/Standard; customer invoice outcome through its owner.

### PUR-24 — Return received goods to a supplier and follow credit or replacement

- **Actor/start:** buyer (RETURN_AUTHORIZE), reader (refused) and `retail.finance.ap` (PAYABLE_EDIT) for the
  supplier credit; PUR-19/20's rejected and released units. Send-back and ship are WH-27's.
- **Objective/steps:** SupplierReturns or receipt/order → New supplier return → Add exact eligible receipt quantities
  and response → Record RMA → Authorize (`authorize#SupplierReturn`) → print ReturnAuthorization → follow Warehouse's
  send-back and ship → reopen ReturnDetail → AP settles the eligible supplier credit, or the buyer uses Replace →
  inspect the replacement PO and its expected receipt. Inspect a return Warehouse created and the buyer authorizes.
- **Expected:** receipt provenance and returned/shipped/credited/replaced quantities remain clear. Warehouse
  `ship#SupplierReturn` moves stock and settles nothing; `settle#Return`'s supplier credit needs PAYABLE_EDIT and the
  shipped-back/billed limits, and replacement excludes its quantity from credit. A physical return is not a promise
  to refund unbilled stock.
- **Recovery:** wrong return direction (NOT_SUPPLIER_RETURN), excess receipt quantity, missing RMA/evidence, empty
  return, canceled authorization, unshipped or unbilled credit, repeated replacement and unavailable supplier.
  Warehouse ships a whole return (F324 in its review). Retain original receipt quantities/history.
- **Screens/modes:** SupplierReturns, ReturnDetail, ReturnAuthorization, Supplier360/PurchasingReturns, order links and
  Warehouse/Accounting continuations; browser/TUI/Standard, actual printed authorization and repeat-result inspection.

### PUR-25 — Evaluate supplier performance and record a risk with evidence

- **Actor/start:** buyer (SUPPLIER_SCORECARD_EDIT) and reader; suppliers with five or more and with fewer eligible
  receipts, a score policy and an active risk.
- **Objective/steps:** Scorecards → Evaluate suppliers for a stated period → inspect per-supplier results →
  ScorecardDetail metric drill to original promise, receipt, rejection and other evidence → recalculate → compare
  retained evaluations → Record risk/End → follow Supplier360/PurchasingPerformance and a buying-policy consumer.
- **Expected:** denominators, period, policy version and evidence distinguish a poor score from insufficient data.
  Recalculation retains the previous evaluation. Any Warn/Block effect is explained separately from manual risk text
  and supplier approval; a short sample does not silently become a buying ban, and no per-document override exists
  (F178).
- **Recovery:** missing/invalid evidence, unsupported metric, empty period, one failed supplier evaluation, reader
  refused, stale policy/risk and canceled action. Date changes do not restate a retained evaluation.
- **Screens/modes:** Scorecards/ScorecardDetail, Supplier360/PurchasingPerformance and ScorecardPolicies;
  browser/TUI/Standard, metric drill/Back, two risk rows and actual CSV contents.

### PUR-26 — Explain procurement progress and spending from source to report

- **Actor/start:** buyer, reader and a separately authorized finance/budget reader; linked request/order/receipt/
  bill/payment.
- **Objective/steps:** Home/Performance → Spend, Commitments, ProcurementTracker, PurchaseHistory and SupplierStatement
  → choose organization/supplier/product/date/currency/stage basis → drill to source and return → export CSV and Print
  (html-print) → compare values and restrictions with Supplier360 and Product360/PurchaseHistory.
- **Expected:** committed, billed, reserved and actual are labeled and not summed indiscriminately. The tracker shows
  missing steps as such; bill/payment details depend on grants. Currency/date/filter basis survives output. Supplier
  statement balance is explained from its actual bill/credit/payment inclusion.
- **Recovery:** no rows, mixed currencies, unavailable source, amount withheld, boundary dates, historical corrected
  record and export error. A restricted drill must not leak identity or amounts in CSV/print or the response payload.
- **Screens/modes:** the five report pages, Home spend summary, supplier/product consumer tabs and linked
  InsightsRecord helper where authorized; browser/TUI/Standard with actual downloaded bytes and narrow tables.

### PUR-27 — Change purchasing policies and prove the intended consumer

- **Actor/start:** administrator (Settings is admin-only) with the recorded Retail baseline (§2); approver for the new
  steps; buyer and reader refused.
- **Objective/steps:** SettingsHome → New purpose/category, Edit → PurchasePolicy: dated row turning the approval gate
  on, unapproved supplier Stop and `planBuyToRequest`, with reason → ApprovalPolicies: add `PasAward` steps and
  Change/End an order step, preview amount/source type → ScorecardPolicies change basis, criterion and response rule →
  reload → hand each change to its consumer (§2 continuations) → restore the baseline when they are done.
- **Expected:** inherited/default versus dated local values are clear; one form preserves unrelated policy fields.
  Required reasons, effective dates, eligible approvers and amount-band boundaries are understandable. A configured
  option whose consumer is not built (recurring release, F134) is a limit, not a working workflow.
- **Recovery:** overlapping approval bands, no eligible quorum, invalid percentages/dates, stale expected row, wrong
  organization, missing edit grant and canceled end. A refused update preserves the form and the effective policy.
- **Screens/modes:** SettingsHome, PurchasePolicy, ApprovalPolicies, ScorecardPolicies and consumers in PUR-03, 10–12,
  17, 23 and 25; browser/TUI/Standard, keyboard, long labels, localized numeric edit samples.

### PUR-28 — Receive a supplier response through the public handoff

- **Actor/start:** buyer, `ziddleman.billing` and a second supplier contact invited here; local `ZIZI_PORTAL`
  (`portal.zizi.localhost`), the demo quote and acknowledgement links, and fresh links from PUR-07/13.
- **Objective/steps:** Supplier360 Invite to the Supplier app → captured invitation/contact access → SupplierHome → open
  only a sent RFQ → QuoteResponse enter offer → save draft → reopen private draft → submit with a supported file →
  inspect receipt and the internal quote and PurchaseSupplierResponse notice. Open the current PO →
  OrderAcknowledgement accept/change/reject and line promises → buyer review. Submit a drop-ship delivery report on a
  drop-ship order's OrderAcknowledgement (for PUR-23) and a bill through BillUpload (for PUR-22's intake).
- **Expected:** external pages show the supplier's published document at its sent revision, no competitor quote,
  internal request, unrelated organization or internal navigation. The saved draft stays private until submitted;
  internal Declined is PUR-07's. Late responses are accepted and marked (F171). Acknowledgement changes neither
  ordered price/quantity nor stock/payment. Scanned attachments and repeated responses stay on the right record.
- **Recovery:** wrong contact/site, revoked/expired link, superseded revision, unsent RFQ, canceled quote/order,
  throttled request, upload scan failure, duplicate bill and lost response. QuoteResponse and OrderAcknowledgement
  offer no file downloads (F173): record the limit rather than manufacturing it from the design.
- **Screens/modes:** PASS SupplierHome/QuoteResponse/OrderAcknowledgement/BillUpload and internal return points; public
  browser desktop/390px/keyboard plus BOSS buyer modes. BillUpload's own review is Accounting's ACC-30; do not claim
  remote PASS coverage from a local success or start another runtime without its explicit execution scope.

### PUR-29 — Keep discussion, files and issued documents with the correct record

- **Actor/start:** buyer, reader and a restricted counterpart on supplier, request, RFQ, quote, PO, agreement and return.
- **Objective/steps:** owning record → Chatter/Files or named content control → inspect existing evidence → upload a
  permitted local file → post permitted discussion → reload/follow notification → download original and issued content
  → compare record identity and access after navigation to another record and Back.
- **Expected:** files distinguish original supplier evidence from generated issue revisions; discussion audience and
  record identity remain visible. Read-only users get useful readable content without write controls. Async
  completion after navigation cannot attach the upload or message to the destination record.
- **Recovery:** missing/deleted file, denied record, invalid/oversized/quarantined file, failed upload, lost grant,
  canceled dialog and same-named files on two records. Error recovery retains the intended record and entered message.
- **Screens/modes:** Chatter/RecordFiles with their TUI helpers, Supplier360 Documents/Conversation, Product360/Documents/
  Index and record-specific `rfqContent`, `quoteContent`, `orderContent`, `agreementContent`; browser/TUI/Standard,
  inspected bytes and explicit terminal upload/download delegation.

### PUR-30 — Reconcile permission, organization and context boundaries

**Next pass.** Prepare a buyer with one organization, an administrator with the qualifying active-organization filter grant alone, and a non-system administrator with that grant plus PURCHASING_ALL_ORGANIZATIONS. Reopen the organization selector and compare accessible orders for the same pair of organizations. Record which organization survived Back. See [Purchasing scope](../service/ironstone/purchasing/Purchasing.js).

- **Actor/start:** the §2 actors: narrow holder/non-holder pairs, `purchasing.services` against `BOSS_PUR_PO_SVC`,
  `BOSS_PUR_AGR_SVC` and `BOSS_PUR_SUP_SVC_ORG`, `manufacturing.buyer` (buyer grants, no root), the prepared
  standalone buyer-receiver/matcher and `ziddleman.billing`.
- **Objective/steps:** reconcile refusals collected in earlier activities → inspect outstanding direct routes,
  transitions, choices, palette/record links, inherited children, exports and content download → repeat with the
  rightful holder → verify the requester's own scope, shared supplier with private organization records, and the
  external supplier. Include the inherited Product360/Prices CSV/XLSX endpoints: compare an authorized
  owning-context output with the Purchasing context's actual refusal or omission.
- **Expected:** root and area authorizations, record ownership and service permission all hold. Forged `appRoot`,
  organization, supplier, facility or source IDs do not widen access; no restricted money is sent then hidden. The
  standalone buyer receives and matches from Purchasing without the Warehouse or Accounting launcher
  (`purchasing.buyreceive` holds the Warehouse root, so it does not show this).
- **Recovery:** expired grant/relationship, foreign active organization, missing record, private supplier contact,
  unavailable choice selection and permission lost after preview. Distinguish validation failure from the refusal.
- **Screens/modes:** remaining inventory boundaries across Material/TUI/Standard and output endpoints; a targeted
  access/isolation activity. Broad automated coverage already lives in acceptance PurchasingAccessWalk.

### PUR-31 — Reconcile cross-app continuity and remaining modes

**Next pass.** From a supplier address with a location, open View map, check the supplier and return to the same supplier record. Compare the same address in a read-only role.

- **Actor/start:** selected owner/consumer pairs and the unresolved mode/branch ledger from PUR-01–30.
- **Objective/steps:** follow each handoff below from cold entry, with one record identity, Back and a direct bookmark
  after a fresh app navigation; open the counterpart only as far as the handoff. Finish remaining TUI, Standard,
  narrow and output samples.
- **Expected:** app context supplies the appropriate actions and return path without changing the record or authority.
  Purchasing's money/stock/quality handoffs agree with the owning review, and later shared corrections work for a
  representative second consumer. Unbuilt transfer conversion or an external dependency is an explicit unresolved
  branch.
- **Recovery:** missing owner launcher, inaccessible counterpart, stale origin URL, changed selected record, lost
  browser state and unsupported terminal action. Preserve the first meaningful refusal and a useful way back.
- **Screens/modes:** every remaining mapped inspection, defaults, helpers and outputs; observed modes recorded by
  activity. Stop only with passed evidence or a named blocked/deferred/failed continuation, never an inferred all-pass.

| Handoff | Counterpart side (review) | Purchasing side |
| --- | --- | --- |
| Purchase receipt prepared by a buyer (`ensure#PurchaseReceipt`) | Warehouse WH-10: `warehouse.receive`'s New receipt reopens it | PUR-19: `purchasing.buyer` prepares it (Expected receipt) on a fresh order |
| Purchase revision on an open receipt (`apply#PurchaseRevision`) | Warehouse WH-12 | PUR-15 |
| Receipt finish and quality | Warehouse WH-12/13 on Warehouse's mounts | PUR-19/20 on Purchasing's ShipmentDetail and QualityInspection mounts |
| Bill intake, match and hold release (Shared InvoiceMatch) | Accounting ACC-11/12 on `BOSS_ACCT_ORG` bills (`finance.*`); Warehouse WH-12 supplies the receipt | PUR-22 on the Retail bill: `purchasing.buymatch`, `retail.finance.ap`, `retail.finance.approve` |
| Supplier return send-back and ship (`ship#SupplierReturn`) | Warehouse WH-27 creates, sends back and ships | PUR-24: authorization (`authorize#SupplierReturn`), replacement and the supplier credit (`settle#Return`, `retail.finance.ap`) |
| Supply plan buy conversion | Manufacturing MFG-24 shows buy rows only and observes the transfer refusal | PUR-17 on Purchasing's mount |
| Outside-processing service PO | Manufacturing MFG-25: request and `manufacturing.buyer`'s conversion to a draft | PUR-21 places, approves and sends it through PUR-11–13's controls |
| Subcontract output and service acceptance (`receive#SubcontractOutput`) | Manufacturing MFG-26 drives the receipt for MFG-25's PO; Warehouse WH-30 reviews the route on `BOSS_WH_SUB_PO` | PUR-21 reads the acceptance on OrderDetail |
| Supplier offers and catalog | Products PRD-11 | PUR-04/08 on Purchasing's SupplierPrices and Product360 |
| Budget commitment | Accounting ACC-26 on `BOSS_ACCT_BUDGET` | PUR-12 on a prepared Retail budget |
| Landed cost (Allocate to receipts) | Accounting ACC-23 | PUR-22 link only |
| PASS BillUpload | Accounting ACC-30 reviews the page | PUR-28 submits one bill only as PUR-22's intake input |

## 5. Existing checks and future verification

This is a source inventory of available checks, not a report of new execution. Names omit `.spec.js`. There are
**14 Purchasing server regression specs** (`test/Purchasing/`, with helpers `PurchasingSpecLib.js` and
`PurchasingDropShipLib.js`), **one browser regression walk** and **18 server acceptance specs**
(`test/acceptance/Purchasing/`). `PurchasingOrdersWalk` exists in both `test/client/Purchasing/` and
`test/acceptance/Purchasing/`, so name the suite with any `--spec`. There is no `test/acceptance/client/Purchasing/`; PASS's
supplier browser walks are in mr-pass.

| Current coverage | Source / what it establishes when run | Activities / remaining review |
| --- | --- | --- |
| BOSS access rules | regression `PurchasingAccess`: root/area/capability/scope, selected choices, direct operations and composed receiving/matching access | PUR-01, 30; live discoverability, direct descendant and mode gaps still pending |
| Supplier and app presentation | regression `PurchasingSuppliers`, `PurchasingApprovals`, `PurchasingOrders` | PUR-02–03, 11–14 |
| Requests and sourcing | regression `PurchasingRequests`, `PurchasingSourcing` | PUR-05–10 |
| Supply and agreements | regression `PurchasingAgreements`, `PurchasingReplenishment` | PUR-16–18 |
| Receipt, finance and return context | regression `PurchasingReceiving`, `PurchasingBills`, `PurchasingReturns`, `PurchasingDropShip`, `PurchasingRevisions` | PUR-15, 19–24; server presentation/transition checks, not observed browser flows |
| Performance | regression `PurchasingPerformance` | PUR-25–26 |
| Single browser golden path | `test/client/Purchasing/PurchasingOrdersWalk`, registered in `test/client/suite.js`: buyer creates/places, approver approves, buyer sends at 1280×1000 | PUR-11–13; not modes, recovery, outputs or other workflows |
| Acceptance foundation/access | `PurchasingFoundationWalk`, `PurchasingAccessWalk` (standalone buyer, isolation by URL, mount, export, print, palette, link, choice, search and the Supplier app) | PUR-01, 28, 30–31 |
| Acceptance supplier/order/approval | `PurchasingSuppliersWalk`, `PurchasingOrdersWalk`, `PurchasingApprovalsWalk`, `PurchasingRevisionsWalk` (they toggle the gate and Warn/Stop on dated rows) | PUR-02–03, 11–15, 27 |
| Acceptance demand/source/award | `PurchasingRequestsWalk`, `PurchasingSourcingWalk`, `PurchasingAwardWalk` | PUR-05–10 |
| Acceptance agreement/planning | `PurchasingAgreementsWalk`, `PurchasingReplenishmentWalk`, `PurchasingReplenishmentRoutesWalk` | PUR-16–18, 23 |
| Acceptance physical/financial handoffs | `PurchasingReceivingWalk`, `PurchasingBillsWalk`, `PurchasingReturnsWalk`, `PurchasingDropShipWalk` (spec-local Retail finance users) | PUR-19–24 |
| Acceptance performance and static render | `PurchasingPerformanceWalk`; `PurchasingServerStatic` (every Purchasing XML screen's static check as `john.doe`) | PUR-25–26, 31; static check is not a browser journey |
| Acceptance sweeps | root `AppStructure` (every Purchasing route on PurchasingSpecLib's route fixtures) and `TuiRender` (tui mode) | The app's one sweep per mode; do not add another |

| Owning component checks | Actual rule/contract and review use |
| --- | --- |
| Mantle `test/order/` PurchasePolicy, PurchaseOrders, PurchaseApprovals, PurchaseHoldPermission | Buying policy, ordered product/price, approval gate/steps, holds and source authority; PUR-03, 11–14, 27 |
| Mantle `test/order/` PurchaseRequests, Sourcing, SourcingAwards, PurchaseRevisions | Request demand, issue/offer/award operations, revision/receipt race and retries; PUR-05–10, 15 |
| Mantle `test/order/` PurchaseReceipts, PurchaseBills, PurchaseReturns, DropShip | Physical/commercial handoff and bill/return/delivery rules; PUR-19–24 |
| Mantle `test/party/` PurchaseAgreements, SupplierScorecards | Agreement version/cap/release and evidence-based evaluations; PUR-16, 25–27 |
| Mantle `test/product/` SupplyPlanning, Replenishment, ReplenishmentRoutes | Netting, conversion, repeated demand, stock policy and source routes; PUR-17–18, 23 |
| Mantle `test/order/` SupplierPortal | Published revision, external scope, repeated response, revocation and delivery report; PUR-28 |
| Mantle acceptance `order/PurchaseApprovalBudgetWalk`, `party/PurchaseAgreementWalk` | Complete owner scenarios; run only on request |
| PASS `test/Supplier/SupplierPages`, `test/Billing/Portals`, `test/client/PortalHttp` | Page/operation projection and portal baseline; inspect exact asserted branches before relying on them |
| PASS `test/acceptance/SupplierPortalFixtures`, `test/acceptance/client/SupplierPortalHttp`, `RemoteHttp` | Public quote/acknowledgement flow, setup and the remote authority; local and remote outcomes are distinct |
| Warehouse/Manufacturing/Accounting rule and acceptance families | Owner checks for stock/quality, subcontract output, close and finance settlement; do not duplicate them in BOSS Purchasing |

The implementation's verification table (impl §8) is provenance; some of its contexts predate the current suites.
Read current assertions and setup/`dependsOn` before selecting a run. No historical passed count closes a present
activity, and a rendered source sweep never proves visible navigation or output bytes.

### Verification rules for later refinements

These rules govern the refinement pass, and the commit rule applies in both; the review pass corrects nothing and
commits no source (§2). The suite rules are the [testing skill](../../../../../.agents/skills/testing/SKILL.md) and
[Build-Test](../../../../../docs/Build-Test.md#the-two-suites) with [rendering screens in
tests](../../../../../docs/Build-Test.md#rendering-screens-in-tests). Purchasing specifics:

- **While working.** From the mr-moqui root on a built binary: `./moq test mr-boss --spec PurchasingRevisions
  --nobuild`, the owning Mantle spec when its rule changes, and the golden path
  `./moq test-client mr-boss --serve --spec PurchasingOrdersWalk --nobuild` (needs mail capture and the approver).
- **Before committing a refinement.** Follow the current [repository checks](../../../../../docs/Build-Test.md#before-a-commit) for the files changed.
- **Acceptance.** Existing scenario and fixture specs are references for the reviewer. Run one when the user asks or when it was added or changed, in which case only that spec runs. Each full component suite needs permission for that run.
- **Rendering.** The app's sweeps are AppStructure and TuiRender in acceptance. Across regression a screen renders at
  most once per mode with all its checks, in tui as well only for the 21 screens and 6 templates with their own
  `render-mode` sections. No role × mode matrix, second golden path, Mantle rule retested through a BOSS wrapper or
  screenshot baseline.
- **Budgets.** Use the current [regression budget](../test/budget) and the budget of each other component touched. A regression spec over 15 seconds fails the run: move it to acceptance or delete it. No budget is raised without the user's agreement.
- **Lint.** `moqui lint --screens <report-file>` for changed screens (the argument is an overwritten output report,
  never a screen path), compared with the baseline; Markdown-only edits need none.
- **Evidence** stays in ignored `plans/ui-refinement-evidence/boss-purchasing/` in the framework repository; redact
  portal tokens and never commit screenshots, credentials or tokens.

## 6. Coverage, findings and running record

**December 4 preparation.** Source checked at `320ea2e8`. The [next pass](#next-pass--december-4-2026) lists the priority activities. Record fresh outcomes here with the activity ID, actor, mode, observed result and evidence. Earlier dated outcomes retain their original scope.

### December 4, 2026 business-branch follow-up

All 31 primary Purchasing transactions and their recorded recovery paths have been exercised across both passes. The historical tables below retain earlier open items and checkpoints. Remote PASS authority, production mail and carrier delivery were outside these local fixtures. Screen widths, individual recovery permutations and assistive-technology combinations were sampled as recorded.

Each fixture has its own database. Numeric identifiers below refer to the stated owner and workflow. The files are in the continuation archive under `supply/branches/`.

| Activities | Owner, action and verified result | Evidence |
| --- | --- | --- |
| PUR-12, PUR-27 | A USD 5,600 placed order needed two different people. The first approver saw step 2 pending, and the administrator approved that step. On a separate Retail order two browser tabs approved revision 2 simultaneously. One succeeded, the other received ORDER_NOT_PLACED and reload retained one approval. | `pur12-first.json`, `pur12-second.json`, `pur12-concurrent-{decisions,final}.json` |
| PUR-12, PUR-27 | A USD 75 order against a USD 50 Retail budget stayed placed after BUDGET_EXCEEDED. The separate authorized Retail approver entered an override reason, approved and reopened the order. The owner budget scenario covered the warning and released commitment. | `pur12-{stop,override,overridden-reopened}.json`, `owner-results.txt` |
| PUR-17, PUR-19, PUR-31 | The receiving buyer received two of three units for Retail sales order 100053:01, reserved exactly those two from the receipt and split the remaining unit onto inbound shipment 100102. The original shipment 100052 was delivered. | `pur19-{two-received,two-reserved,backordered}.json` |
| PUR-22, PUR-26, PUR-31 | Purchasing requested release of the price/quantity hold on USD 76 Retail bill 100051. An independent Finance approver released the hold with a reason and approved the bill. AP created a check run, Finance approved it and Treasury executed it. Reopening run 100051 showed one paid bill, one application and zero failed payments. Purchasing and Finance each reopened the same bill. | `pur22-{asked,finance-released,finance-approved,run-submitted,run-approved,run-executed,run-reopened,finance-paid,buyer-after-payment}.json` |
| PUR-15, PUR-28 | At 390 pixels ziddleman.billing accepted one supplier order with a revised December 16 promise and rejected another discontinued order. Reopening each independently preserved its answer and the buyer-review state. | `pur28-{change,reject,change-reopened,reject-reopened}.json` |
| PUR-18 | With the planner as recorded owner, the scheduled dispatch ran a due Retail plan once, persisted the scheduled execution and next due date, then skipped that Retail scope on an immediate second dispatch. The original inactive configuration was restored. | `owner-results.txt` |
| PUR-13, PUR-29 | The buyer sent revision 2 of order 100102 to local capture. Reopened order content and Current Print each produced a 35,649-byte PDF. Their extracted text matched, including quantity, price, total and order identity. Their file hashes differ. The purchase-order owner scenario independently verified PDF attachment, recipient, once-only retry and retained issue. | `pur13-{issued,print}.pdf`, `pur13-issued-readback.json`, `owner-results.txt` |
| PUR-18, PUR-19 | The Retail planner saved a 12-hour schedule, saw its next time after reload, then ended it. The receiving buyer opened backorder 100102, received the last unit, reserved it, and reopened the customer peg. It showed one reserved here and zero waiting. Two units remained reserved on the first receipt. | `pur18-schedule-{before,saved,ended}.json`, `pur19-backorder-{received,final}.json` |
| PUR-23, PUR-28, PUR-31 | At 390 pixels Ziddleman reported one of two DEMO_3_1 on PO 100052 with tracking DEC4-PART-ONE. The buyer saw the supplier report in the order, confirmed one line, reopened one delivered, confirmed the remainder under DEC4-FINAL-TWO, reopened two delivered and followed customer order 100051. These are public-fixture IDs. | `pur23-{supplier-partial-report,buyer-partial,buyer-final,sales-handoff}.json` |
| PUR-24 | The buyer selected receipt 100051 with seven eligible units, recorded RMA DEC4-RET-ONE and authorized return 100000 for one. From Material the printed authorization initially had an empty HTML body. After PUR-UI-006 the buyer printed the same return with RMA, supplier, PO, receipt, quantity, reason and response. Warehouse WH-27 separately recorded outbound stock and shipment. | `pur24-{eligible,created,authorized,print-routes,print-corrected}.json`, `pur24-authorization-corrected.txt` |
| PUR-02, PUR-03 | Purchasing created individual supplier Lee December Supply Review. The buyer selected it and Northwind together, chose a category and received “2 of 2 suppliers updated.” The approver refused the pending Northwind supplier with a reason and the buyer resubmitted to three approvers. | `pur02-{individual,bulk-category-saved}.json`, `pur03-{refused,resubmitted}.json` |
| PUR-04, PUR-05, PUR-07, PUR-27 | ProductPricePolicy verified tier/date boundaries, overlap refusal and a stale successor. The Retail administrator posted two request steps; step one left 100011 submitted and step two created its three requirements. Correcting an RFQ contact address after a two-of-three send delivered one PDF only to the remaining supplier; retry created no further send. | `owner-results.txt` |
| PUR-08, PUR-11 | The buyer entered unsolicited phone quote 100104 and added a seven-unit line at USD 7.25. For Retail order 100103 the buyer added two priced rows, changed line 01 from two to three and set its description and cost centre. The buyer removed the five-unit second line, placed the three-unit USD 27 order and reopened it. | `pur08-{standalone,standalone-line}.json`, `pur11-{order-current,removed,edited-placed}.json` |
| PUR-13, PUR-21, PUR-25 | Resending order 100102 at the same revision reported zero of one sent. A buyer’s 4-of-3 service acceptance was refused with QUANTITY_EXCEEDS_ORDERED. The buyer then saved two with evidence comments. The owning MaintenancePurchases case recorded a technician’s linked photo and retried under the same key. The buyer ended a dated scorecard risk with a reason and reopened the evaluation. | `pur13-unchanged-retry.json`, `pur21-{overaccepted,rebuilt-ordinary-acceptance}.json`, `pur25-ended-risk.json`, `owner-results.txt` |
| PUR-28 | The authorized buyer found no invitation action on Ziddleman’s Retail profile, blocking the second contact. After PUR-UI-007 the same buyer made a dated invitation for a second contact on the local PASS fixture. The saved receipt redacts the invitation URL. The supplier’s saved private quote, submission after reload, three acknowledgement outcomes, posted bill and drop-ship report were verified separately. | `pur28-{invite-entry,invite-corrected,second-invitation}.json`, `pur23-supplier-partial-report.json` |
| PUR-01 | Purchasing buyer opened Today, palette and Commons notifications. The buyer saved a placed-order find and reapplied it after fresh navigation. In a separate disposable runtime only the spend provider was made unavailable. Unmodified Home still rendered HTTP 200 with no screen errors and retained its Draft orders and RFQs due cards. | `pur01-{today,palette,commons-notifications,saved,find-reapplied}.json`, `owner-results.txt` |
| PUR-29 | While a buyer was uploading inflight-return-100000.txt on return 100000, the buyer navigated to BOSS_WH_SRET. The destination contained zero matching attachments. On returning to 100000, the file had finished and remained there. Earlier issue and version receipts cover download, discussion, replacement and restoration. | `pur29-{upload-controls,independent-destination,source-after-navigation}.json` |
| PUR-30 | The same real account had a 135-second Retail buyer grant and Services relationship plus permanent Retail reader access. Before expiry the order list offered New purchase order and its chooser included Retail, Returns Center and Services. In a fresh browser session after expiry the action disappeared and only Retail and Returns Center remained. | `pur30-expiry-{before,after}-{home,choices}.json` |
| PUR-30, PUR-31 | The prepared standalone buyer held Purchasing plus receive/match, with neither Warehouse nor Accounting root. It received stock and applied a seven-unit bill match from Purchasing. The phone-width buyer reopened an old draft bookmark after placement and saw revision 4 and USD 27, then opened the Standard return authorization. An 80 × 24 terminal opened order 100103 and split receipt 100102. | `owner-results.txt`, `pur31-{stale-draft-bookmark,standard-output}.json`, `purchasing-terminal-80x24.txt` |

### December 4, 2026 continuation

The browser evidence below uses mr-boss `da9ca546` and two independent disposable databases. `supply.localhost:8195` used the patched debug framework for internal Purchasing. `portal.zizi.localhost:8295/supplier` and `supply.localhost:8295` used the supplied release for both sides of the public and receipt handoffs. Both servers captured outbound mail locally. Desktop Chromium used 1680 × 1000 and the supplier window used 768 × 1000. Results from individually named service and screen-transition scenarios appear in [the continuation evidence](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/supply/). The eight activities below were previously inspection-only. A fresh release database on 8295 subsequently gave the Retail buyer supplier-price editing and added a synthetic saved supplier point for PUR-04/08/31. All 31 primary activities have dated workflow evidence. All 31 remain partial across the complete §4 contracts, with zero inspection-only or unattempted activities.

| Activity | Live result and remaining work | Evidence in the continuation |
| --- | --- | --- |
| PUR-04 | **Exercised / partial.** A buyer selected Ziddleman and DEMO_1_1 and recalculated the purchase price for 12. The explanation selected the USD 9 tier and excluded the USD 8 tier below its 100-unit minimum. In a separately prepared fixture the authorized editor published USD 8.25 from 20 units, PriceExplain selected its row 100000, and PO 100102 consumed it at USD 165. Both filtered CSV and XLSX contained the same supplier and product. Pack conversion and expired-tier UI remain. | `pur04-{offer-filter,quantity-12,quoted-tier,resolved-published,exports}.json`, `pur04-supplier-offers.{csv,xlsx}`, `pur08-tier-consumed-order.json`; PUR-UI-005 |
| PUR-09 | **Exercised / partial.** RFQ 100011 had two 12-unit quotes. On an eight-unit basis the browser showed USD 70 and 76, and explicitly showed unknown freight and landed cost. Original CSV and PDF substituted 12 and USD 105/114. See PUR-UI-004. Other display currencies and responsive modes remain. | `pur09-quantity-8.json`, `pur09-comparison.csv`, `pur09-comparison.pdf` |
| PUR-10 | **Exercised / partial.** The buyer allocated five units to Ziddleman and three to Brightline. Award review displayed USD 43.75 and 28.50, eight awarded out of 12, and four uncovered. The buyer placed both quotes and reopened the result. The named scenario exercised partial failure, retry, duplicate commit and the regret notice. Award approval policy and terminal interaction remain. | `pur10-split-allocation.json`, `pur10-review-award.json`, `pur10-placed-reopen.json`, `PurchasingAwardWalk` |
| PUR-17 | **Exercised / partial.** The planner selected the Retail warehouse ZIRET_WH and confirmed a 45-day recalculation. It returned zero suggestions and zero exceptions. Reload retained the plan. The staged scenario exercised a nonzero shortage, buyer conversion and duplicate coverage. A later rule produced four suggestions. The buyer selected DEMO_RM_1, used Row Actions → Convert and got draft 100105:01 for suggestion 100001. Mixed-method and override recovery remain. | `pur17-{retail-plan,recalculated,reopened,rule-shortage,converted}.json`, `PurchasingReplenishmentWalk` |
| PUR-20 | **Exercised / partial.** The buyer followed inspection 100000 from the purchase inspection queue to an eight-unit quarantined receipt for PO 100051. `warehouse.inspect` submitted seven accepted and one rejected. `warehouse.quality` verified and the disposition form showed seven to release and one to dispose separately. The quality manager released seven and scrapped one. The buyer reopened the same inspection as Disposed / Partly accepted. Template readings and reinspection remain. | `pur20-{buyer-inspection,inspector-submitted,verified,posted-release,posted-scrap,purchasing-final}.json`, `PurchasingReceivingWalk` |
| PUR-22 | **Exercised / partial.** A bill for eight at USD 9.50 matched seven units on PO 100053:01 at USD 9. The hold listed independent price and quantity exceptions, 76.00 unpaid and zero payments. The matcher requested release with a proposed credit and verified the request after reload. Finance review, duplicates and service bills are covered in the named scenario. | `pur22-{buyer-bill,held-bill-queue,matcher-bill,reader-bill}.json`, `PurchasingBillsWalk` |
| PUR-28 | **Exercised / partial.** The invited Ziddleman contact signed in at SupplierHome, saved and reopened its quote and submitted 25 at USD 8.75. The supplier receipt showed reference `Supplier review DEC4`, USD 218.75 and buyer review outstanding. The contact separately accepted revision 3 of BOSS_WH_PO and sent the USD 180 bill as `DEC4-ZIDDLEMAN-180`. The public receipt returned reference 100051 and retained the PDF name. The internal RFQ showed one of one answered. Alternate answers and public failure recovery remain. | `pur28-{quote-saved,quote-submitted,acknowledged,bill-submitted,internal-quote}.json` |
| PUR-29 | **Exercised / partial.** Published RFQ 100011 showed its 29.2 KB original, document title, publisher and timestamp in both chatter and files. The buyer downloaded a valid PDF showing RFQ number, revision, buying organization and RFQ title. The buyer logged a note, uploaded a 44-byte internal file, created version 02 and restored version 01 as 03. The original RFQ PDF remained listed separately. Other record audiences and terminal file actions remain. | `pur29-issued-rfq.json`, `pur29-current-rfq.pdf`, `pur29-{note-reopened,files-reopened,file-versions,version-restored}.json` |

The [named-scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/supply/purchasing-scenarios.md) give the exact executed features and outcomes. The following continuations retain the activity's partial status wherever a role, data variant, recovery or client mode remains open. `purchasing-terminal-100x32.txt` records the actual terminal views for supply planning, RFQ 100011, blanket agreement BOSS_PUR_AGR_A and filtered Spend.

| Activity | Continuation outcome | Still open |
| --- | --- | --- |
| PUR-01 | At 390px the approver followed Approvals waiting from Home and returned. The reader and Services user opened their own Home. The buyer quick-created the RFQ for PUR-27 and PO for PUR-21. See `pur01-{approver-narrow,approver-worklist,approver-return,reader-narrow,services-narrow}.json`. | Palette, Today, notifications, saved finds, stale work and a failed independent Home source. |
| PUR-02 | `PurchasingSuppliersWalk` created an organization, selected an existing duplicate, assigned a dated buyer and changed its currency and Incoterm. Unrelated supplier terms were withheld. The PUR-30 paired browser views used the same supplier and buying organization. | Individual supplier and contact edits, bulk category and stale profile. |
| PUR-03 | The approver independently approved Northwind Packaging from its Buying profile. Reload showed Approved (`pur03-supplier-approved.json`). `PurchasingApprovalsWalk` exercised the dated Stop on an unapproved supplier and successful approval. `PurchasingSuppliersWalk` showed existing orders survive a dated block. | Separate suspension and refusal, stale decision and administrator self-approval presentation. |
| PUR-05 | `PurchasingRequestsWalk` filed and submitted a three-line Retail request, created three requirements and reserved the commitment, then completed the sourced request with a reason. A repeat completion was refused. The opening pass exercised independent Approve and Refuse in Chromium. | Multi-step request policy, stale revision and resubmission UI. |
| PUR-06 | The buyer created draft PO 100104 for BOSS_PUR_REQ_A:01, 12 units and USD 108 (`pur06-created.json`). Returning to the source named 100104 and Already sourced (`pur06-sourced-return.json`). `PurchasingRequestsWalk` exercised grouped suppliers, missing supplier and retrying only the failed line. | Additional unit/region mixing and 390px/TUI sourcing controls. |
| PUR-07 | `PurchasingSourcingWalk` sent to two suppliers while naming a bad address among three, retained a PDF, required a revision after a material edit and printed an earlier issue. Public and internal receipts from the same RFQ appear in PUR-28. | Correcting the failing address in Chromium, captured message and recipient versions read side-by-side. |
| PUR-08 | `PurchasingSourcingWalk` recorded two manually entered evidenced offers, preserved price-change history, refused an expired placement and published a dated supplier price only for the price editor. PUR-28 supplied an independently entered public quote. | The prepared price editor also published quote 100052 as tier 100000, and an independent new order selected the USD 8.25 price at quantity 20 (`pur08-{edited-tier,tier-consumed-order}.json`). Standalone quote and altered-unit UI remain. |
| PUR-11 | Buyer created a three-unit USD 19 service line and placed order 100103. The unapproved supplier warning named Precision Calibration Services; an independent approver acted on revision 2. `PurchasingOrdersWalk` exercised supplier pricing and obsolete-item refusal. See `pur21-service-new-line.json` and `pur21-ordinary-placed.json`. | Cost centre, multiple line edits, unit/quantity boundary and row recovery. |
| PUR-12 | The approver approved revision 2 of 100103. `PurchasingApprovalsWalk` exercised sequential approver/administrator authorization, the Commons inbox, stale revision, rejection with reason and partial bulk success. See `pur21-ordinary-approved.json`. | A budget Stop, authorized override and readback in independently controlled UI. |
| PUR-13 | `PurchasingOrdersWalk` delivered the approved order PDF into local capture and a second unchanged send reached nobody. `PurchasingRevisionsWalk` retained the resend PDF and printed earlier quantities as of the prior revision. | Current/earlier PO PDF bytes and captured attachment compared against each other in Chromium. |
| PUR-14 | The buyer held award PO 100051 with a reason and the purchase approver released it. Subsequent read showed both actors and times (`pur14-{held,released}.json`). `PurchasingOrdersWalk` separately closed a partly received remainder and retained an unrelated credit hold. | Concurrent hold/receipt variation and terminal controls. PUR-UI-003 remains open. |
| PUR-15 | The buyer recorded the supplier's phone acknowledgement, reference DEC4-ACK-BRIGHTLINE, on BOSS_PUR_PO_ACK and reopened its detail (`pur15-recorded-phone.json`). PASS separately acknowledged revision 3. `PurchasingRevisionsWalk` covered receipt in progress, revised approval, as-of print and mixed reminder recipients. | Late/rejected acknowledgement in the browser and acknowledgement against a superseded sent revision. |
| PUR-16 | Buyer released two at USD 9 from BOSS_PUR_AGR_A. Order 100102:01 appeared in the agreement after reload. Released USD 18, remaining USD 982; the terminal rendered the same record (`pur16-{release-to-draft,reopened-balance}.json`). `PurchasingAgreementsWalk` tested cap/tolerance, expiry and historic print. | Authoring template/signers/files, cancellation and browser-side stale-release recovery. |
| PUR-18 | Planner saved a Retail reorder rule with minimum 1,200, maximum 1,210, then recalculated. The Retail plan produced four suggestions. `PurchasingReplenishmentWalk` exercised suggestion levels for missing history and a snoozed rule's visible shortage. See `pur18-rule-result.json`, `pur17-rule-shortage.json`. | Scheduler execution with a due/not-due run, policy and rule edits in narrow/TUI. |
| PUR-19 | The prepared receipt for PO 100051 received eight into quarantine, and Purchasing then followed inspection 100000 to the same physical receipt and final 7/1 result. `PurchasingReceivingWalk` checked duplicate ASN, receiving authority, late notice and dispositions. `PurchasingReplenishmentRoutesWalk` preserved a sales demand and offered its later reservation. | Actual reserved sales-demand quantities across a partial receipt, split and backorder in the browser. |
| PUR-21 | Buyer created non-stock PO 100103 for Precision Calibration Services, three services at USD 19, placed it, received independent approval and recorded two accepted. The buyer reloaded the same order and saw three ordered, two accepted, zero billed (`pur21-ordinary-{placed,approved,acceptance}.json`). `PurchasingBillsWalk` checked that a service bill matches only after acceptance. | Over-acceptance, cancelled PO, a lost-response retry and evidence-file handling. |
| PUR-23 | `PurchasingDropShipWalk` followed a linked sales order to supplier PO, confirmation and customer shipment; tracking and invoice were retained once on retry, warehouse stock stayed unchanged, and the supplier bill matched. `PurchasingReplenishmentRoutesWalk` separately sourced the sales line from planning. | Portal delivery evidence, partial/split confirmation and cross-app navigation at narrow width. |
| PUR-24 | `PurchasingReturnsWalk` authorized the rejected unit with an RMA, refused a second excess return, shipped it, credited only the billed portion of a separate return, and linked a replacement PO and expected receipt. | Live interactive print, denied/unshipped credit and settlement displays in the Warehouse/Finance owners’ UIs. |
| PUR-25 | Buyer evaluated Ziddleman for Retail. Evaluation 100001 showed zero of five eligible receipts, Insufficient data and no automatic response. The buyer recorded a dated evidence-based risk (`pur25-{scored,score-detail,risk}.json`). `PurchasingPerformanceWalk` tested scored suppliers, prior periods and response rules. | Updating or ending the risk, policy change and historical supplier-statement drill-through. |
| PUR-26 | Filtered Ziddleman Spend showed USD 895.75 committed, 72 received, 76 billed, paid withheld. The buyer downloaded CSV and HTML print, and the reader opened the narrower report. The buyer also read the same supplier filter in the terminal. `PurchasingPerformanceWalk` verified the order–receipt–bill tracker, no double-counting and all report snapshots. See `pur26-{spend-filtered,print-output,reader-spend}.json` and `pur26-spend.csv`. | Independently controlled Finance paid amounts and browser drill-through across every stage. |
| PUR-27 | Administrator changed the Retail RFQ response interval from five to nine days. The buyer quick-created RFQ 100022 on December 4 with response due December 13. Administrator restored five days and the UI confirmed the save (`pur27-{changed,nine-day-rfq,restored}.json`). Named approvals and replenishment scenarios independently exercised stop and request routing policies. | Other policy families and UI consumers, stale concurrent authoring and delayed effective dates. |
| PUR-30 | The buyer saw “Payment details is not offered here”; the matcher had a visible Payment details tab for the same Ziddleman/Retail record. The Services reader reopened its own 390px order list. PUR-04/22/26 separately compared the real role's pricing and financial presentation. See `pur30-{buyer-finance-tab,matcher-finance-tab,services-narrow}.json`. | Expired grant, changed relationship and remaining chooser and role combinations. |
| PUR-31 | Purchasing followed receipt 100051 through Warehouse’s 7/1 disposition and the supplier’s RFQ to its internal quote. The terminal opened the same RFQ, agreement and filtered spend, supplementing the opening pass’s receipt from a second client. See `pur20-purchasing-final.json`, `pur28-internal-quote.json`, `purchasing-terminal-100x32.txt`. | Buyer and reader both opened Ziddleman’s saved 41.87500, −87.62500 point, saw recorded precision unknown, closed it and returned to the same supplier (`pur31-{buyer,reader}-{saved-location,back}.json`). Missing owner launcher, output/helper navigation and stale bookmarks remain. |

### December 4, 2026 live review

Framework `5ecb33cae`, mr-boss `e8a8f1d9`, mr-mantle `8bf3624c`. Disposable demo database and local mail capture. Screenshots and JSON receipts in the [supply review evidence](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/supply/). Interactive Chrome sessions used the default light theme at 1920 × 1080 unless a row states otherwise. The existing browser regressions use their declared 1280px widths. Open branches retain their original activity IDs.

| Activity | Result this pass | Evidence |
| --- | --- | --- |
| PUR-30 | Exercised / partial. Buyer and filter-only administrator could choose Retail or Returns Center. A second actor with the filter and all-organizations grants could choose eight, including Services. After the P1 fix all three applied a selected organization, opened a matching order, and returned to the filtered list. The Services reader had two orders with totals withheld. Other boundaries remain. | PUR-UI-001; `pur30-{buyer,filter,combined}-{options,filtered,back}.json`, `pur30-services-orders.json` |
| PUR-01 | Exercised / partial. Buyer followed the Draft orders card to Brightline restock (BOSS_PUR_PO_A). Back restored the Draft filter. Other roles, shortcuts and recovery remain open. | `pur01-{draft-filter,order,back}.json` |
| PUR-11 | Exercised / partial. The buyer created a draft for Ziddleman, added two DEMO_1_1 at the supplier price and placed it. Additional pricing and recovery branches remain open. | `supply-regressions.txt` |
| PUR-12 | Exercised / partial. A separate purchasing approver opened that order, approved its current revision and saw one approval. Budget, policy-band and rejection paths remain open. | `supply-regressions.txt` |
| PUR-13 | Exercised / partial. The buyer sent the approved revision and saw the Sent revision and supplier order address. The retained document bytes and retry remain open. | `supply-regressions.txt` |
| PUR-02 | Exercised / partial. Purchasing buyer created Supply Review Fasteners Dec 4 (100052) from New supplier. Reload preserved Retail scope and Pending approval. Duplicate and profile editing remain. | `pur02-supplier-{saved,reopened}.json` |
| PUR-03 | Exercised / partial. `purchasing.approve` opened Northwind Packaging from Suppliers and selected Buying profile. Its history showed Pending approval. The decision and dated restrictions remain. | `pur03.json`, `pur03-trail.txt` |
| PUR-04 | Inspected. `purchasing.buyer` inspected the supplier-offer view and buying-organization explanation. Price explanation and offer edits remain. | `pur04.json`, `pur04-trail.txt` |
| PUR-05 | Exercised / partial. Requester created and submitted 100013 with three DEMO_1_1. A separate approver was initially blocked by PUR-UI-002, then approved it after correction. Two more submitted requests verified independent approval (100017) and reasoned refusal (100018), both persisted. Revision and multi-step approval branches remain. | PUR-UI-002; `pur05-{line-persist,submit-persist,review-decision-messages}.json`, `pur05-final-{approve,refuse}-{result,persist}.json` |
| PUR-06 | Exercised / partial. `purchasing.buyer` opened BOSS_PUR_REQ_A and selected Create purchase order. Sourcing grouped line 01, quantity 12 and USD 108, under Ziddleman. Conversion and retries remain. | `pur06.json`, `pur06-trail.txt` |
| PUR-07 | Exercised / partial. Buyer created RFQ 100014 with a five-day window, added three DEMO_1_1, invited Ziddleman and used the local mail capture to send it. Reload showed Sent and zero of one suppliers answered. Multiple recipients, failed addresses and downstream responses remain. | `pur07-{rfq-reopened,item-persist,invite-persist,sent-persist}.json` |
| PUR-08 | Exercised / partial. `purchasing.buyer` opened and canceled Enter a supplier’s quote. The form offered RFQ, supplier reference, currency and file intake. Submission and price publication remain. | `pur08.json`, `pur08-trail.txt` |
| PUR-09 | Inspected. `purchasing.buyer` opened Spring reset widgets. Its one invited supplier had yet to answer. Comparable offers and FX recovery remain. | `pur09.json`, `pur09-trail.txt` |
| PUR-10 | Inspected. `purchasing.buyer` inspected the sent Spring reset RFQ in the pre-response state. Award needs priced offers and a quantity allocation. | `pur10.json`, `pur10-trail.txt` |
| PUR-14 | Exercised / partial. Buyer cloned BOSS_PUR_PO_A to 100057 with 25 units at USD 10.00 and canceled the new draft with a reason. Reload showed revision 4, 25 canceled and USD 0.00, no approvals, receipts or bills, and a direct draft-to-canceled history. The status strip misleadingly checked unvisited stages. Hold/release and closing remain. | PUR-UI-003; `../production/pur14-{clone,clone-cancelled}.json` |
| PUR-15 | Exercised / partial. `purchasing.buyer` followed the acknowledgement queue to BOSS_PUR_PO_ACK. The sent fastener order offered Record acknowledgement, Send reminder and Change order. Actual revision and acknowledgement remain. | `pur15.json`, `pur15-trail.txt` |
| PUR-16 | Exercised / partial. `purchasing.buyer` opened BOSS_PUR_AGR_A, saw its USD 1,000.00 limit, zero released and USD 1,000.00 remaining. Release, approval and capacity recovery remain. | `pur16.json`, `pur16-trail.txt` |
| PUR-17 | Inspected. `purchasing.planner` inspected the Retail East supply-plan selection and Show plan action. The Manufacturing reviewer reserved the Retail production plan for the subcontract handoff. | `pur17.json`, `pur17-trail.txt` |
| PUR-18 | Exercised / partial. `purchasing.planner` opened and canceled New rule. The dialog offered product, facility, minimum, maximum, order method and reason. Rule, schedule and consumer verification remain. | `pur18.json`, `pur18-trail.txt` |
| PUR-19 | Exercised / partial. Buyer opened Expected receipt for fresh retail PO 100051:01. Purchasing created expected shipment 100054. Warehouse receiver opened New receipt for that order and got the same shipment. Both detail pages survived reload. The earlier late BOSS_PUR_RCV_SHIP showed separate receipt quantities. Posting and pegging remain. | `pur19-expected-persist.json`, `wh10-purchasing-persist.json`, `pur19-wh10-handoff.json` |
| PUR-20 | Inspected. `purchasing.buyer` inspected the Open purchase-receipt inspection queue. Opening a qualifying inspection, recording, verification and disposition remain. | `pur20.json`, `pur20-trail.txt` |
| PUR-21 | Exercised / partial. Manufacturing converted one coating service for work order 100016, operation 100017 to PO 100052:01. Purchasing placed it, independently approved revision 2 and sent it to local capture. Manufacturing received 0.25 on the linked dispatch, after correcting a missing component. Purchasing reopened the same service line and saw 1 ordered, 0.25 accepted and USD 3.00. Separate non-stock acceptance remains. | `pur21-{place,approve,issue}-persist.json`, `pur21-service-acceptance-persist.json` |
| PUR-22 | Inspected. `purchasing.buymatch` inspected Held bills and the other exception filters. No bill appeared in the default filter. A matched bill, exception and finance resolution remain. | `pur22.json`, `pur22-trail.txt` |
| PUR-23 | Exercised / partial. `purchasing.buyer` opened Brightline’s supplier profile and selected Drop-ship. Demand routing and external delivery confirmation remain. | `pur23.json`, `pur23-trail.txt` |
| PUR-24 | Exercised / partial. `purchasing.buyer` opened New supplier return and inspected eligible receipt, lot, reason, quantity and credit fields. Dismissed it. Authorization and settlement remain. | `pur24.json`, `pur24-trail.txt` |
| PUR-25 | Exercised / partial. `purchasing.buyer` opened Evaluate suppliers and inspected organization, supplier and dates. Dismissed it. Scoring, metric drill-down and risk remain. | `pur25.json`, `pur25-trail.txt` |
| PUR-26 | Exercised / partial. `purchasing.read` followed the tracker’s Workshop fasteners line to the same BOSS_PUR_REQ_A:01 request. Spend reconciliation, reporting outputs and other status branches remain. | `pur26.json`, `pur26-trail.txt` |
| PUR-27 | Exercised / partial. `purchasing.admin` opened Buying policy for Retail, inspected current defaults and policy history. Approval gate showed No and unapproved suppliers Warn. Global changes and consumers remain. | `pur27.json`, `pur27-trail.txt` |
| PUR-28 | Inspected. `purchasing.buyer` followed the Ziddleman supplier link to its Retail buying profile. External quote, acknowledgement and upload outcomes remain. | `pur28.json`, `pur28-trail.txt` |
| PUR-29 | Inspected. `purchasing.buyer` opened the Fastener restock order and its Documents and emails section, which reported no retained PDF. File, discussion and version checks remain. | `pur29.json`, `pur29-trail.txt` |
| PUR-31 | Exercised / partial. Purchasing buyer and reader opened Ziddleman’s View map, saw the supplier’s name and no saved location, then returned to the same supplier. The new supplier without an address offered no map. Reader followed BOSS_PUR_RCV_SHIP to its source order and inspected Receipts in the 120 × 40 terminal. The PUR-19/WH-10 handoff preserved one fresh shipment. Saved-coordinate, other navigation and output branches remain. | `pur31-{buyer,reader,new}-map-result.json`, `pur31-tui.txt`, `pur19-wh10-handoff.json` |

### Activity coverage ledger

**Pending** means not reviewed; **inspected** means source/render/visual inspection only; **exercised** means steps
executed with an explicit pass/fail/partial outcome; **blocked** means a missing prerequisite; **deferred** means
deliberately postponed with reason and follow-up. Exercised does not by itself mean passed: use `exercised / partial`
and name the open continuations, recovery and mode gaps. Blocked and deferred coverage remains unresolved. Source
research and document review do not advance this ledger; record actual modes and results, not only a test name.

| Activity | Status | Outcome / recovery / mode gaps | Evidence / findings |
| --- | --- | --- | --- |
| PUR-01 — Workday and scope | exercised | Buyer, approver and reader checked scoped cards and worklists, quick creates, keyboard/palette, Today, notifications and a reapplied saved find. With the spend provider unavailable, the other cards continued. | `pur01-{draft-filter,order,back}.json` |
| PUR-02 — Supplier identity/profile | exercised | Created an organization and individual, selected an existing duplicate, changed dated buying fields and applied a bulk category to both selected suppliers. Contact maintenance is delegated through the Commons action where granted. | `pur02-supplier-{saved,reopened}.json` |
| PUR-03 — Supplier approval/restriction | exercised | Independent approval, reasoned refusal, resubmission, dated supplier block and Warn/Stop order decisions exercised. | `pur03.json`, `pur03-trail.txt` |
| PUR-04 — Product/price explanation | exercised | Explained the supplier price and changed a published price tier consumed by the next order. Verified CSV/XLSX, quantity and pack rules, disjoint dates, refused overlaps and stale correction. | `pur04.json`, `pur04-trail.txt` |
| PUR-05 — Purchase request | exercised | Requester filed three lines, the first approval kept the request submitted and the second independent signature created three requirements. Refusal, stale revision, sourcing, completion and the linked Projects item were exercised. | PUR-UI-002; `pur05-{line-persist,submit-persist,review-decision-messages}.json`, `pur05-final-{approve,refuse}-{result,persist}.json` |
| PUR-06 — Request sourcing | exercised | Grouped suppliers, failed and retried the missing-supplier line, reopened generated drafts and refused duplicate coverage. ReplenishmentRoutes checked unit conversion. | `pur06.json`, `pur06-trail.txt` |
| PUR-07 — RFQ issue | exercised | Issued to two valid suppliers, identified the failing contact and preserved the revision PDF. Corrected that contact, reissued only its outstanding PDF and retried with no duplicate delivery. | `pur07-{rfq-reopened,item-persist,invite-persist,sent-persist}.json` |
| PUR-08 — Supplier quote/price | exercised | Entered occasion-specific telephone quote 100104, a seven-unit line, and an independent supplier quote, published the selected price tier and verified its consuming purchase order. SourcingAwards covered normalized pack and unavailable FX. | `pur08.json`, `pur08-trail.txt` |
| PUR-09 — Offer comparison | exercised | Compared normalized pack, tier and missing FX, allocated a custom quantity and verified both CSV and PDF after PUR-UI-004. | `pur09.json`, `pur09-trail.txt` |
| PUR-10 — Award/losing invitations | exercised | Award approval, stale changed quote, independently failed supplier, duplicate commit, later retry, regret notice and uncovered demand exercised. | `pur10.json`, `pur10-trail.txt` |
| PUR-11 — Purchase order | exercised | Created two priced lines, changed quantity, description and cost centre, removed the second line, placed the resulting three-unit USD 27 order and reopened it. Gate/price and supplier refusal cases exercised by the named owner. | `supply-regressions.txt` |
| PUR-12 — Approval/budget | exercised | Approved both sides of the policy band, independently completed two steps, tested one stale member in bulk, raced two current approvals and resolved a genuine budget Stop with a separately granted override. | `supply-regressions.txt` |
| PUR-13 — Issue and retained evidence | exercised | Issued revision 2, downloaded retained and current PDFs with identical extracted text, and repeated the unchanged send to zero recipients. PurchaseOrders and PurchasingRevisionsWalk verified the retained attachment and earlier-revision output. | `supply-regressions.txt` |
| PUR-14 — Hold/cancel/remainder/clone | exercised | Held and released, closed a partly received remainder, cloned and cancelled a new draft. Independent credit hold was retained. PUR-UI-003 remains a recorded P2. | PUR-UI-003; `../production/pur14-{clone,clone-cancelled}.json` |
| PUR-15 — Revision/acknowledgement | exercised | Revised, approved and resent after a receipt conflict, compared archived quantities, recorded phone and public promises, and refused an older acknowledgement. | `pur15.json`, `pur15-trail.txt` |
| PUR-16 — Agreement/release | exercised | Created, approved and released the agreement. Verified retained balances, captured PDF, over-cap refusal, tolerance, expiry, cancellation restoring quantity and earlier print values. | `pur16.json`, `pur16-trail.txt` |
| PUR-17 — Supply plan/conversion | exercised | Recalculated a real shortage, converted it, verified repeat coverage, request/drop-ship routes, held quantities, snoozed rule and changed-suggestion handling in SupplyPlanning and ReplenishmentRoutes. | `pur17.json`, `pur17-trail.txt` |
| PUR-18 — Reorder/schedule | exercised | Set and snoozed a reorder rule, applied valid suggestions where an item had missing history, saved 12-hour timing, and exercised due and not-due dispatch under the recorded planner. | `pur18.json`, `pur18-trail.txt` |
| PUR-19 — Receipt/reservation | exercised | Split three pegged units over two inbound receipts, reserved two then one, reopened zero waiting, and distinguished quarantine, rejection and released stock. | `pur19-expected-persist.json`, `wh10-purchasing-persist.json`, `pur19-wh10-handoff.json` |
| PUR-20 — Quality/disposition | exercised | Verified eight-unit quarantine and independent submission, verification and final 7/1 disposition through Purchasing and Warehouse. WarehouseQuality exercised template revision, preserved readings, reinspection and cancellation. | `pur20.json`, `pur20-trail.txt` |
| PUR-21 — Service/subcontract acceptance | exercised | Rejected four services against three ordered, accepted two with evidence and verified the bill match. Manufacturing posted linked subcontract output and service once after missing material was supplied. MaintenancePurchases verified photo evidence and a same-key retry. | `pur21-{place,approve,issue}-persist.json`, `pur21-service-acceptance-persist.json` |
| PUR-22 — Bill/match resolution | exercised | Buyer imported a bill, matcher applied accepted stock only and asked for release. Finance released and approved, and Treasury paid/applied it. AccountingMatching covered unapply, stale links, duplicate billing, quarantine and ambiguous legacy backfill. | `pur22.json`, `pur22-trail.txt` |
| PUR-23 — Drop-ship delivery | exercised | Supplier reported one of two through PASS. Buyer confirmed the first delivery then completed the balance, reopened two delivered and followed the linked sales order. Owner checked duplicate, customer invoice, stock and supplier match. | `pur23.json`, `pur23-trail.txt` |
| PUR-24 — Supplier return/settlement | exercised | Created and authorized one eligible receipt line with RMA, retested its corrected material print, and reconciled the Warehouse dispatch, supplier credit and replacement outcomes in WH-27 and PurchaseReturns. | `pur24.json`, `pur24-trail.txt` |
| PUR-25 — Scorecard/risk | exercised | Scored the supplier, checked retained periods and response thresholds, recorded and ended the risk. SupplierScorecards exercised the dated scorecard policy and failed member. | `pur25.json`, `pur25-trail.txt` |
| PUR-26 — Reports and source trace | exercised | Verified tracker, spend, commitment and statement from the report walk, exported filtered figures and reconciled the full USD 76 Retail payment across Finance and Purchasing. | `pur26.json`, `pur26-trail.txt` |
| PUR-27 — Policy consumers | exercised | Saved and consumed the dated RFQ interval and request steps. PurchasePolicy, PurchaseApprovals, SourcingAwards, ReplenishmentRoutes and SupplierScorecards verified policy revisions and consumers, including stale writes, overlaps, score and routing. | `pur27.json`, `pur27-trail.txt` |
| PUR-28 — PASS Supplier handoff | exercised | Verified private supplier draft then submission, three acknowledgement outcomes and line promise, bill upload, drop-ship evidence and the repaired second-contact invitation on the local public host. | `pur28.json`, `pur28-trail.txt` |
| PUR-29 — Evidence/discussion | exercised | Published RFQ and PO, local attachment, discussion and version restoration exercised. A return upload completed after navigation and independently appeared only on its source record. | `pur29.json`, `pur29-trail.txt` |
| PUR-30 — Access/isolation | exercised | Compared organization selections, role-owned financial detail and supplier public access. After the same user’s buyer grant and Services relationship expired, the new-order action and Services option disappeared; Retail reader access remained. Standalone receipt and match succeeded. | PUR-UI-001; `pur30-{buyer,filter,combined}-{options,filtered,back}.json`, `pur30-services-orders.json` |
| PUR-31 — Continuity/mode reconciliation | exercised | Matched custody, disposition, supplier response, payment and sales order across their owners, reopened a prior draft bookmark on the placed order, and sampled phone Material, Standard print and actual terminal at 80 × 24 and 100 × 32. | `pur31-{buyer,reader,new}-map-result.json`, `pur31-tui.txt`, `pur19-wh10-handoff.json` |

### Findings register

The December 4 review fixed and retested the following blocking findings. Number later findings with the
guide's fields and severities ([record, fix and verify](../../../../../docs/dev/UI-Review.md#record-fix-and-verify)): P1
blocks work or makes essential information unusable, P2 causes substantial friction or misleading presentation, P3 is
a localized refinement. Distinguish observed failures, source suspicions and design judgments. Data corruption or
unauthorized disclosure takes priority regardless of appearance.

| ID | Severity / status | Actor, activity and step | Route / mode / theme / viewport | Reproduction, impact and evidence | Owner / correction / retest |
| --- | --- | --- | --- | --- | --- |
| PUR-UI-001 | P1 / fixed and retested | Buyer, filter-only administrator and all-organizations holder, PUR-30 | Purchasing → Orders → Purchase orders, QVT/light/1920 × 1080 | Selecting an organization in Find Options offered no submit. Enter did not apply it and the list stayed unfiltered. See `pur30-{buyer,filter,combined}-no-submit.png`. | BOSS PurchaseOrders.xml now declares the standard Find submit. All three actors applied their allowed selection, opened a matching order and returned to the same filter. See `pur30-{buyer,filter,combined}-{filtered,back}.json`. PurchasingOrdersWalk passed. |
| PUR-UI-002 | P1 / fixed and retested | Independent approver, PUR-05, approve a submitted one-line request | Purchasing → Requests → Request details, QVT/light/1920 × 1080 | Approving 100013 repeatedly returned HTTP 400 OPERATION_KEY_REQUIRED, even with the optional budget reason blank. The form created a hidden retry key from the request, source revision and actor that exceeded the 40-character service limit. Request stayed Submitted. `pur05-review-decision-messages.json` | BOSS PurchasingRequestDetail.xml now hashes those same identifiers into a bounded key and submits it for both decisions. The previously blocked approval succeeded. Fresh requests 100017 and 100018 confirmed independent Approve and Refuse both posted HTTP 200 and persisted. PurchasingRequests passed 4/4. See `pur05-final-{approve,refuse}-{result,persist}.json`. |
| PUR-UI-003 | P2 / fixed December 5 (138da4d8, 75f48751); regression PurchasingOrders passes; verified in the December 5 live pass below | Buyer, PUR-14, cancel a fresh order clone directly from draft | Purchasing → Orders → Order details, QVT/light | On reopened order 100057 the progress strip marks Placed by Customer, Approved, Sent and Completed with checkmarks. The same page says Not sent yet and history shows the direct draft-to-canceled transition. The buyer cannot rely on those checkmarks to know which milestones occurred. See `../production/pur14-clone-cancelled.json` and its screenshot. | BOSS Purchasing order detail. The bar checks every stage before the current one and was given all five with Cancelled appended; an order that left the way (cancelled, rejected, held) now gets the stages its status history reached, then its status. |
| PUR-UI-004 | P1 / fixed and retested | Buyer, PUR-09, share a selected quote comparison | Purchasing → Sourcing → Compare quotes, Material, CSV and PDF | At eight units the comparison showed USD 70 and 76. Both outputs silently reverted to 12 units and USD 105/114. See `pur09-quantity-8.json`, `pur09-comparison.csv` and `pur09-comparison.pdf` in the continuation. | QuoteComparison passes the selected demand line and comparison quantity to both output transitions when a custom basis is active. The same actor and RFQ produced eight units, USD 70/76 and original 12-unit offers in both corrected files. The unfiltered RFQ keeps its full comparison. `PurchasingSourcing` passed 5/5. See `pur09-comparison-corrected.csv`, `pur09-comparison-corrected.pdf` and `pur09-corrected-output.json`. |
| PUR-UI-005 | P3 / verified fixed December 5 | Buyer, PUR-04, choose the spreadsheet export format | Purchasing → Supplier prices → Export, Material | The menu offers “XLS”. Its download is an Office Open XML workbook (`.xlsx`), verified by MIME type and worksheet contents. The filename and workbook contents are usable. See `pur04-export-menu.json`, `pur04-exports.json` and `pur04-supplier-offers.xlsx`. | Shared form-list export menu. Record the format label for follow-up. |
| PUR-UI-006 | P1 / fixed December 5 (7548081a); regression PurchasingReturns passes; verified in the December 5 live pass below (the retest below was of the literal-URL fix this replaced) | Purchasing buyer, PUR-24, print an authorized supplier return | Material → Returns → Supplier return → Print authorization | The link for return 100000 produced HTTP 200 HTML with an empty body. The same buyer and record on Standard printed a line and the RMA. See `branches/pur24-print-routes.json`. | PurchasingReturnDetail now links to the Standard standalone HTML print screen with the encoded return ID. Repeating the Material action printed the supplier, RMA, order, receipt, quantity and reason. PurchasingReturns passed 3/3. See `branches/pur24-print-corrected.json` and `branches/pur24-authorization-corrected.txt`. December 5: the literal `/apps` URL of that correction is replaced by the framework fix (mr-moqui merge 87b9bbf99: a new-window link is the browser's, a `/qapps` print goes on to `/apps`) and the link through `sharedLinks['Returns/ReturnAuthorization']` with renderMode html-print (7548081a); PurchasingReturns renders ReturnDetail from the web root and checks the link's screen, return, html-print and `_blank` target; verified in the December 5 live pass below. |
| PUR-UI-007 | P1 / fixed and retested | Purchasing buyer, PUR-28, invite a second Ziddleman contact | Material → Suppliers → Supplier360 | The contact invitation control was absent for the Retail buyer. The supplier view omitted the existing buy capability used by the widget. See `branches/pur28-invite-entry.json`. | Suppliers.js now returns the current user’s buy capability with its other supplier-view capabilities. The same buyer reopened Supplier360 and made a dated, redacted local invitation. PurchasingSuppliers passed 3/3. See `branches/pur28-invite-corrected.json` and `branches/pur28-second-invitation.json`. |
| PUR-UI-008 | P3 / fixed and verified December 5 | Purchasing buyer, PUR-04, use exported supplier prices in a spreadsheet | Supplier prices → Export → XLSX and CSV | For Demo Product One-One, the live screen and CSV show $9.00. The XLSX stores Unit price G2 as the shared string `9` with General format, beside USD in H2. Spreadsheet functions that sum a cell range ignore text values. | Shared XLSX export of formatted supplier-offer fields. [Workbook](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/supplier.xlsx), [CSV](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/supplier.csv), [cell types](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/supplier-cell.json). |

Source concerns to carry into later execution, without treating them as observed defects:

- Shared catalog and supplier descendants exist physically beyond the admitted tab set. Inspect direct routes,
  helper choices and outputs alongside an authorized owning-app counterpart; menu omission is not a security result.
- Shared Supplier360 profiles are organization-specific while the supplier itself may be shared. Inspect organization
  switching, finance omission, duplicate candidates and current selected labels for stale or foreign context.
- RFQ sent revision, offer revision and published supplier-price dates are different histories; F176 and F189 are
  open known limits (impl §7). Check that the visible text does not imply a comparison basis it does not keep.
- Approval, award, reminder, issue and conversion retries have different persisted receipts; F118's reminder resend
  must not become a generic “retry is safe” promise in the UI or the review record.
- Receipt quality, service acceptance, subcontract output and bill match use different quantity/evidence bases.
  Trace the original record rather than equating accepted, released, billed and settled quantities.
- With Retail's approval gate off (the demo default), what a placed order's page says about approval may not match
  the approval policy rows it shows: source suspicion only, to observe in PUR-11.
- Reports deliberately withhold some amounts and use different commitment, bill and payment bases. Confirm the
  explanation in visible text and exported bytes instead of inferring one shared “spend” total.

### Bounded batch record

| Batch | Scope | Evidence / verification | Outcome / continuation |
| --- | --- | --- | --- |
| Plan and document review — 2026-11-10 | Dedicated Purchasing author in the coordinated four-app batch; current local/shared inventory, workflows, grants, fixtures, outputs and test coverage; an independent reviewer corrected PUR-09's ranking versus unknown landed cost and PUR-28's private draft/send flow, an addendum added the SupplierPrices/Product360 price CSV/XLSX, and the coordinator reconciled the companion handoffs | Source/document inspection and independent rechecks only (Mantle `Awards.js`, PASS `QuoteResponse`, `Shared/SupplierPrices.xml`, `Shared/Prices.xml`); no runtime, tests, outputs or business mutations | Initial document written and corrected; all PUR activities pending |
| Source recheck and revision — 2026-11-11 | Rechecked counts, defaults, mounts, dialogs, render-mode sections, users/groups/permissions/areas, demo IDs and dates, services, specs, budgets and impl finding numbers; condensed §2/§5 to area-specific content | Source and document inspection only (ls, grep, scripted route count); no runtime, tests or commits | Corrections listed in the revision report; added actor table, fixture consumption, handoff table and wave reorder; all live activities remain pending |
| Cross-review reconciliation — 2026-11-11 | The five companion reviews reconciled with one another and with source: handoff sides, shared fixtures, prepared identities, the shared-runtime disposition and the method wording | Source and document inspection only; no Customer Service record kind or Purchasing screen links a supplier return to a case (`CustomerService.js` `readReturn`) | Supplier credit kept in PUR-24 with `retail.finance.ap`; the Customer Service supplier-return row removed; cross-review orderings added; all PUR activities pending |

At research start the coordinator recorded framework `73c8a8945abff9709260e922b4ba6c348ee903b3`, BOSS
`1f6fde4e450a1e4b79773e4a4e5d8de3dad0eebf` and Mantle `aa702d05da2b12932abf788a7c12a428b388ced6`. These are source
provenance, not a tested deployment.

For each execution batch append: its pass (review or refinement); actor and fixture identities; source and binary
revisions; runtime, clock and modes; activities and branches attempted; findings and owning layer; important
before/after evidence; persisted outcomes and inspected artifacts; exact checks, results and skips;
design/implementation updates; commits when made; temporary grants, settings and policy rows restored; unresolved
continuations. Keep notes bounded and refer to evidence files rather than pasting logs or tokens.

**December 5, R8 links follow-up.** Home's eleven counters and its Spend report link are paths beside Home (d8463623; PurchasingAccess checks them on Home's one render), and PurchasingRequestDetail's work order is a //Maintenance path. The services' /qapps record, palette and Today URLs stay.

## 7. Decisions

- **Planning record and method:** planning only, written 2026-11-10, checked against source and reconciled with the
  four companion reviews on 2026-11-11; no runtime, walkthrough, test, build, application change or commit, and every
  activity pending. Products' seven-part structure; §2 and §5 keep only Purchasing specifics and link the guide and
  Products for the generic method (user decision, 2026-11-11); earlier reviews' statuses, authorizations and
  exceptions do not carry over.
- **Source and handoffs:** current mounts, services and grants govern scope, and older records are reconciled here
  without being rewritten. Each side of a cross-app handoff is exercised once, by the activity the handoff tables name
  (PUR-31 here); the other review opens it only as far as the handoff.
- **Activity numbering is stable:** the companion reviews cite PUR numbers, so broad activities (PUR-04, 15, 22)
  keep their numbers and are bounded by their steps instead of being split.
- **Wave order follows data:** PUR-28 runs at the start of P4 because its bill upload and delivery report are
  PUR-22's and PUR-23's inputs; PUR-27 makes its dated policy rows in P0 and hands them to later consumers.
- **Retail-wide policy:** gate, Stop, award-approval and `planBuyToRequest` rows change every review's Retail purchase
  flow; change them only on dated rows, record and restore them (§2).
- **Business continuity:** keep organization, supplier, demand source, revision, quantity/UOM, currency/date and
  operation identity explicit. Follow the resulting physical/financial/public record through its owner and back.
- **Authority:** request, buy, approve, receive, inspect, match, pay and settle are separate capabilities. App context,
  a visible tab or another group's launcher cannot supply a missing grant; missing Retail finance, quality and
  supplier-price users are prepared, not borrowed from another organization.
- **Modes and completion:** Material is the visual target; actual TUI and brief Standard/output checks stay explicit.
  PASS is a bounded public browser handoff; shared custom modes and inherited helpers stay in the inventory though
  Purchasing has no local QVue file. Completion needs evidence for the selected activities, resolved or accepted
  findings and a candid ledger of what remains; a source inventory or passing suite is not a usable workflow.
- **Phases (user decision, 2026-11-11):** a complete review pass with concurrent agents comes first and corrects
  nothing; all findings are triaged together and addressed in a separate refinement pass (§2).

### Execution setup dispositions

The user decided every setup question on 2026-11-11. Record the actual values (instances, paths, ports, hostnames and
dates) in the first live batch and whenever an instance is added, as Products did:

- **Bootstrap and instances (decided):** the release binary, embedded Postgres and disposable databases throughout.
  The coordinator decides which agents share an instance and which get their own, and when (major data staging or a
  conflicting setup), and starts further instances on the fly on free non-default ports with their own hostnames (user
  decision, 2026-11-11). Record each instance's runtime and database paths, linked components (PASS for PUR-28),
  loaded demo data and any selected fixture specs; listener ports and hostnames, including the PASS `<public-site>`.
- **Shared runtime (decided):** the coordinating agent decides whether the five reviews share one runtime and
  manages the concurrent agents, the cross-review order and the restore of Retail-wide changes (§2).
- **Dates and zones (decided):** the real clock in the machine's current zone, recorded with the execution date, and
  no DST or second-zone checks (user decision, 2026-11-11); policy, price and agreement rows recreated relative to it.
- **Tool capability:** measured viewports, terminal keyboard and Chromium/PDF. 200% browser zoom is not checked
  (user decision, 2026-11-11).
- **Posting and mutation extent (decided):** postings and temporary setting, grant and policy changes in the
  disposable runtime are allowed (user decision, 2026-11-11); the coordinator sequences them and restores the changes.
- **Prepared fixtures (decided):** prepared users and records may be created for testing (user decision, 2026-11-11):
  §2's prepared Retail users, including the shared Retail finance identities, and a Retail budget.
- **Acceptance selection.** The November automation-selection and test-cadence decisions (user decisions, 2026-11-11 and 2026-11-27) are superseded by §5 and the current repository rules: use those when selecting any later run.
- **Commit checks.** Follow the current pre-commit checks for the files changed (§5).

## December 5 release verification

- **PUR-UI-003.** Purchasing Buyer cloned Brightline restock `BOSS_PUR_PO_A` from More, canceled draft `100102` with a reason, then reloaded. The progress strip checked only Open (Tentative) and ended at Cancelled by Customer. Placed, Approved, Sent and Completed were absent. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/pur-clone-cancel.json)
- **PUR-UI-005 and 006.** Supplier prices offered CSV and XLSX and downloaded both. The workbook contains the same USD amount. Its cell type and formatting are recorded separately in PUR-UI-008. Print authorization on supplier return `100000` opened a separate document naming Ziddleman, the RMA, source order and returned units. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/README.md)
- **R8 and award follow-up.** The buyer opened the request, RFQ, order, acknowledgement and receipt queues, actual order and request details, and Spend from Home. The individual PurchasingAwardWalk passed 4/4 against a fresh database with email capture, including the double-commit and supplier notices. In a separate fixture both sender addresses were absent. The buyer’s live RFQ 100012 close preview showed “No address to send from: not sent”. Submitting with notices displayed SENDER_REQUIRED and explained how to recover. The RFQ stayed Submitted and no mail was captured. [Missing sender](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/missing-sender.json) [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/links-buyers.json)
- The live buyer opened purchase request 100013 and followed its originating work order to 100012 in Maintenance. [Origin and destination](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/origin-pr.json)
- **PUR-UI-008.** The shared supplier-offer list now passes its unit price as a decimal when rendering XLSX. Purchasing Buyer exported both formats again. The screen still showed $9.00, and the CSV matched the earlier download byte for byte. In the workbook, G2 is numeric 9 with a two-decimal number format and H2 is USD. LibreOffice Calc evaluated `SUM(G2:G2)` as 9 in the corrected file and 0 in the original. The new workbook round-trip assertion failed on the pre-fix text cell and passed on the numeric cell. PurchasingSuppliers passed 4/4 and ProductsSuppliers passed 22/22. [Regression results](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/operations/regression.json). [Corrected workbook](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/operations/supplier.xlsx) · [CSV](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/operations/supplier.csv) · [Calc verification](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/operations/workbook-check.json)

## December 5 activity and branch audit

All 31 numbered Purchasing activities have a primary transaction and a recorded recovery outcome in the December business-branch follow-up. The 25 supporting inventory rows in §3 map to those workflows, including both shared price exports, the retained order document, supplier notices and portal entry points. The paired downloads and the Calc sum in PUR-UI-008 supersede the original workbook finding. [Business-branch receipts](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/supply/branches/index.md) · [Supplier workbook check](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/operations/workbook-check.json)

**PUR-28 remote authority — exercised.** A separate PASS-only frontend with its own database sent the supplier's actions to the local REST authority. The supplier submitted quote REMOTE-Q-1, independently reopened its receipt, acknowledged order PASS_HTTP_RSUP_PO and saw Accepted. An older revision link reported that the order had been revised. The separate Billing/Supplier check also submitted and retained an order-linked supplier bill. The remote presentation runtime had no Mantle business entity catalog. Production email delivery, carrier delivery and external authority installations remain environmental limits. [Two-runtime receipts](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/pass-remote.json)

[Supporting surface evidence index](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/operations/supporting-surfaces.md)

## Fix review · December 5, 2026

A review of the December 5 fix commits against the application practices, the testing skill and the UI review method (fix a shared cause in its owning layer) left these follow-ups. The fix commits each finding names are the original corrections; the follow-ups do not change the behavior verified above unless the entry says so.

- **PUR-UI-008** fixed in mr-boss `65091c0d` with a render-mode check in the screen. The cause was the service's: `Suppliers.js` turned each offer's price and quantities into text. They stay decimals, as every other service returns them, and the screen has no render-mode check (mr-boss `dae82adf`); the workbook's unit price is still a number.
