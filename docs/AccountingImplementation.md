# Accounting implementation

The Accounting app calls Mantle's services, which check permissions and organization scope themselves. BOSS owns
its access context, routes, choices, Home and forms, and adds no financial pass-through service. Later workflow
sections are hidden until their destinations exist. P0–P19 are built (P17 returns, P18 portals as PASS apps, P19
setup and activation); P4–P5 were reviewed and rebuilt on Mantle's services (R2 in
[impl-accounting](../plan/impl-accounting.md)). Foreign-currency posting and rate refresh are P20.

## Routes and users

| Area | Implemented destinations |
| --- | --- |
| Foundation | Home; Receivables/Invoices and InvoiceDetail; Payables/Bills and BillDetail; Payments/Payments and PaymentDetail; QuickCreate/NewInvoice, NewBill, NewPayment and NewEntry |
| Receivables | Invoices, one list with list and calendar views; shared InvoiceDetail with ten tabs; BillingQueue; InvoiceBatch; Statements and StatementPrint; InvoicePrint; Collections; Dunning; RecurringInvoices; shared Customer360 Contact, Orders, Money, Credit, Agreements, Activities, FinanceDetails and Files |
| Payables | Bills with its queues, Upload bill and Place hold; BillDetail with Overview, Holds, Match (Shared/InvoiceMatch) and InvoiceDetail's tabs, and Allocate landed cost under More; PayablesWorkbench and its SettlementReview; ExpensePosting; PaymentRuns and PaymentRunDetail; LegacyMatches; LandedCosts; Supplier360 Bills and payments, Agreements and terms, Finance details |
| Records and approvals | Records/OrderDetail, Records/ShipmentDetail, Records/ReturnDetail and Records/Product360 (Shared/OrderDetail's Accounting context, with Supplier bill link, Shared/ShipmentDetail, Shared/ReturnDetail and Shared/Product360's Accounting context); Approvals |
| Inventory | Inventory/InventoryValuation (Shared/InventoryValuation's Accounting context): the valuation beside the inventory and WIP accounts, exceptions, open WIP, Revalue and Repair product cost; Inventory/ProductionCostClose (Shared/ProductionCostClose's Accounting context): the queue of runs waiting for the cost close, the preview and the post |
| Portals (PASS, mr-pass) | Billing: Invoices and InvoicePay; Supplier: BillUpload. Not BOSS screens: public pages over Mantle's PortalServices, opened by an invoice's pay link or a purchase order's bill link |
| Settlement and payments | ReceivablesWorkbench; Payments with new payment and internal transfer; PaymentDetail Overview, Applications, Gateway, Refunds, GeneralLedger, Files and History; OrganizationSettlement (what two organizations owe each other, opened from Reports/OrganizationBalances); GatewayTransactions; PaymentPrint for the receipt, detail and check (a transfer's detail only) |
| Banking | Banking/BankAccounts, BankAccountDetail (bank lines with Reconcile, Not reconciled and Unreconcile, deposit slip, add line, match automatically), StatementImport (BAI2, OFX, CSV), Reconciliations, ReconciliationDetail, UnmatchedTransactions, BankRules, FinancialAccounts and FinancialAccountDetail |
| Ledger | GeneralLedger/ChartOfAccounts, AccountDetail, JournalEntries, JournalEntryDetail, TransactionEntries, JournalBatches and JournalTemplates |
| Periods | PeriodClose/Periods, PeriodCloseDetail (checklist, close, reopen, history), PeriodLocks and PeriodRuns |
| Fixed assets | FixedAssets/FixedAssets, AssetClasses, DepreciationRunDetail and EquipmentDetail (Shared/EquipmentDetail's Accounting context), for GL posting, approvers, readers and finance administrators |
| Reports | Reports/Reports (the catalog with quick options), TrialBalance, GeneralLedger, PartnerLedger, BalanceSheet, IncomeStatement, CashFlow, RetainedEarnings, FinancialRatios, AccountBalance, PostedSummary, OrganizationBalances, Aging, InvoiceReconciliation, BudgetVariance, SalesAnalysis and StockTransactions |
| Settings | Settings/Settings, Setup (the activation wizard: Basis, OpeningBalances, OpenItems, Readiness, Activate), AccountingPreferences, PostingDefaults, PaymentTerms, Currencies, PaymentMethods, DocumentSettings, MatchPolicies, CollectionPolicies and CostingPolicies (production allocation policies and labor costing rates) |
| Tax | Tax/TaxAuthorities, TaxRates (with the simulation), TaxStatements and TaxStatementDetail, for the tax group and finance administrators |
| Budgets | Budgets/Budgets, BudgetDetail and BudgetControls, for the GL, reader, approver and finance admin groups; Reports/BudgetVariance |

The app's areas and Home as the user sees them are in
[screen/accounting/Accounting-Overview.md](screen/accounting/Accounting-Overview.md).

All routes are under `/qapps/Accounting`. Record routes take `recordId`; reads, mutations, search choices, exports,
record links and files validate their organizations and records on the server. Report navigation and print URLs
retain organization, date/period, currency and dimension filters. Mantle's record reads return display text: dates in
the user's zone (`AccountingPolicy.display`), party, status and counterparty names, and a document's date, amount and
currency. Shared screen parts are in `template/AccountingParts.xml` (choices, the organization picker, find, batch
review, report options) and `template/AccountingDocuments.xml` (the invoice, bill and payment list, detail and draft).

Demo users are `finance.ar`, `finance.ap`, `finance.match`, `finance.treasury`, `finance.gl`, `finance.tax`,
`finance.read`, `finance.approve` and `finance.admin` (demo password `moqui`). The reader has no other business
launcher. Reads come from view permissions: `ACCOUNTING_VIEW` for every kind, `RECEIVABLE_VIEW`, `PAYABLE_VIEW` and
`PAYMENT_VIEW` for their kinds. An edit permission alone opens no reads, so Projects' managers, who hold
`RECEIVABLE_EDIT` for billing, do not read Accounting's records. Their composed grants are in BossAccountingSetupData; no finance role gets GL_POST_CLOSED, raw REST
mutation authorization, unpost, unrestricted posted rewrites or bulk historical repost authorization. Organization
membership follows Mantle's existing direct-child organization rule; active scope narrows it. Administration can
select an internal organization, and private-contact filters still apply.

Deterministic fixtures use BOSS_ACCT_ORG and BOSS_ACCT_INVOICE/BILL/PAYMENT/ENTRY/POSTED. BOSS_ACCT_ORG is the demo's
own organization (BossAccountingUsersDemoData), outside the Biziwork rollup, with Mantle's default accounting
configuration; it explicitly enables the guard, required dimensions and forward issuance adjustment, so the adoption does
not reach Mantle's demo flows, which post directly for ORG_ZIZI_RETAIL and ORG_ZIZI_CORP. Native defaults remain N.
A demo item and unassigned expense account support the setup repair walk; the revaluation offset maps to
BOSS_INVENTORY_REVALUATION.

## Native contracts

| Native service family | Responsibility |
| --- | --- |
| AccountingServices / AccountingPolicy | Capabilities, scope, record and child checks, safe account projections, lists, draft documents |
| JournalServices | Draft headers/lines, genuine draft-line moves, description-only posted correction with reason, previews, reviewed posting/reversal, independent batches and versioned templates |
| LedgerServices / PostingGuard | Native posting choke point, organization/source/account/date/currency/balance checks, fiscal parents, typed locks, required/supplied dimensions and operation identity |
| CloseServices | Audited organization lock dates; named user/group, scope, transaction and expiry exceptions to a specific soft lock |
| AccountServices | Account metadata, assignments/dates/dimension requirements, classifications and fiscal-period generation |
| FinanceReportServices | Currency-separated trial balance/ledger, stored closed-period summaries, live open-period entries and comparison calculations |
| SetupServices | Readiness, posted-basis protection, mapping validation/repair, clone conflict preview/concurrency, due terms and masked method metadata; the setup run from a chart template, opening balances, open item import, activation readiness and activation once |
| CurrencyServices | Explicit dated manual rates and independent CSV rows with persisted source/import results |
| JournalContentServices | Authorized journal evidence upload and RecordFiles ownership |
| InvoiceServices / InvoiceWorkflow | `change#InvoiceState`, draft edits, approved-time billing, linked credits (`create#InvoiceCreditMemo`, `apply#InvoiceCredit`), the receivables list and summary, print (`get#InvoiceOutput` over `get#InvoicePrintInfo`), `send#Invoice` through an EmailTemplate, batches |
| CollectionServices | `get#Statements` and `send#Statements` over `get#ReceivableStatementInfo` |
| CustomerFinanceServices | The customer's finance context through the existing contact, order and receivable services; masked methods for treasury |
| TaxServices (mantle.other) | Rate versions and authorities (`store#Rate`, `store#Authority`), the local gateway and an invoice's tax lines at finalize, the simulation, sales tax statements, the 1099 run and the CSV export |
| PaymentServices | Open items and settlement through the `apply#*` services; payment lists, detail, drafts, state changes through `update#Payment` and unapplication; issued documents; gateway actions through the `*#SinglePayment` services; refunds through `create#RefundPayment`; internal transfers; deposit slips (`create#DepositSlip`). Each confirmed review is a `PaymentReview` row |
| ReconciliationServices | Bank accounts and bank lines, statement imports keyed by line identity, matching candidates, statement sessions to a zero difference, match rules; `check#BankAccess` before the older bank line services |
| FinancialAccountServices | Stored-value accounts and their movements; `check#FinancialAccountAccess` before them |

New financial services check permissions and organization scope even when artifact authorization is disabled.
Journal previews expire after ten minutes; their fingerprints include authoritative source headers, transaction and
lines, accounts/assignments, relevant configuration, periods, locks and exceptions. Posting rechecks under lock.
External operation keys are at most 40 characters, matching the existing PostingOperation schema; internal batch
and source keys are deterministic bounded hashes. Identical retries return the recorded result; changed reuse is
refused. A reversal links its original only after successful posting, and a failed reversal rolls back atomically.

`verifyOnly` performs reads only: no period creation, transaction updates, summary updates or operation records.
Direct financial failures are refused with stable reason codes and preview findings. Adopted operational stock and
financial-account failures stay unposted in the configured error journal with a recorded failure; missing mappings
never produce AtrSuccess. Legacy callers keep their defaults. Forward issuance adjustments are opt-in and preserve
historical posted movements, including dates already protected by a hard lock.

Each batch transaction validates and posts in its own transaction. Named failures do not stop independent items;
partially successful batches remain open. Published template versions are immutable, and an effective publication
instantiates an independent draft with its source version. Required dimensions are per organization/account;
supplied facilities and cost centres are checked even when they are optional. New journal, template and draft payment amounts round to their currency.

## Configuration boundaries

PostingDefaults covers account assignments, GL types, item types/directions, invoice types, payment types,
instruments, asset/type/class, financial account type/reason, variance, product, category and party defaults. For
invoice product lines the existing resolver checks category, product and asset-type profit/receipt accounts before
item defaults. Organization configuration includes its accounting parents. Missing generic item defaults are
identified using that resolver, alongside missing GL types and the scoped error journal. ChartOfAccounts can
assign an existing global chart account; account reads never include another organization's balances.

Preferences and clone application refuse routine changes to the currency, fiscal or costing basis of posted
history. Clone previews preserve destination conflicts, name mappings incompatible with the destination, and reject stale inputs. Mantle's invoice/order numbering
fields remain authoritative; issued identities are not rewritten. Terms have portions and discounts (P8). Currency rates are dated,
positive and source-labelled; malformed independent CSV rows are retained as failures while valid rows commit.
What the user sees of the preferences and the copy is in
[screen/accounting/Accounting-Setup.md](screen/accounting/Accounting-Setup.md).

PaymentGatewayOrganization records are provisioned outside finance forms in Admin. Only active organization
bindings are offered for a new method binding. Finance sees gateway IDs/descriptions and masked identifiers, never
credentials or executable service names. The demo organization permits TEST_APPROVE and TEST_DECLINE. Approved
standard document layouts have representative long previews; the shared HTML viewer retains its script sandbox.
Mantle's test gateway (`PaymentTestServices.xml`) answers pending and declined, and the demo's gateway uses it. PASS
runtime changes remain P18, as documented in mr-pass/design-forum.

## Receivables and payments

Screens call Mantle's receivables and payment services after `ironstone.accounting.AccessServices` has checked the
capability and the organization ([mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md)
has the contracts). Mantle decides every financial question; BOSS shapes its answers for a screen.

- **Screen services.** `ReceivableServices.xml` (with `Receivables.js`) serves the receivables screens, and
  `PaymentScreenServices.xml` and `SettlementScreenServices.xml` (with `Payments.js` and `Settlements.js`) the payment
  and settlement screens: their options, names, capabilities and review rows. The payment and settlement transitions
  call these declared services, not module functions. `AccountingLib.js` holds what the modules share: the access check and app root,
  reviewed `id~version` tokens, paging names, record links and parameters, operation keys and the before and after rows
  of a review.
- **Receivables.** Each InvoiceDetail tab holds its own section and includes only the transitions its forms post to.
  The header follows ProjectDetail: a status chip with its tui twin, print and PDF through `sharedLinks`, one send
  dialog. Invoices is one list with list and calendar views. Statements show `get#Statements`. DocumentSettings'
  preview renders Mantle's invoice print template over a sample. Customer360's finance transitions are in its
  FinanceDetails tab only.
- **Projects.** Billing's invoice services are inline XML Actions over Mantle's; its `send#Invoice` calls
  Mantle's with `projectBilling`, which prints with the organization's project print screen
  (`OrgTemplateProjectInvoicePrint`, BOSS's time-detail print by default), so the emailed PDF keeps the time detail.
- **Settlement.** ReceivablesWorkbench keeps its selection in Mantle behind a `draftId` (`store#`/`get#SettlementDraft`)
  and confirms a review by its id, fingerprint and the operation key Mantle's preview returned.
- **Payments.** The detail's dialogs review and confirm through Mantle's preview and confirm services: state changes,
  unapplication, gateway actions, manual refunds and transfers. GatewayTransactions lists PaymentGatewayResponse rows and,
  above them, what was sent and has no recorded answer.
  Payment files are read and locked through Mantle (`get#PaymentAccess`), and the shared Files screens ask
  `get#RecordContentPolicy` what a record's files allow. The transfer form names who is paid the fee.
- **Settings and demo.** AccountingPreferences shows the posting guard (`postingGuardEnabled`), required dimensions
  and forward issuance adjustment. The demo service turns them on for BOSS_ACCT_ORG only, names the ECB rate provider,
  and its gateway uses Mantle's test gateway services.

## Payables

Mantle owns intake, approval, holds and the supplier profile ([mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md)
"Payables"); the screens call it after the Accounting access check.
What the user sees is in [screen/accounting/Bill-Approval-Holds.md](screen/accounting/Bill-Approval-Holds.md).

- **Screen services.** `PayableScreenServices.xml` (with `Payables.js`): `find#Bills` over `find#Payables` with the
  queue tabs, `get#SupplierContext` over `get#SupplierFinance`, `get#OrderContext` and `get#ShipmentContext` for the
  Accounting context of the shared order and shipment screens, and `get#Approvals`. `MatchServices.find#BillExceptions`
  lists the open holds for the Held tab; P7 adds match exceptions.
- **Bills and BillDetail.** Upload bill calls `import#Bill`; Place hold on the selection calls `hold#Invoice` for each
  bill and names each refusal. BillDetail's primary action is Send for approval (`request#PayableApproval`) for an
  incoming bill and Approve (`approve#Payable`) otherwise, Place hold beside it; a held bill shows its holds in a
  banner and has no Approve. The Holds tab releases (`release#InvoiceHold`, never by the placer) and asks for a
  release (`request#HoldRelease`). The other tabs are InvoiceDetail's, which read any invoice the user may see.
- **ExpensePosting** approves with `approve#Payable` and its posting day.
  What the user sees is in [screen/accounting/Bill-Approval-Holds.md](screen/accounting/Bill-Approval-Holds.md).
- **Supplier360** is Accounting's own 360 screen (Products' `Shared/Supplier360` keeps the buying context; a shared
  screen's tabs are the same for every mount, impl-accounting F135). Agreements and terms changes the supplier
  profile; Finance details is Customer360's template (`template/AccountingFinanceDetails.xml`) with side supplier.
- **Orders and shipments.** `Shared/OrderDetail` has an Accounting branch (appRoot Accounting) and `Shared/ShipmentDetail`
  is new, both from `template/AccountingRecords.xml`: Invoice or Bill from order and Bill accepted receipts
  (`create#InvoiceFromSource`); under More, a purchase order's Upload supplier bill and Supplier bill link.
- **Approvals** is Commons Notifications mounted with Accounting's topics (`notificationTopics`: `BillApproval`,
  `InvoiceApproval`, `BillHoldRelease` and the others); each row opens its bill or invoice, where the decision is made, and the decision marks it read.
- **Demo.** BOSS_ACCT_SUPPLIER on 30-day terms (BOSS_ACCT_NET30), BOSS_ACCT_BILL_REVIEW awaiting approval,
  BOSS_ACCT_BILL_HELD on hold, the approved purchase order BOSS_ACCT_PO, and BOSS_ACCT_PO_RECEIVED received into
  BOSS_ACCT_WH and waiting for its bill; BOSS_ACCT_ORG turns on `receiptInvoiceSelfBilledOnly` through
  `store#Preferences` (AccountingPreferences' Receipt bills).

## Portals

The customer and supplier pages are the PASS Billing and Supplier apps (mr-pass `docs/Deployment.md`), over Mantle's
`mantle.account.PortalServices` and `mantle.party.ExternalAccessServices`
([mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md) "Portals"). BOSS adds no
public screen, group or token route; a customer or supplier contact is a PASS public account.

- **Links.** `send#Invoice` mails an invoice's pay link when the organization has a published Billing site.
  OrderDetail's Supplier bill link (AP, an approved purchase order, a published Supplier site) issues the order's
  BillUpload link through `create#AccessCapability` and shows it once. The Accounting groups reach the
  ExternalAccessServices, which check `RECEIVABLE_EDIT` or `PAYABLE_EDIT` in the record's organization.
- **Payment.** Accounting Preferences chooses the invoice payment gateway among the organization's gateway bindings.
  A payment made from a pay link is an ordinary card payment for the invoice, applied when the gateway confirms it.
- **Bills.** A supplier's upload is an incoming bill on Bills like one AP uploads, waiting for review; its file is the
  scanned one.
- **Demo** (`demo/64AccountingPortal.xml`, `load#PortalDemo`). ORG_ZIZI_RETAIL's site ZIZI_PORTAL on
  `portal.zizi.localhost` with `/account`, `/billing` and `/supplier`; the hosted test gateway ZIZI_PORTAL_HOSTED; the
  invoice ZIZI_PORTAL_INVOICE to JoeDist with the pay link token `ZiziPortalDemoInvoicePayLink000000000000000001`; the
  approved purchase order ZIZI_PORTAL_PO from ZiddlemanInc with the bill link token
  `ZiziPortalDemoOrderBillLink0000000000000000001`; contacts `joedist.payer` (Billing) and `ziddleman.billing`
  (Supplier), invited and redeemed (password `moqui`). A PASS runtime serves the site with a `<public-site>` for that
  host.

## Matching

Mantle owns the match, its policy, the re-evaluation job and the legacy backfill (`InvoiceMatchServices`;
[mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md) "Matching"); the screens call it
after the Accounting access check and add no service of their own.
What the user sees is in [screen/accounting/Invoice-Matching.md](screen/accounting/Invoice-Matching.md).

- **Match tab.** BillDetail's Match tab is `Shared/InvoiceMatch` with the Accounting context (appRoot Accounting): the
  bill lines on the left and their order and receipt sources on the right, from `evaluate#InvoiceMatch`, with what each
  source allows and its check; a purchase order narrows the sources. A match operator (`INVOICE_MATCH`: AP, the match
  group, finance admin) edits the quantities and applies (`apply#InvoiceMatch`, with an operation key); an exception
  that holds puts the bill on hold, and the approver releases it on the Holds tab. An applied match shows its result,
  whether it waits for re-evaluation, and Unapply match. The match group reads bills (`PAYABLE_VIEW`) and reaches
  Payables.
- **LegacyMatches** (`Payables/LegacyMatches`, `INVOICE_MATCH`): `preview#LegacyMatches`, then `apply#LegacyMatches`,
  each bill on its own.
- **MatchPolicies** (`Settings/MatchPolicies`, finance admin): `get#MatchPolicies`, `store#MatchPolicy` and
  `end#MatchPolicy`. It links to LegacyMatches, since Settings is the administrator's.
- **Demo.** BOSS_ACCT_ORG's policy (received basis, 2% on price, hold); BOSS_ACCT_PO_MATCH received in full (ten at 8);
  BOSS_ACCT_BILL_MATCH (six at 8) and BOSS_ACCT_BILL_PRICE (four at 9, outside the tolerance) wait for their match.

## Banking

The Banking section opens for treasury, the reader and the finance admin (`BOSS_ACCT_BANKING`); AR does not read bank
statements. Its screens call Mantle's `ReconciliationServices` and the deposit services of `PaymentServices` (the
contracts are in mr-mantle's AccountingImplementation, "Banking (P9)"); a transition that calls an older bank line
service (`create#`, `reconcile#`, `unreconcile#`, `noReconcile#PaymentMethodTrans`, `match#PaymentMethodTransUnmatched`)
or a financial account movement calls `check#BankAccess` or `check#FinancialAccountAccess` first.
What the user sees is in [screen/accounting/Bank-Reconciliation.md](screen/accounting/Bank-Reconciliation.md).

- **Screen services.** `BankServices.xml` holds the list reads (`find#Reconciliations`, `find#Rules`,
  `find#FinancialAccounts`, `get#FinancialAccount`); `Banking.js` the routes and the bank drop-downs of the shared
  choices transition (`bankAccounts`, `bankLineCandidates`, `depositReceipts`).
- **Statements.** StatementImport reviews (`review#StatementImport`) and then imports (`commit#StatementImport`);
  ReconciliationDetail's lines are a sequential list on terminal.
- **Rules.** BankRules is under Banking, not Settings (impl-accounting §4); Test is `test#Rule` and Apply rules on
  UnmatchedTransactions is `apply#Rules`.
- **Demo.** BOSS_ACCT_BANK, "Operating account", with three receipts into it, two open bank lines and a rule for the
  payment customer; the organization's stored-value accounts are assigned (impl-accounting F190).

## Period close

The close, its checklist and the period runs are Mantle's (`CloseServices`, `PeriodRunServices`; mr-mantle's
AccountingImplementation, "Period close (P11)"); the screens call them after the Accounting access check.
What the user sees is in [screen/accounting/Period-Close.md](screen/accounting/Period-Close.md).

- **PeriodCloseDetail** shows `get#Checklist`: each row that is not clear with its count and items, each item linked to
  the screen that resolves it (an invoice, bill, payment, journal entry, bank account or period) where the user may open
  that screen; Close period (FISCAL_CLOSE) when nothing blocks, which runs in the background (`start#PeriodClose`) while
  the page follows it (CloseProgress, the island of the contact import) and shows why the last one did not close; Reopen
  period (FISCAL_REOPEN) under More once closed, the period's trial balance, invoice reconciliation and period runs, and
  the close history. Periods links each period here.
- **PeriodRuns** lists `ironstone.accounting.PeriodRunServices.find#Runs`; Start a run calls `preview#Run`, a run chosen
  from the list shows `get#Run`'s results, and Post run posts the version shown.
- **InvoiceReconciliation** shows `run#InvoiceReconciliation` for an organization's period, receivables or payables.
- **Settings and demo.** AccountingPreferences' Project cost sets `projectCostPostingEnabled`, which the demo turns on
  for BOSS_ACCT_ORG. The demo's last month (BOSS_ACCT_CLOSE_PERIOD) holds a draft invoice (BOSS_ACCT_CLOSE_INVOICE) and
  the "Payroll account" (BOSS_ACCT_CLOSE_BANK) with a line no statement cleared; AccountingCloseWalk resolves both and
  closes the period.

## Valuation and landed costs

The valuation, landed costs and cost repair are Mantle's (`InventoryReportServices`, `AssetBookServices`; mr-mantle's
AccountingImplementation, "Valuation and landed costs (P13)"); the screens call them after the Accounting access check
and add no service of their own.
What the user sees is in [screen/accounting/Inventory-Valuation.md](screen/accounting/Inventory-Valuation.md).

- **InventoryValuation** is Products' `Shared/InventoryValuation` with the Accounting context (appRoot Accounting, at
  `Accounting/Inventory/InventoryValuation`; `template/AccountingInventory.xml`): the organization, facility, product and
  day; the stock value, inventory and WIP accounts and their difference; each product's stock beside its inventory
  account, linked to its Product360; the accounts; the exceptions; open WIP by run. A product with an approved standard
  cost has Revalue, which opens Products P9's revaluation dialogs on the same screen; Repair product cost (finance
  administration) is under More. Products' mount keeps only the revaluation of an approved estimate.
