# IronStone BOSS — UI review: Sales

Prepare the first live review of Sales from its [app root](../screen/Sales.xml) at `/qapps/Sales`. The inventory and activities were checked against mr-boss `320ea2e8` on December 4, 2026. The December 4 live outcomes are recorded in §5.

## 1. Scope and setup

[Commerce](ui-review-commerce.md) owns store subscription operations. [Warehouse](ui-review-warehouse.md) owns shipment and [Accounting](ui-review-accounting.md) owns billing. Record the quote or order reference on each side.

Use the [design](design-sales.md) for intent and the [implementation record](impl-sales.md) for ownership. Prepare separate disposable records for activities that change state. Start from [42Users](../data/demo/42Users.xml), [54SalesAccounts](../data/demo/54SalesAccounts.xml), [70Sales](../data/demo/70Sales.xml). Check the [browser walk](../test/client/Sales/SalesPipelineWalk.spec.js) and [client suite fixtures](../test/client/suite.js) for the first activity. Record the actual login, organization, record and date before starting.

## 2. Activities

Start with **SAL-01** using the client fixture above. Prepare fresh records for the recovery branches. Record the current result in §5.

### SAL-01 — Qualify a lead and win the opportunity

- **Start.** `sales.rep`, Ziziwork Retail and Wingtip Traders, with a unique interest for this walk.
- **Actions.** Open Pipeline → Leads, create the lead, qualify it against Wingtip, move it to the next stage and close it won. Find it again from Home.
- **Expected result.** The same opportunity retains the account, stage and Won state on reload.
- **Recovery.** Cancel qualification once and return to the open lead. Compare another rep’s view of the record.

### SAL-02 — Resolve a duplicate customer

- **Start.** `sales.manager` with the merge capability and two disposable in-scope customer records and a contact for one.
- **Actions.** Find each account, compare the proposed merge, inspect the contacts and map for the surviving address, then follow the result back from the contact.
- **Expected result.** The chosen survivor retains the intended links. The map names the selected address.
- **Recovery.** Cancel the comparison before confirming, check that both records remain and record any required merge grant.

### SAL-03 — Price a quote and obtain approval

- **Start.** `sales.rep` and `sales.approver`, Retail customer, saleable product and a discount above the approval threshold.
- **Actions.** Create the quote, select product and price, request approval, review as the approver and issue the approved version. Follow the customer-facing link using the prepared PASS fixture.
- **Expected result.** Totals and currency agree across the approved version and customer document. The reviewer can identify who approved it.
- **Recovery.** Return a draft for correction and confirm only the revised version can advance. Leave public receipt pending if PASS is unavailable.

### SAL-04 — Release an order and follow fulfillment

- **Start.** `sales.rep` and `sales.approver`, an accepted quote and a separate order awaiting a change.
- **Actions.** Open the quote’s order, follow its approval state, then follow its shipment and invoice links under the permitted downstream roles. Return to the original order.
- **Expected result.** Quantity, order identity and customer survive the handoffs to Warehouse and Accounting.
- **Recovery.** Cancel a proposed change and verify the original quantity. Record the last visible state if shipping or invoicing has not begun.

### SAL-05 — Follow a subscription from its agreement

- **Start.** `sales.reader` and a holder of SALES_ACCOUNT_EDIT, a customer with a store contract and a storeless recurring order.
- **Actions.** Open Agreements → Subscriptions. Filter by customer and kind, compare payment, schedule and access, open the source and return. As the editor, start a customer follow-up.
- **Expected result.** Sales shows store contracts read-only beside native subscriptions. The follow-up retains the customer. Commerce owns contract operations.
- **Recovery.** Clear a filter that gives no matches. As the reader, check the follow-up control and return without changing a contract.

### SAL-06 — Explain the pipeline forecast

- **Start.** `sales.manager` and `sales.admin`, open and won opportunities in one team and a dated target.
- **Actions.** Open the forecast and Sales Summary for that period, drill to an opportunity, then compare its team, stage and target in Settings.
- **Expected result.** Visible amounts and dates explain the totals, and Back restores the selected period.
- **Recovery.** Select an empty period. Inspect the chart and its text alternative or table in the available render modes.