- **Product360** is `Shared/Product360` with an Accounting branch (appRoot Accounting, at `Accounting/Records/Product360`),
  on OrderDetail's pattern: a shared screen's tabs are one list for every mount (F135), so the Accounting context is a
  record header and boxes (Summary cards, Costs and history, Source movements, Prices when the user holds PRICE_VIEW,
  GL mappings), and Products' tabs see an empty tab list there. The GL mappings pane adds and edits the product's and its
  categories' `ProductGlAccount`/`ProductCategoryGlAccount` rows through `store#PostingDefault`, for finance
  administration; PostingDefaults stays the bulk editor.
- **LandedCosts** (`Payables/LandedCosts?invoiceId=`), from BillDetail's More: the bill's lines and their state, the
  allocation form (charge line, basis, accounting date, receipts) whose preview shows each receipt's share split into on
  hand and issued with the new unit cost, Post landed cost for a GL poster, and the allocations made.
- **StockTransactions** (`Reports/StockTransactions`): an organization's fiscal period of receipts, issues and count
  variances with their totals.
- **Settings and demo.** PostingDefaults' asset mapping has the scrap account. The demo turns inventory revaluation on
  for BOSS_ACCT_ORG (AccountingPreferences), maps the InVrScrap and InVrExpired reasons, scraps a unit of the delivered
  supplies, gives BOSS_ACCT_SUPPLY a weight and adds the carrier's approved freight bill BOSS_ACCT_BILL_FREIGHT, which
  AccountingValuationWalk allocates by weight to the two supply receipts. The close checklist links its valuation rows to
  InventoryValuation.
## Fixed assets

The books, classes and depreciation are Mantle's (`AssetBookServices`; mr-mantle's AccountingImplementation, "Fixed
assets (P12)"); the screens call them after the Accounting access check.
What the user sees is in [screen/accounting/Fixed-Assets.md](screen/accounting/Fixed-Assets.md).

- **FixedAssets** lists `ironstone.accounting.AssetBookServices.find#Assets`: each fixed asset with its class, in-service
  day, cost, depreciation, net book, location and book state (not capitalized, in service, disposed); Run depreciation
  for GL posting. **AssetClasses** lists `find#Classes`; the finance administrator adds a class, starts a new version or
  ends one (`store#Class`).
- **EquipmentDetail** (`Shared/EquipmentDetail`, mounted at FixedAssets/EquipmentDetail; other apps' contexts come with
  them) shows `get#AssetBook`: identity, the book with its accounts, depreciation by month and book events, and the
  asset's receipts, each with its posting. Capitalize (the class's defaults filled in) is the primary action before
  capitalization and Adjust book after it, both for GL posting (`ACCOUNTING_GL_POST`). Under More, Dispose is for GL
  posting on a capitalized asset not yet disposed, refused while a month before the disposal day that has an amount to post is not depreciated
  (`DEPRECIATION_DUE`); Repair acquire cost is the finance administrator's alone (`ACCOUNTING_ADMIN`), before
  capitalization and only while every posting of the asset is in an open period. Reverse, for GL posting, is on the
  latest event in force, but not on a capitalization or adjustment that depreciation has since used
  (`EVENT_DEPRECIATED`). The screen offers every book action only while today's period is open, and each service
  refuses a book day (in service, effective, disposal or reversal day) in a closed period (`PERIOD_CLOSED`).