### SAL-07 — Quote two lines of an RFQ

- **Start.** `sales.rep`, Wingtip, local mail capture and an RFQ with three independent lines and a synthetic attachment.
- **Actions.** Find the request in the receiving team’s queue, inspect its attachment and quote two lines. Reopen the request and quote the remaining line.
- **Expected result.** Each quote points back to the same request, with the outstanding quantity visible between drafts.
- **Recovery.** Decline a second request and inspect its preview and captured destination. Leave inbound delivery pending if only a prepared request exists. [Source and fixture](../test/acceptance/Sales/SalesRfqUsable.spec.js).

### SAL-08 — Apply a commercial change filed in Customer Service

- **Start.** `customerservice.agent`, `sales.approver` and `sales.change`, a Retail order with an open line, plus a picked line on another order.
- **Actions.** Have the agent propose a price change, the Sales approver decide it and the change operator preview and apply it. Reopen the source order and retained document.
- **Expected result.** The order and document agree on the approved total and the Customer Service user sees the result.
- **Recovery.** Repeat the preview on the picked line and record the conflict and remaining holds. Cross-reference CS-18. [Source and fixture](../test/acceptance/Sales/SalesChangeScenarios.spec.js).

### SAL-09 — Explain a negotiated price

- **Start.** `sales.agreement` and `sales.rep2` (Contoso Labs' representative, as in the fixture), a disposable agreement of Retail East with Contoso, two negotiated prices and a comparison product.
- **Actions.** Activate the disposable agreement, prepare a quote and inspect its price explanation. End the agreement and compare a new quote.
- **Expected result.** The new quote uses the current basis. The earlier quote retains its negotiated amount.
- **Recovery.** Cancel ending the agreement once and confirm its effective period is unchanged. [Source and fixture](../test/acceptance/Sales/SalesAgreementUsable.spec.js).

### SAL-S — Supporting inspection

Inspect the listed dialogs, hidden routes, embedded screens and custom render variants as part of their parent activity. For the shared conversation and file panels, open a permitted Sales record, follow an attachment or reply and return to that record. Compare a reader’s available controls. The [drawers and Commons plan](ui-review-drawers-commons.md) owns the shared controls.

Open View map on a permitted address, facility or asset. Check the label, available actions and return path with a mapped and an unmapped record. Keep the app entry here and use the [framework Maps review](../../../../../plans/ui-review-maps.md) for the map controls.

## 3. Screen and mount inventory

Routes below are relative to `/qapps/Sales`. Each group names its activities. A route with a different source name is a mount; its listed owner supplies the screen. A mounted subtree belongs to the same supporting inspection as its entry. Follow links visible to the named actor, including Back and an unavailable-record branch. For dialogs check the opening control, focus, validation, cancellation and return.

### Sales · SAL-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `/` | [Sales.xml](../screen/Sales.xml) | Open the default child `Home` and return to the area. |

### Accounts · SAL-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Accounts` | [Accounts.xml](../screen/Sales/Accounts.xml) | Open the default child `Accounts` and return to the area. |
| `Accounts/Accounts` | [Accounts.xml](../screen/Sales/Accounts/Accounts.xml) | Dialogs — New account, New person, Add to list (evidenced; Marketing's bulk action, shown only to a holder of MARKETING_AUDIENCE_EDIT) · Render modes — qvt, tui |
| `Accounts/ContactDetail` | [ContactDetail.xml](../screen/Sales/Accounts/ContactDetail.xml) | Dialogs — Add to an account |
| `Accounts/Contacts` | [Contacts.xml](../screen/Sales/Accounts/Contacts.xml) | Dialogs — New contact |
| `Accounts/Customer360` | [screen/Shared/Customer360.xml](../screen/Shared/Customer360.xml) | Dialogs — View map. Inherited entries include `Activities`, `Agreements`, `Contact`, `Credit`, `Files`, `FinanceDetails`, `InsightsRecord`, `Money`, `Orders`, `SalesAgreements`, `SalesContacts`, `SalesInvoices`, `SalesOrders`, `SalesOverview`, `SalesQuotes`, `ServiceActivities`, `ServiceBilling`, `ServiceCases`, `ServiceDeliveredItems`, `ServiceOrders`, `ServiceOverview`, `ServiceReturns`, `ServiceStatistics`. Inspect the available descendants in the consuming role. |
| `Accounts/MergeAccounts` | [MergeAccounts.xml](../screen/Sales/Accounts/MergeAccounts.xml) | Dialogs — Compare |
| `Accounts/MergeCompare` | [MergeCompare.xml](../screen/Sales/Accounts/MergeCompare.xml) | Inspect `MergeCompareRows`, `MergeAccountsForm`. |

### Agreements · SAL-05, SAL-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Agreements` | [Agreements.xml](../screen/Sales/Agreements.xml) | Open the default child `Agreements` and return to the area. |
| `Agreements/AgreementDetail` | [screen/Shared/AgreementDetail.xml](../screen/Shared/AgreementDetail.xml) | Dialogs — Activate, New agreement, Add item, Edit agreement, Add party, Add term, Add document, Cancel draft / End agreement, Price · Render modes — html, qvt, tui |
| `Agreements/Agreements` | [Agreements.xml](../screen/Sales/Agreements/Agreements.xml) | Dialogs — New agreement · Render modes — qvt, tui |
| `Agreements/CustomerPrices` | [CustomerPrices.xml](../screen/Sales/Agreements/CustomerPrices.xml) | Open the default child `List` and return to the area. |
| `Agreements/CustomerPrices/List` | [screen/Shared/Prices.xml](../screen/Shared/Prices.xml) | Dialogs — New sales price, New supplier price, Review bulk change, Schedule, Correct, End · Render modes — qvt, tui |
| `Agreements/PriceLists` | [PriceLists.xml](../screen/Sales/Agreements/PriceLists.xml) | Open the default child `List` and return to the area. |
| `Agreements/PriceLists/List` | [screen/Shared/PriceLists.xml](../screen/Shared/PriceLists.xml) | Dialogs — New price list · Render modes — qvt, tui |
| `Agreements/PriceLists/PriceListDetail` | [screen/Shared/PriceListDetail.xml](../screen/Shared/PriceListDetail.xml) | Dialogs — Edit, Create dated list successor, New rule, End price list · Render modes — html-print, qvt, tui |
| `Agreements/RecurringOrders` | [RecurringOrders.xml](../screen/Sales/Agreements/RecurringOrders.xml) | Dialogs — New recurring order, Edit, Make the due order now, Pause, End · Render modes — html, qvt, tui |
| `Agreements/Subscriptions` | [screen/Shared/Subscriptions.xml](../screen/Shared/Subscriptions.xml) | Dialogs — Follow up · Render modes — html, qvt, tui |

### Chatter · SAL-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Chatter` | [screen/Shared/Chatter.xml](../screen/Shared/Chatter.xml) | Render modes — html, qvt, qvue, tui · [Chatter.qvue](../screen/Shared/Chatter.qvue). Inherited entries include `ChatterTui`. Inspect the available descendants in the consuming role. |

### Home · SAL-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Home` | [Home.xml](../screen/Sales/Home.xml) | Inspect `HomeFilters`, `AssignedWork`, `MyPipeline`. |

### LocalMap · SAL-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LocalMap` | [screen/Shared/LocalMap.xml](../screen/Shared/LocalMap.xml) | Embeds [LocalMap](../../../base/tools/screen/Maps/LocalMap.xml) |

### LogNote · SAL-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LogNote` | [LogNote.xml](../screen/Sales/LogNote.xml) | Inspect `LogNoteForm`. |

### Orders · SAL-04, SAL-08

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Orders` | [Orders.xml](../screen/Sales/Orders.xml) | Open the default child `Orders` and return to the area. |
| `Orders/InvoiceDetail` | [screen/Shared/InvoiceDetail.xml](../screen/Shared/InvoiceDetail.xml) | Dialogs — Send again / Send, Edit |
| `Orders/OrderChangeDetail` | [screen/Shared/OrderChangeDetail.xml](../screen/Shared/OrderChangeDetail.xml) | Dialogs — Decide, Apply, Send confirmation, Edit, Withdraw · Render modes — html, qvt, tui |
| `Orders/OrderChanges` | [OrderChanges.xml](../screen/Sales/Orders/OrderChanges.xml) | Dialogs — New change · Render modes — html, qvt, tui |
| `Orders/OrderDetail` | [screen/Shared/OrderDetail.xml](../screen/Shared/OrderDetail.xml) | Dialogs — Send estimate for approval |
| `Orders/Orders` | [Orders.xml](../screen/Sales/Orders/Orders.xml) | Dialogs — New order · Render modes — qvt, tui |
| `Orders/QuoteSend` | [QuoteSend.xml](../screen/Sales/Orders/QuoteSend.xml) | Inspect `QuoteSendRecipients`, `QuoteSendForm`. |
| `Orders/ShipmentDetail` | [screen/Shared/ShipmentDetail.xml](../screen/Shared/ShipmentDetail.xml) | Supporting inspection. |

### Pipeline · SAL-01, SAL-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Pipeline` | [Pipeline.xml](../screen/Sales/Pipeline.xml) | Open the default child `Opportunities` and return to the area. |
| `Pipeline/Forecast` | [Forecast.xml](../screen/Sales/Pipeline/Forecast.xml) | Dialogs — Submit forecast, Allocate, Remove · Render modes — qvt, tui |
| `Pipeline/Leads` | [Leads.xml](../screen/Sales/Pipeline/Leads.xml) | Dialogs — New lead, Add to list (evidenced; Marketing's bulk action, shown only to a holder of MARKETING_AUDIENCE_EDIT), Qualify · Render modes — html, qvt, tui |
| `Pipeline/LogCall` | [LogCall.xml](../screen/Sales/Pipeline/LogCall.xml) | Inspect `LogCall`. |
| `Pipeline/Opportunities` | [Opportunities.xml](../screen/Sales/Pipeline/Opportunities.xml) | Dialogs — New opportunity, Change stage · Render modes — html, qvt, tui |
| `Pipeline/OpportunityDetail` | [OpportunityDetail.xml](../screen/Sales/Pipeline/OpportunityDetail.xml) | Dialogs — Qualify, New quote, Close, Reopen, Schedule activity, Change stage, Disqualify, Edit, Add contact, Change owner, Set team, Add · Render modes — html, qvt, tui |
| `Pipeline/OpportunityImport` | [OpportunityImport.xml](../screen/Sales/Pipeline/OpportunityImport.xml) | Open the default child `Index` and return to the area. |
| `Pipeline/OpportunityImport/Index` | [screen/Shared/DataImport.xml](../screen/Shared/DataImport.xml) | Dialogs — Column defaults, Value mappings, Formats and clearing |
| `Pipeline/WorkItemDetail` | [screen/Shared/WorkItemDetail.xml](../screen/Shared/WorkItemDetail.xml) | Dialogs — Reassign, Set due, Edit, Repeat rule / Repeat, Move to project, Add label, Add link, Create branch, Add time · Render modes — qvt, tui |

### Products · SAL-03, SAL-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Products` | [Products.xml](../screen/Sales/Products.xml) | Open the default child `Product360` and return to the area. |
| `Products/InventoryAvailability` | [screen/Shared/InventoryAvailability.xml](../screen/Shared/InventoryAvailability.xml) | Open the default child `Summary` and return to the area. Inherited entries include `Locations`, `Movements`, `Policy`, `Projection`, `Reservations`, `Summary`. Inspect the available descendants in the consuming role. |
| `Products/PriceExplain` | [screen/Shared/PriceExplain.xml](../screen/Shared/PriceExplain.xml) | Inspect `PriceContext`, `PriceResult`, `PriceTrace`. |
| `Products/Product360` | [screen/Shared/Product360.xml](../screen/Shared/Product360.xml) | Dialogs — Clone · Render modes — html, qvt, tui. Inherited entries include `Associations`, `BOM`, `Categories`, `Connections`, `Costs`, `Dimensions`, `Documents`, `Equipment`, `Features`, `History`, `Identifiers`, `InsightsRecord`, `KitComponents`, `Packaging`, `PaidAccess`, `Parties`, `Prices`, `PurchaseHistory`, `Replenishment`, `SpareParts`, `Stock`, `Summary`, `Suppliers`. Inspect the available descendants in the consuming role. |

### QuickCreate · SAL-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `QuickCreate` | [QuickCreate.xml](../screen/Sales/QuickCreate.xml) | Supporting inspection. |
| `QuickCreate/NewAccount` | [NewAccount.xml](../screen/Sales/QuickCreate/NewAccount.xml) | Supporting inspection. |
| `QuickCreate/NewActivity` | [NewActivity.xml](../screen/Sales/QuickCreate/NewActivity.xml) | Inspect `NewActivity`. |
| `QuickCreate/NewContact` | [NewContact.xml](../screen/Sales/QuickCreate/NewContact.xml) | Supporting inspection. |
| `QuickCreate/NewLead` | [NewLead.xml](../screen/Sales/QuickCreate/NewLead.xml) | Supporting inspection. |
| `QuickCreate/NewOpportunity` | [NewOpportunity.xml](../screen/Sales/QuickCreate/NewOpportunity.xml) | Supporting inspection. |
| `QuickCreate/NewQuote` | [NewQuote.xml](../screen/Sales/QuickCreate/NewQuote.xml) | Supporting inspection. |

### Quotes · SAL-03, SAL-07, SAL-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Quotes` | [Quotes.xml](../screen/Sales/Quotes.xml) | Open the default child `Quotes` and return to the area. |
| `Quotes/Approvals` | [Approvals.xml](../screen/Sales/Quotes/Approvals.xml) | Open the default child `Notifications` and return to the area. |
| `Quotes/Approvals/Notifications` | [screen/Commons/Notifications.xml](../screen/Commons/Notifications.xml) | Dialogs — Refuse · Render modes — qvt, tui |
| `Quotes/QuoteRequestDetail` | [screen/Shared/RequestDetail.xml](../screen/Shared/RequestDetail.xml) | Dialogs — Comment, Reassign, Edit, Make work item, Link work item, Assign, Set project, Resolve, Convert to project · Render modes — qvt, tui |
| `Quotes/QuoteRequests` | [QuoteRequests.xml](../screen/Sales/Quotes/QuoteRequests.xml) | Dialogs — New request · Render modes — qvt, tui |
| `Quotes/QuoteTemplateDetail` | [QuoteTemplateDetail.xml](../screen/Sales/Quotes/QuoteTemplateDetail.xml) | Dialogs — Add line, Publish, New quote, Add shipping charge, Edit template, Set aside / End, Edit · Render modes — html, qvt, tui |
| `Quotes/QuoteTemplates` | [QuoteTemplates.xml](../screen/Sales/Quotes/QuoteTemplates.xml) | Dialogs — New template · Render modes — qvt, tui |
| `Quotes/Quotes` | [Quotes.xml](../screen/Sales/Quotes/Quotes.xml) | Dialogs — New quote · Render modes — qvt, tui |

### RecordFiles · SAL-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `RecordFiles` | [screen/Shared/RecordFiles.xml](../screen/Shared/RecordFiles.xml) | Render modes — html, qvt, qvue, tui · [RecordFiles.qvue](../screen/Shared/RecordFiles.qvue). Inherited entries include `RecordFilesTui`. Inspect the available descendants in the consuming role. |

### Reports · SAL-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Reports` | [Reports.xml](../screen/Sales/Reports.xml) | Open the default child `Catalogue` and return to the area. |
| `Reports/Catalogue` | [Catalogue.xml](../screen/Sales/Reports/Catalogue.xml) | Inspect `SalesReportCatalogue`. |
| `Reports/PipelineAnalysis` | [PipelineAnalysis.xml](../screen/Sales/Reports/PipelineAnalysis.xml) | Inspect `PipelineReportOptions`, `PipelineMeasures`, `PipelineFunnelSteps`, `StageDurations`. |
| `Reports/SalesAnalysis` | [SalesAnalysis.xml](../screen/Sales/Reports/SalesAnalysis.xml) | Inspect `SalesAnalysisOptions`, `SalesAnalysisRows`. |
| `Reports/SalesSummary` | [SalesSummary.xml](../screen/Sales/Reports/SalesSummary.xml) | Dialogs — Summary Options · Render modes — html, vuet, qvt, tui · [SalesSummaryCharts.fancy](../screen/Sales/Reports/SalesSummaryCharts.fancy) · [SalesSummaryStats.fancy](../screen/Sales/Reports/SalesSummaryStats.fancy) |
| `Reports/TargetAttainment` | [TargetAttainment.xml](../screen/Sales/Reports/TargetAttainment.xml) | Inspect `TargetOptions`, `TargetResults`, `UnassignedResults`. |
| `Reports/WinLoss` | [WinLoss.xml](../screen/Sales/Reports/WinLoss.xml) | Inspect `OutcomeOptions`, `OutcomeResults`, `LossReasons`, `OutcomeDeals`. |

### SendMessage · SAL-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `SendMessage` | [SendMessage.xml](../screen/Sales/SendMessage.xml) | Inspect `SendMessageForm`. |

### Settings · SAL-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Settings` | [Settings.xml](../screen/Sales/Settings.xml) | Open the default child `Readiness` and return to the area. |
| `Settings/ApprovalPolicies` | [ApprovalPolicies.xml](../screen/Sales/Settings/ApprovalPolicies.xml) | Dialogs — New rule, Edit, End |
| `Settings/LeadSources` | [LeadSources.xml](../screen/Sales/Settings/LeadSources.xml) | Dialogs — New source, Rename, Map a source, Set |
| `Settings/Readiness` | [Readiness.xml](../screen/Sales/Settings/Readiness.xml) | Render modes — html, qvt, tui |
| `Settings/SalesDefaults` | [SalesDefaults.xml](../screen/Sales/Settings/SalesDefaults.xml) | Dialogs — Publish new defaults, Turn off / Turn on |
| `Settings/Stages` | [Stages.xml](../screen/Sales/Settings/Stages.xml) | Dialogs — New pipeline, Edit, End, Add stage, Retire |
| `Settings/Targets` | [Targets.xml](../screen/Sales/Settings/Targets.xml) | Dialogs — Add sales periods, New target, Change |
| `Settings/Teams` | [Teams.xml](../screen/Sales/Settings/Teams.xml) | Dialogs — New team, Rename, End, Add member |
| `Settings/TypesAndReasons` | [TypesAndReasons.xml](../screen/Sales/Settings/TypesAndReasons.xml) | Dialogs — Add reason, Edit |

### Forms and dialogs supplied by templates

Inspect the shared form or dialog through the listed areas and their activities above. The template owns its fields and layout.

| Source | Consuming areas |
|---|---|
| [AccountingReportParts.xml](../template/AccountingReportParts.xml) | Reports |
| [ContactRecord.xml](../template/ContactRecord.xml) | Accounts |
| [SalesAccountForms.xml](../template/SalesAccountForms.xml) | Accounts, QuickCreate |
| [SalesInvite.xml](../template/SalesInvite.xml) | Accounts |
| [SalesOpportunityForms.xml](../template/SalesOpportunityForms.xml) | Pipeline, QuickCreate |
| [SalesOrders.xml](../template/SalesOrders.xml) | Orders |
| [SalesQuoteForms.xml](../template/SalesQuoteForms.xml) | Accounts, Pipeline, QuickCreate, Quotes |

## 4. Verification and design reconciliation

The first activity uses [SalesPipelineWalk](../test/client/Sales/SalesPipelineWalk.spec.js) as a fixture and navigation reference. Related scenario sources are [SalesLeadToInvoiceWalk](../test/acceptance/Sales/SalesLeadToInvoiceWalk.spec.js), [SalesRecurrenceScenarios](../test/acceptance/Sales/SalesRecurrenceScenarios.spec.js), [SalesAccessWalk](../test/acceptance/Sales/SalesAccessWalk.spec.js). See the [suite inventory](../test/README.md) for other scenarios and the distinction between regression and acceptance.

Use the [framework review method](../../../../../docs/dev/UI-Review.md). Check the main desktop flow at 1920 × 1080 in light and dark themes. Sample keyboard, 1280 px and 390 px where an activity’s layout or controls change. Exercise custom terminal views in the terminal. Capture the measured viewport or terminal width, role, before and after states, and persisted result. For delivery, inspect the captured output. Record a missing device, provider, fixture or renderer against the affected branch.

| Design-only candidates | Disposition |
|---|---|
| Commissions, territories, quote configuration and rentals | Deferred in the [implementation record](impl-sales.md#7-later). Reconcile a subsequently mounted route when the inventory changes. |

## 5. Coverage and findings

| Activity | Current status | Result, evidence and finding |
|---|---|---|
| SAL-01 — Qualify a lead and win the opportunity | exercised | The representative dismissed qualification of Shelving for three stores and found the same lead after reload. Home showed the owner’s queue and the second representative saw a different lead list. Named pipeline checks retained the qualified record and its activity. [SAL-01-lead-cancellation](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-01-lead-cancellation.json) · [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) |
| SAL-02 — Resolve a duplicate customer | exercised | The manager compared the two Adatum records side by side, closed the preview and reloaded with both intact. The separate merge scenario confirmed the survivor retained both histories and checked account and finance visibility. [SAL-02-merge-cancel](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-02-merge-cancel.json) · [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) |
| SAL-03 — Price a quote and obtain approval | exercised | The approver refused a discounted draft with a reason; the representative could not propose it. Editing the same line created a new revision and reopened approval. The issued version retained its PDF when superseded. The PASS recipient opened the issued quote and PDF on a 390 px page, entered the PO, accepted and reopened the receipt. [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) |
| SAL-04 — Release an order and follow fulfillment | exercised | The order approver released the accepted quote’s order. Warehouse shipped it and billing raised its invoice. Downstream readers reconciled shipment and invoice quantities. On a separate four-unit order, Customer Service withdrew its proposed increase to six; the detail showed cancellation and the original line remained four. [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) |
| SAL-05 — Follow a subscription from its agreement | exercised | The Wingtip store contract and native subscription appeared together. The reader followed order 100051, returned to its filtered list, applied and cleared both Source and a customer with no matches, and had no follow-up action. The representative scheduled a Wingtip renewal follow-up. SAL-UI-001 was fixed and retested. [Browser walk](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-05-subscriptions.json) · [Source filter](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-05-filter-green.json) · [Empty customer and reset](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-05-select-customer.json) |
| SAL-06 — Explain the pipeline forecast | exercised | Retail East’s Q4 forecast showed $48,000 open at 50%, $24,000 weighted, and $5,000 won against a $50,000 target. The manager opened Kim Park’s deal and Back restored Q4; the manager’s empty October forecast and the Q4 Sales Summary also rendered. The administrator opened the matching targets and stage setup. [Forecast drill](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-06-team-drill.json) · [Period and summary](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-06-forecast.json) |
| SAL-07 — Quote two lines of an RFQ | exercised | An inbound Retail RFQ with attachment reached East’s queue. The representative quoted two of its three lines and then the remaining line in a second draft. Declining another request used the requester shown in the preview; the scenario compared the outbound mail destination. [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) |
| SAL-08 — Apply a commercial change filed in Customer Service | exercised | Customer Service proposed the price, Sales approved it, and the order-change operator applied it. A picked line returned its conflict. The shared customer-service walk independently reopened the applied proposal; see CS-18. [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) |
| SAL-09 — Explain a negotiated price | exercised | The agreement keeper dismissed End agreement and reloaded the original active period, November 1, 2026 through November 1, 2027. A separate pricing scenario ended a disposable agreement, retained the earlier negotiated quote and priced the next one at the general rate. [SAL-09-agreement-cancel](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-09-agreement-cancel.json) · [sales-commercial scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/sales-commercial-scenarios.json) |
| SAL-S — Supporting inspection | exercised | The representative uploaded a 59-byte file on the Wingtip opportunity, logged a note and followed Discuss into Chat. Back on the opportunity the note was still present. The reader saw the attachment with no upload action. The representative opened both a mapped and an unmapped Wingtip address. Download returned the exact bytes, and dismissing each map returned to the original contact. [File and reader check](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/SAL-S-files.json) · [Address dialogs](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/SAL-S-map-dialogs.json) · [Conversation and return](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/SAL-S-conversation.json) |

**SAL-UI-001 · P1 · fixed and verified.** Under Sales → Agreements → Subscriptions, the reader chose Orders with no store, but Find Options offered only Close and Clear Parameters. Closing left both rows visible. The Sales list now declares the Find submit. The reader applied the source, reloaded to one native subscription, and cleared it to restore both records. The SalesRecurrence regression checks the rendered control. [Before](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-05-filter-red.json) · [After](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/SAL-05-filter-green.json)

**December 5, R8 links follow-up.** WinLoss', PipelineAnalysis' and SalesAnalysis' Print are links to the report's own print view with its options (084e904e; SalesReports checks PipelineAnalysis'); ContactDetail's record base and Customer360's New contact come from the resolver (d8463623); the account's palette link names SalesOverview (ccb7605c, SalesAccounts). The services' /qapps record, palette and Today URLs stay: they are read outside a render. The December 5 release retest below opens all three print destinations.

## 6. Batch record

December 4, 2026 — Source inventory and activity preparation only. For each live batch record its date, revision, actors, activity IDs, evidence location, findings, and any blocked or partial continuations.

### December 4 live batch

The customer-operations review used mr-boss `e8a8f1d9`, framework `5ecb33cae` and the disposable server on port 8191 with captured mail. The SalesPipelineWalk regression walk passed in headless Chrome at 1280 × 1000 as sales.rep. The [run summary](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/golden.log) and [named walk result](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/golden/TEST-mr-boss.client.SalesPipelineWalk.xml) identify the observed path. Other modes and recovery branches remain open where the activity ledger names them.

Role-specific Chrome sessions used the same disposable database. Each linked browser record gives its login, route, viewport and observed steps. Names and values are demo data. A worklist or configuration screen viewed without performing the activity is marked inspected. Material evidence is at 1920 × 1080 unless the record says otherwise.

The real terminal client opened [Forecast and Sales Summary at 120 × 40](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/SAL-06-terminal.txt). The captures show the controls and renderer text at that width. The remaining terminal interactions are open.

[Customer operations evidence index](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/manifest.md).

## Branch continuation · December 4, 2026

The return and withdrawal checks used separate disposable orders. The PASS customer view used the issued quote and public receipt fixture. The subscription regression and browser captures are linked under SAL-UI-001. [Named checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json)

[Continuation evidence and review conditions](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/README.md).

## Release retest · December 5, 2026

**SAL-UI-002 (P2), fixed and verified December 5.** Before the fix, the sales manager opened Reports → Win/loss with no dates. The filters rendered, but the report displayed “period date … is not yyyy-MM-dd or epoch millis” and offered no Print. Entering an explicit reporting period recovered both the report and its printable view. The default-quarter branch now passes epoch milliseconds to getPeriodRange. The sales manager reopened the report with empty dates and printed the same 1 Oct–31 Dec 2026 quarter. SalesPipelineReports checks both boundaries. [Default period error](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/commercial/SAL-UI-002.json) · [Explicit period and print](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/commercial/SAL-winloss.json). [Default report and printed quarter](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/commercial/SAL-UI-002.json).

**R8 print and account links.** Pipeline analysis, Sales analysis and the dated Win/loss report each opened its own printable HTML document. Its originating options remained in the print URL. From Wingtip’s Sales overview, New contact opened the scoped Sales contacts screen. Dana’s related account links opened their Sales overviews. SalesAccounts also verified the palette result points to Wingtip’s Sales overview. [Pipeline print](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/commercial/SAL-pipeline.json) · [Sales analysis print](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/commercial/SAL-analysis.json) · [New contact](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/commercial/SAL-contacts.json) · [Related accounts](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/commercial/SAL-contact-detail.json).

## Activity branch audit · December 5, 2026

All nine numbered Sales activities have linked primary and follow-up receipts. SAL-S now has direct coverage of the opportunity attachment, conversation, address and reader branches. SAL-UI-002’s default-quarter and print verification is recorded above.

[Individual scenario and regression results](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/current-feature-results.json).