- **DepreciationRunDetail** calculates a month (today's by default) for all assets, a class or chosen assets
  (`preview#Depreciation`), shows each asset's result (`get#DepreciationPreview`) and posts the version shown
  (`post#Depreciation`); its recent runs come from `find#Runs`. PeriodRuns opens a depreciation run here.
- **Demo.** `Demo.js` `fixedAssets`: BOSS_ACCT_ORG's Trucks and Forklifts classes, BOSS_ACCT_FA_FORKLIFT in service since
  the first of the month, BOSS_ACCT_FA_VAN to capitalize and BOSS_ACCT_FA_PRINTER with a method and no cost, which a run
  names as failing. AccountingFixedAssetsWalk capitalizes the van and posts the month.

## Tax

`TaxServices.xml` with `Tax.js` serves the Tax screens' reads (authorities with the organization's nexus, registration,
account and current rates; rate versions with their state; statements; a statement's detail with its lines over
`find#SalesTaxLines`) after the tax capability (`taxEdit` or `admin`). Writes go to Mantle's TaxServices; Tax's delete
checks the capability and the statement's organization before `delete#TaxStatement`; Export is a posted, confirmed
action, and the detail shows a 1099's taxpayer numbers by their last four digits only. The list, the detail and Tax's delete are of
sales tax and 1099 statements; an employee's wage statement is not found there. AccountingPreferences sets the
organization's sales tax gateway. The choices `taxGeos`, `stores`,
`taxPeriods` (the organization's fiscal periods that have begun, latest first) and `enum:TaxAuthorityType` are in
`Accounting.js`. The Tax area authorizes BOSS_ACCOUNTING_TAX and BOSS_ACCOUNTING_ADMIN only. The demo
(`Demo.js` `taxDocuments`, in `load#AccountingDemo`) gives BOSS_ACCT_ORG Utah sales tax at 6.1% with nexus, the
LOCAL gateway, Sales Tax Collected as the authority's account, the taxed invoice BOSS_ACCT_TAXED to Wasatch Outfitters,
and two IRS-registered suppliers paid this year, one without a taxpayer number.

## Payment runs and terms

Mantle owns payment terms, due schedules and runs ([mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md)
"Payment terms and payment runs"); the screens call it after the Accounting access check.
What the user sees is in [screen/accounting/Payment-Runs.md](screen/accounting/Payment-Runs.md).

- **Screen services.** `PaymentRunServices.xml` (with `PaymentRuns.js`): `find#Runs`, a page of the organization's runs
  with their masked bank account, dates, total and progress, and `get#RunContext` over `get#Run`, with the run's bills
  in it and left out and the operation key of its execute form. The `runBankAccounts` choice offers the organization's
  current bank accounts, masked.
- **PaymentRuns and PaymentRunDetail.** New run (`create#Run`) opens the run. The detail's primary action follows its
  state: Send for approval (`request#RunApproval`) for AP, Approve run (`approve#Run`) for an approver, Execute run
  (`execute#Run`, once under its form's operation key) for treasury, or Resume execution under the run's own key when an
  execution did not finish (its reason shown in the header); More holds Refresh selection (`select#Bills`),
  Download bank file (`generate#RunFile`, the same file each time), Import bank returns (`import#RunReturn`, a file or
  pasted text) and Cancel run. Each bill in the run has Leave out; one the user left out has Put back.
- **PayablesWorkbench** is the settlement workbench of `template/AccountingWorkbench.xml` with direction payable: a
  supplier's open bills with due dates, discounts (from the due schedule) and holds, its credits and the payments made,
  and the draft applying them (ApplySupplierCredit), reviewed in Payables/SettlementReview. ReceivablesWorkbench and
  Receivables/SettlementReview are the same template with direction receivable; `Settlements.js` names each side's
  documents and screens. Each route screen sets `direction` in its `always-actions`, so its transitions run on its side.
- **PaymentTerms** saves a term's portions and discounts through `store#SettlementTerm` with `lines`.
- **Approvals** adds the PaymentRunApproval topic, whose row opens the run, and PaymentApproval, whose row opens the payment.
- **A payment above the organization's amount** (Accounting Preferences, Payment approval above; none by default) shows in the
  payment's head that it waits for another person, with Ask for approval, Approve payment and, for a refund, Deliver refund (Mantle's
  `account/PaymentApprovals.js`).
- **Access.** Treasury (`BOSS_ACCOUNTING_TREASURY`) reaches Payables and holds `PAYABLE_VIEW`: it executes runs and reads
  the bills they pay. Approvers hold `PAYMENT_RUN_APPROVE`.
- **Demo.** BOSS_ACCT_RUN_BANK, the organization's operating account set up for NACHA files; BOSS_ACCT_SUPPLIER_BANK;
  approved bills BOSS_ACCT_BILL_DUE (due today) and BOSS_ACCT_BILL_DISCOUNT (2% 10 net 30), BOSS_ACCT_BILL_DISPUTE
  approved then held, and the proposed "Demo supplies run" paying BOSS_ACCT_BILL_RUN.

## Collections, credit and recurring invoices

Mantle owns order holds, credit, collections, dunning, recurring invoices and the aging
([mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md) "Collections, credit and recurring
invoices (P10)"); the screens call it after the Accounting access check.
What the user sees is in [screen/accounting/Collections-Credit.md](screen/accounting/Collections-Credit.md).

- **Screen services.** `CollectionServices.xml` (`find#Work`, `find#DunningRuns`, `get#CollectionPolicies`),
  `RecurringServices.xml` (`find#Schedules`) and `HomeServices.get#TodayItems`, with `Collections.js`, which also holds
  the drop-downs `collectionInvoices`, `templateInvoices`, `collectors` and `emailTemplates`. The forms shared by
  Collections and Customer360 (Record contact, Promise to pay) and the credit transitions are in
  `template/AccountingCollections.xml`.
- **Collections** lists the overdue customers, most overdue first, with their amount, oldest due day, disputes, last
  contact, next action, collector and promise (Mantle's `find#CollectionWork`, which ages each invoice by its due
  schedule as dunning and the credit check do, so a late instalment is listed for its amount); each row records a contact (`record#Activity`: outcome, note, disputed
  invoices, next action and collector) or a promise (`store#Promise`), and opens the customer's Activities tab.
- **Dunning**: New reminder run previews (`preview#Dunning`) and opens the run: its reminders with their level,
  invoices, amount, recipients and state, and the invoices left out with why; Send reminders (`send#Dunning`, under the
  form's operation key) sends those not yet sent; a reminder left sending (its email's outcome unknown) has Settle, as
  sent or failed with a note (`resolve#DunningNotice`).
- **CollectionPolicies** (finance admin): the reminder levels (`store#Level`) and the default credit policy
  (`store#Defaults`).
- **RecurringInvoices**: the invoice schedules over `RecurringInvoiceServices`, and the recurring sales orders with the
  last run of the `create_RecurringOrders` job.
- **Customer360** gains Credit (`get#CustomerCreditStatus`, `CUSTOMER_CREDIT_VIEW`, which AR, readers, finance
  approvers and the finance admin hold; Set credit limit for a credit manager (finance approvers,
  `CREDIT_HOLD_RELEASE`) or the finance administrator; the orders held for credit with Release hold) and Activities
  (`get#CustomerCollections`, with the contact and promise forms). **OrderDetail**'s Accounting context shows the hold
  banner (the open `OrderHoldReason` rows) with Release hold for a credit manager (finance approvers) or the finance
  administrator (`release#CreditHold`, `CREDIT_HOLD_RELEASE`).
- **Aging** (Reports) runs `run#Aging` as of a chosen day (the organization's today when none is chosen), by due date or
  invoice date, with each party's unapplied payments and balance due; a customer opens its invoices.
- **Approvals** adds CreditHoldRelease; the Accounting today-source lists orders held for credit and recurring periods
  that failed.
- **Demo.** Granite Peak Supply (BOSS_ACCT_COLLECT) with BOSS_ACCT_AR_OVERDUE 20 days overdue and BOSS_ACCT_AR_DISPUTED
  disputed, a contact with a next action for finance.ar, two reminder levels; Summit Retail (BOSS_ACCT_CREDIT) on a limit
  of 100 with BOSS_ACCT_SO_HELD (250) held for credit when approved; the monthly "Office sublease" from
  BOSS_ACCT_RENT_TEMPLATE with its first draft.

## Budgets

Mantle owns the budget states, revisions, control policies and commitments (`mantle.other.BudgetServices`,
`BudgetReportServices.run#BudgetVariance`; [mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md)
"Budgets"). `BudgetServices.xml` with `Budgets.js` serves the screens' reads after the finance read (`reportRead` or
`admin`): `find#Budgets`, `get#BudgetDetail` (over `get#BudgetAmounts`, as of a revision), `find#Policies`,
`find#Exceptions` and `find#Commitments`. The choices `budgetPeriods`, `budgets`, `budgetPeriodsOf`, `budgetRevisions`,
`budgetStatuses`, `commitmentStatuses` and the `BudgetType`, `BudgetControlStage` and `BudgetControlAction` enumerations
are in `Accounting.js`.

- **Budgets**: New budget is `create#Budget`.
  What the user sees is in [screen/accounting/Budgets.md](screen/accounting/Budgets.md).
- **BudgetDetail**: the record header with Approve budget (`BUDGET_APPROVE`, another user than the creator), the amounts
  of each account for the period and by sub period, Add account and Change on a draft
  (`store#BudgetItemsSubPeriods`), Revise with a reason once approved (`revise#Budget`, matrix form), the revision that
  waits because it raises the approved total (`decide#BudgetRevision`; topic `BudgetRevisionApproval`), the revisions with
  their stored PDFs and a link to read the budget as of each, the parties (`store#BudgetParty`) and the commitments;
  More holds the PDF, the variance report, Add party, Close and Cancel.
- **BudgetControls**: the policy rows (Add policy, New version and End for the finance administrator,
  `store#Policy`), the exceptions (a Stop's blocked spending and the overrides, with the reason) and the commitments.
- **BudgetVariance** (Reports): budget, committed, actual (posted debits less credits), remaining and variance per
  account, for the budget's period or a sub period, as of a revision.
- **Bills.** BillDetail's More has Approve over budget for a user holding `BUDGET_OVERRIDE` (`approve#Payable` with
  `budgetOverrideReason`), and its Budget details tab (InvoiceDetail's) shows the bill's commitments. Approvals lists
  the `BudgetOverride` topic, which links to BudgetControls.
- **Demo.** BOSS_ACCT_BUDGET, the year's operating budget drafted by the GL user, approved and revised once (its
  expense account 3,000 to 3,200), a second expense account spread by month; a Stop on bills for the expense account
  and a Warn for everything else; BOSS_ACCT_PO_BUDGET with 600 reserved; BOSS_ACCT_BILL_OVER (3,500), which the Stop
  refuses until an overrider gives a reason.

## Reports

Mantle's report runs check report read, the organization and its periods and compute every figure
([mr-mantle AccountingImplementation](../../mr-mantle/docs/AccountingImplementation.md) "Reports (P16)"); the screens
call them after the Accounting access check.

- **Screen services.** `ReportServices.xml` with `Reports.js`: `get#Catalog` (the reports the user's role may run, each
  with its area and whether its quick options take a period and a comparison), `check#ReportChoice` (the quick options'
  report, refused unless in the catalog) and `get#Statement`, the statements' print and export shape: the class tree of
  `run#BalanceSheet`, `run#IncomeStatement`, `run#CashFlowStatement`, `run#RetainedEarningsStatement` or
  `run#FinancialRatios` as one list of class, account, total or ratio rows with the period's amount, the comparison
  period's and the change (a ratio with a zero denominator unavailable), or for AccountBalance the months of the fiscal
  year from `get#PeriodSeriesSummary`.
- **Reports** lists the catalog; each report opens for the organization, and Options sets its period and the period to
  compare with (`openReport`).
- **The statements** (BalanceSheet, IncomeStatement, CashFlow, RetainedEarnings, FinancialRatios, AccountBalance) share
  `template/AccountingReports.xml`'s StatementReport: options, the rows, an account opening GeneralLedger with the
  report's organization, period and currency, a month opening TrialBalance. **PartnerLedger**, **PostedSummary** and
  **SalesAnalysis** call `run#PartnerLedger`, `run#PostedAmountSummary` and `run#SalesAnalysis`; a ledger line opens its
  invoice, bill, payment or journal entry, an account the general ledger, a product its Product360 and a customer its
  Customer360. Every report screen has `template/AccountingReportParts.xml`'s ReportHeader (Print renders the screen's own
  rows in `html-print`; the lists' CSV and XLSX export the same rows) and ReportState (as-of time, incomplete-data
  caveats, a report that could not run). **OrganizationBalances** (`run#OrganizationBalances`) opens
  Payments/OrganizationSettlement for a balance: a review, its confirmation, the pair's earlier settlements and Reverse
  (`mantle.account.OrganizationSettlementServices`). It needs all organizations chosen.
- **Home** (`Home.js`, `HomeServices.get#Summary`): the ledger counts; receivables due and overdue and payables due today
  (`run#Aging`), the bank balance and open bank lines (`find#BankAccounts`), unposted documents of the fiscal year (the
  close check); and the user's work: bills awaiting approval and on hold, journal batches with entries that did not post,
  the close of the last ended open month (a link), collection follow-ups assigned to the user. The cash flow's net change
  in cash is the cash accounts' change; the cash class is not an operating row. A figure that fails is
  unavailable and named.

## Returns

Mantle owns receipt, settlement and the changes between pack and ship (mr-mantle AccountingImplementation, "Returns and
order changes (P17)"); ReturnDetail calls them after the Accounting access check.

- **ReturnDetail** (`Records/ReturnDetail`, `Shared/ReturnDetail` with the Accounting context; ReturnScreenServices
  `get#ReturnContext` over `Returns.js`): the return's header, its items with authorized, received, accepted, rejected,
  settled and eligible quantity, its credits with their original invoices and its refunds. Settle (AR for a customer
  return, AP for a supplier one) shows what `preview#ReturnSettlement` would do and settles it with that version; Credit
  without receipt (in More) is offered to an AR user who holds `RETURN_CREDIT_APPROVE` and `INVOICE_APPROVE`; the refunds
  shown are every refund of the return's credit memos. A reader sees the return and why
  nothing may be settled; a return of a side the user may not read is not available.
- **Preferences.** AccountingPreferences sets Return settlement (`returnSettlementRequired`, the AccountingPolicy's);
  Shipment invoices (`salesInvoiceFinalizedAtShip`) is a Sales default (SalesDefaults; plans/archive/Data-Model-Review.md R42).
- **Demo.** BOSS_ACCT_ORG has both on; BOSS_ACCT_SO_RETURN sold three supplies to Acme, shipped and paid by check, and
  BOSS_ACCT_RETURN returns two of them for credit, approved with one received, waiting for Settle.

## Setup and activation

Mantle owns the setup run, the open items and activation (mr-mantle AccountingImplementation, "Setup and activation
(P19)"); the Setup steps call `mantle.ledger.SetupServices` for finance administrators (the Settings grant).
What the user sees is in [screen/accounting/Accounting-Setup.md](screen/accounting/Accounting-Setup.md).

- **Setup** (`Settings/Setup`) is a wizard over its steps, the setup run being its draft: **Basis** (the chart template
  of an organization not set up, base currency, fiscal year start, costing basis, opening day and, once set up, the
  migration clearing account; Next saves it with `store#SetupRun`), **Opening balances** (the trial balance's lines with
  Add line, Edit and Remove in dialogs, Import trial balance from a CSV, the totals, and the control accounts against
  the open items), **Open items** (Import open items from a file or the rows, checked only or imported, the last
  import's refused rows with their reasons, and the imported invoices and bills linking to their detail), **Readiness**
  (`check#Readiness`, each row with its state and a Fix link) and **Activate** (the review; the wizard's Activate
  accounting posts it once, under an operation key of the run, its version and the user; then the opening entry).
  A wizard step has no hidden-form links: Next submits the step's first form outside a dialog (impl-accounting F390).
- **Home** offers Setup first (a box with the one primary, Start setup or Continue setup) to a finance administrator when
  the organization is not set up or is in setup (`get#Readiness` `setupStatus`; an organization that inherits its
  parent's preference is set up); the settings overview links Setup. Basis shows an inherited chart and basis.
- **Demo.** BOSS_ACCT_NEWCO, Accounting Demo Startup, is in setup (`load#SetupDemo`): from DefaultSettings, opening
  yesterday, cash, receivables and common stock lines, and the open invoice STARTUP-1001 to Acme that ties to them.
  AccountingSetupWalk makes its own organization and sets it up from the template to activation.

## Currencies and base-currency posting

Mantle converts every posting to the organization's base currency and books the realized exchange difference of an
application (mr-mantle AccountingImplementation, "Base-currency posting (P20)"); no screen converts anything.
What the user sees is in [screen/accounting/Currencies.md](screen/accounting/Currencies.md).

- **Currencies** (`Settings/Currencies`, finance administrators) adds, with a rate provider chosen in
  AccountingPreferences (Exchange rate provider), **Fetch rates**: the currencies (empty for those of the organization's
  invoices and payments) and, where the server cannot reach the provider, a pasted copy of its file; it calls
  `refresh#Rates`. The **Proposed rates** box lists `get#RateProposals` with **Accept selected** (a reason) and **Reject
  selected** as row actions (`accept#`/`reject#RateProposals`); a refused one is named in a message. An accepted rate
  joins the exchange rates.
- **Readiness** links its `EXCHANGE_RATES` row to Currencies; the invoice reconciliation names the aging check
  incomplete when an invoice in another currency kept no rate.
- **Walk.** AccountingCurrencyWalk proposes the euro rate from a pasted file and accepts it, on a day of its own so it
  passes again on the same database.

## Access walk and outputs (P21)

- **Access walk** (AccountingAccessWalk, design §16.3 Access), an acceptance test. Each group's demo user works in
  BOSS_ACCT_ORG only; a second internal organization, BOSS_P21_OTHER, holds one record of each kind with "P21 secret" in
  a shown text. The spec checks, with artifact authorization on: the sections each group opens
  (BossAccountingSetupData's screen authorizations) and no other app root; another organization in the URL on every
  screen; another organization's records on the detail screens and the shared mounts (Records, Chatter and RecordFiles
  under Accounting, Commons and Comms), as html and tui; the Chatter and files of the demo organization's invoice, bill,
  payment, bank account and journal entry for exactly the groups that read them; csv exports and prints; the palette,
  record links, universal search and every drop-down; imports (statement, bill, open items, rates); with authorization
  off, each group's refusal of the other groups' actions by their permission and of gateway actions without
  PAYMENT_EDIT; masked bank numbers and REST.
- **Record mounts.** Mantle's `get#RecordLinkInfo` denies the finance packages' records (`mantle.account`,
  `mantle.ledger`, `mantle.other.budget`, `mantle.other.tax`, the asset book's parts, order holds, supplier profiles,
  external access records) unless a rule passes, for every caller (a system administrator passes the rules; no user sees
  none): an invoice by `readInvoice` or a project's billing editor who sees one of its projects
  (`InvoiceWorkflowLib.readable`), a payment by `paymentScope`, an internal bank account by `check#BankAccess`, a
  counterparty's payment method by a payment reader of an organization it has documents with, a booked asset by
  `get#AssetBook`; an agreement needs its organization. The timeline shows a cost or book field's change only when its
  audit row passes the same rule. `search#Universal` offers invoices to their readers only and drops invoice and payment
  hits of the other side; for a user who does not read both sides the total and counts are the page's (F430, F431,
  F437–F440, F444–F446).
- **Outputs (design §17).** BillDetail's Print and Download PDF open `Payables/BillPrint`, Mantle's `get#InvoiceOutput`
  with the supplier as issuer; it and InvoicePrint share `AccountingDocuments.xml`'s DocumentPrint, which prints only its
  route's side (F443). JournalEntryDetail,
  PeriodCloseDetail, DepreciationRunDetail, ReconciliationDetail, FinancialAccountDetail and TaxStatementDetail have
  Print: the screen in `html-print` (`AccountingReportParts.xml` RecordPrint), its own authorized record. The other
  outputs and where they are: impl-accounting §8 "P21 build".
- **Server-static.** AccountingServerStatic, an acceptance test, reports every Accounting XML screen; the eight clean
  ones are `server-static="qvt"` (F436).

## Verification

Tests run through Moqui's JavaScript runners; Node is not a test dependency.

- Regression suite (`test/Accounting/`): the access specs, with paired positive and negative cases, AccountingAccess
  (who opens the app, organization scope and isolation), AccountingAccessWrites (each permission's writes) and
  AccountingAccessChoices (the sections and choices each role is offered), AccountingOutputs, AccountingReceivables, AccountingSettlement, AccountingPayments, AccountingPaymentFiles,
  AccountingIssuedFiles, AccountingPaymentGateway, AccountingPaymentRefunds, AccountingPaymentTransfers,
  AccountingPayables, AccountingMatching, AccountingPaymentRuns, AccountingBanking, AccountingPeriodClose,
  AccountingTax, AccountingBudgets, AccountingValuation and AccountingCollections (returns and setup in
  AccountingAccessWrites); Projects' Billing and ClientBilling; the golden-path browser walk AccountingReceivablesWalk.
- Acceptance suite (`test/acceptance/Accounting/`, `test/acceptance/client/Accounting/`), run when asked: AccountingAccessWalk,
  AccountingServerStatic (the screens marked server-static), one screen sweep per mode, and the other browser walks,
  one live-client pass each: ledger, settings, settlement, payments, gateway, payables, matching, payment runs,
  banking, period close, tax, budgets, returns, valuation, collections, setup and currencies. No route fixtures.
- Screen lint writes to a report file; a screen source is never its output.

```sh
./moq test --nobuild mr-boss --spec AccountingReceivables,AccountingSettlement,AccountingPayments,AccountingPaymentGateway,AccountingPaymentRefunds,AccountingPaymentTransfers
./moq test --nobuild mr-boss --spec AccountingPayables,AccountingMatching,AccountingPaymentRuns,AccountingBanking,AccountingPeriodClose,AccountingTax,AccountingAccess,AccountingAccessWrites,AccountingAccessChoices
./moq test --nobuild mr-boss --spec AccountingCollections
./moq test --nobuild mr-boss --spec AccountingValuation
./moq test --nobuild mr-boss --spec AccountingBudgets
./moq test-client --nobuild mr-boss --serve --spec AccountingReceivablesWalk
target/release/moqui lint --screens <report-file>
./moq test-apps          # once at the end of a batch or work session
./moq accept mr-boss     # the acceptance suite, when asked
```

The PDF specs need a Chromium for PDF (`screen-facade/pdf@chromium-path`; see [Run-Deploy](../../../../../docs/Run-Deploy.md) and
[Client-Testing](../../../../docs/dev/Client-Testing.md)); without one every PDF spec fails. The BOSS demo adopts the
controls only on BOSS_ACCT_ORG, so Mantle's low-level posting specs run in the same runtime as Accounting's and test
Mantle's defaults. Results are recorded in [impl-accounting](../plan/impl-accounting.md).

Each walk checks only what needs the live client: that its dialogs and forms post to their transitions, that a review
survives a reload, and that a saved result is checked again without a second write. The ledger and settings walks
post a balanced journal, assign an existing expense account, repair an invoice item default, create a due term,
import valid and invalid rate rows, and save numbering preferences; the others create, finalize and send an invoice,
apply a receipt and credit, deliver a manual payment, and authorize then capture through the gateway; the tax walk
versions a rate and simulates a sale, finalizes a taxed product invoice, and makes a sales tax statement and the year's
1099 data. The financial
rules, permissions and refusals are tested in the server specs here and in mr-mantle. Keep deterministic fixtures
declared in the data file: the client runner's snapshot key includes entity and data files and the binary, not
service implementation text.

The remote-choice widget keeps a selected value when its parent form rerenders and a later search page leaves the
selected row out; a dependency change still clears it. QvtKeys has a browser regression for it.
