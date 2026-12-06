# IronStone BOSS — UI review: Insights

Prepare the first live review of Insights from its [app root](../screen/Insights.xml) at `/qapps/Insights`. The inventory and activities were checked against mr-boss `320ea2e8` on December 4, 2026. The December 4 live outcomes are in §5.

## 1. Scope and setup

Reports can drill to [Accounting](ui-review-accounting.md), [Sales](ui-review-sales.md) and other source apps. Under Insights/Records each shared record exposes its read-only Insights view (Employee360 its Overview alone). Follow the owning-app link to continue a permitted operational task.

Use the [design](design-insights.md) for intent and the [implementation record](impl-insights.md) for ownership. Prepare separate disposable records for activities that change state. Start from [42Users](../data/demo/42Users.xml). Check the [browser walk](../test/client/Insights/InsightsDashboardsWalk.spec.js) and [client suite fixtures](../test/client/suite.js) for the first activity. Record the actual login, organization, record and date before starting.

## 2. Activities

Start with **INS-01** using the client fixture above. Prepare fresh records for the recovery branches. Record the current result in §5.

### INS-01 — Copy and edit a dashboard

- **Start.** `insights.author`, Management board and library panel INS_WALK_PANEL from the client fixture.
- **Actions.** Open the board, make a uniquely named copy, add the library panel, save, leave and reopen the copy under Insights.
- **Expected result.** The copy retains the panel and the original keeps its original layout. The editor returns to Insights.
- **Recovery.** Cancel an edit and compare `insights.reader` on the same board. The framework owns the embedded Definition editor.

### INS-02 — Build a report and explain a result

- **Start.** `insights.author` and `insights.reader`, a permitted dataset containing a known source record.
- **Actions.** Choose the dataset and fields, apply one filter, save the report and drill to a source row. Follow the permitted owning-app link and return to the selected report.
- **Expected result.** The read-only record under Insights agrees with the report. Editing and owner-specific tabs belong to the source app.
- **Recovery.** Filter to zero rows and compare a reader without the dataset grant. Check that hidden measures also stay out of the export.

### INS-03 — Schedule a report and inspect delivery

- **Start.** `insights.distributor` with a saved report, permitted recipients and a local capture destination; add a disposable CalcGrid document with its profile grant.
- **Actions.** Preview and schedule a run. Compare the selected report or CalcGrid document, profile, period and recipients with the recorded run and captured output.
- **Expected result.** The run identifies its content and delivery outcome; opening CalcGrid retains the intended document and permitted profile.
- **Recovery.** With a recipient or profile unavailable, check the explanation. Record a pending delivery branch if the scheduler or capture is unavailable.

### INS-04 — Trace an alert to its metric

- **Start.** `insights.steward` and a recipient, a rule with a known threshold and a permitted dataset.
- **Actions.** Open the rule, inspect the threshold, follow an alert to its source and open Data readiness for the dataset.
- **Expected result.** Rule, time window, measure and recipient explain why the alert was raised.
- **Recovery.** Use a missing or stale input, then inspect an acknowledged alert without producing a duplicate notification.

### INS-05 — Present an approved view

- **Start.** `insights.flow` and a display reader, a permitted flow map, dashboard and playlist.
- **Actions.** Open a step’s process story (its Knowledge procedure, readable only by a user its page admits) and the step’s target, return to the flow, then open the playlist in Wall display.
- **Expected result.** Selected steps, panel order and return navigation are consistent and the display exposes only its permitted content.
- **Recovery.** Check a missing step target and an unavailable panel; verify the remaining playlist can still be read.

### INS-06 — Admit a dataset with the correct scope

- **Start.** `insights.steward` and `insights.reader`, the sales and inventory datasets awaiting review and an inventory index with known readiness.
- **Actions.** Inspect the dataset’s fields and organization filter, check index readiness, admit an eligible dataset and open it as the reader.
- **Expected result.** The admitted dataset is discoverable with its scoped fields and the steward can explain the displayed index lag.
- **Recovery.** Use the unbuilt-index fixture first. Confirm the reason is visible and the dataset stays pending until ready. [Source and fixture](../test/acceptance/Insights/InsightsDatasetsUsable.spec.js).

### INS-07 — Recover one failed digest delivery

- **Start.** `insights.distributor` with two synthetic Retail recipients and one failed local delivery.
- **Actions.** Schedule a weekly digest, inspect both delivery records, correct the failed destination and retry only that recipient. Compare the captured outputs.
- **Expected result.** Each recipient sees their own result. The first successful delivery remains single.
- **Recovery.** Use an out-of-scope recipient and verify the reason. Follow the paused schedule’s handoff to a second permitted distributor. [Source and fixture](../test/acceptance/Insights/InsightsDeliveryUsable.spec.js).

### INS-S — Supporting inspection

Inspect the listed dialogs, hidden routes, embedded screens and custom render variants as part of their parent activity. For the shared conversation and file panels, which no Insights screen shows but ProcessStory’s Knowledge pages, open a process story as a Commons user, follow an attachment or reply and return; check that a user without Commons is refused the panels. Compare a reader’s available controls. The [drawers and Commons plan](ui-review-drawers-commons.md) owns the shared controls.

## 3. Screen and mount inventory

Routes below are relative to `/qapps/Insights`. Each group names its activities. A route with a different source name is a mount; its listed owner supplies the screen. A mounted subtree belongs to the same supporting inspection as its entry. Follow links visible to the named actor, including Back and an unavailable-record branch. For dialogs check the opening control, focus, validation, cancellation and return.

### Insights · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `/` | [Insights.xml](../screen/Insights.xml) | Open the default child `Home` and return to the area. |

### AddToDashboard · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `AddToDashboard` | [AddToDashboard.xml](../screen/Insights/AddToDashboard.xml) | Inspect `AddPanelForm`. |

### Alerts · INS-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Alerts` | [Alerts.xml](../screen/Insights/Alerts.xml) | Open the default child `Rules` and return to the area. |
| `Alerts/AlertDetail` | [AlertDetail.xml](../screen/Insights/Alerts/AlertDetail.xml) | Embeds [AlertRule](../../../base/tools/screen/Dashboards/AlertRule.xml) |
| `Alerts/Rules` | [Rules.xml](../screen/Insights/Alerts/Rules.xml) | Embeds [Alerts](../../../base/tools/screen/Dashboards/Alerts.xml) |

### CalcGrid · INS-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `CalcGrid` | [tools/screen/Dashboards/CalcGrid.xml](../../../base/tools/screen/Dashboards/CalcGrid.xml) | Render modes — qvue, tui · [CalcGrid.qvue](../../../base/tools/screen/Dashboards/CalcGrid.qvue) |

### Chatter · INS-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Chatter` | [screen/Shared/Chatter.xml](../screen/Shared/Chatter.xml) | Render modes — html, qvt, qvue, tui · [Chatter.qvue](../screen/Shared/Chatter.qvue). Inherited entries include `ChatterTui`. Inspect the available descendants in the consuming role. |

### Dashboard · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Dashboard` | [Dashboard.xml](../screen/Insights/Dashboard.xml) | Dialogs — Meaning · Embeds [Dashboard](../../../base/tools/screen/Dashboards/Dashboard.xml) |

### DashboardEditor · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `DashboardEditor` | [DashboardEditor.xml](../screen/Insights/DashboardEditor.xml) | Embeds [Definition](../../../base/tools/screen/Dashboards/Definition.xml) |

### Dashboards · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Dashboards` | [Dashboards.xml](../screen/Insights/Dashboards.xml) | Embeds [Home](../../../base/tools/screen/Dashboards/Home.xml) |

### Drill · INS-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Drill` | [Drill.xml](../screen/Insights/Drill.xml) | Inspect `Breakdown`. |

### Flows · INS-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Flows` | [Flows.xml](../screen/Insights/Flows.xml) | Open the default child `FlowMap` and return to the area. |
| `Flows/FlowMap` | [FlowMap.xml](../screen/Insights/Flows/FlowMap.xml) | Dialogs — Copy for an organization |
| `Flows/FlowMapEditor` | [FlowMapEditor.xml](../screen/Insights/Flows/FlowMapEditor.xml) | Dialogs — Add lane, Edit, Add step, Edit ‹step title› |
| `Flows/FlowMaps` | [FlowMaps.xml](../screen/Insights/Flows/FlowMaps.xml) | Dialogs — Copy · Render modes — html, qvt, tui |
| `Flows/ProcessStory` | [ProcessStory.xml](../screen/Insights/Flows/ProcessStory.xml) | Open the default child `Knowledge` and return to the area. |
| `Flows/ProcessStory/Knowledge` | [screen/Commons/Knowledge.xml](../screen/Commons/Knowledge.xml) | Render modes — qvue, tui · [Knowledge.qvue](../screen/Commons/Knowledge.qvue). Inherited entries include `Review`, `SpaceDetail`, `Spaces`. Inspect the available descendants in the consuming role. |
| `Flows/ProcessStory/KnowledgeTui` | [screen/Commons/KnowledgeTui.xml](../screen/Commons/KnowledgeTui.xml) | Inspect `KnowledgeTuiSetupForm`, `KnowledgeTuiLinkedPages`, `KnowledgeTuiSpaces`, `KnowledgeTuiChildren`. |

### Home · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Home` | [Home.xml](../screen/Insights/Home.xml) | Dialogs — Arrange |

### ManagementDigest · INS-03, INS-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `ManagementDigest` | [ManagementDigest.xml](../screen/Insights/ManagementDigest.xml) | Dialogs — New digest, Edit |

### PanelDetail · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `PanelDetail` | [PanelDetail.xml](../screen/Insights/PanelDetail.xml) | Dialogs — Target · Embeds [Definition](../../../base/tools/screen/Dashboards/Definition.xml) |

### Panels · INS-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Panels` | [tools/screen/Dashboards/Panels.xml](../../../base/tools/screen/Dashboards/Panels.xml) | Embeds [Home](../../../base/tools/screen/Dashboards/Home.xml) |

### Playlists · INS-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Playlists` | [Playlists.xml](../screen/Insights/Playlists.xml) | Embeds [Playlist](../../../base/tools/screen/Dashboards/Playlist.xml) |

### RecordFiles · INS-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `RecordFiles` | [screen/Shared/RecordFiles.xml](../screen/Shared/RecordFiles.xml) | Render modes — html, qvt, qvue, tui · [RecordFiles.qvue](../screen/Shared/RecordFiles.qvue). Inherited entries include `RecordFilesTui`. Inspect the available descendants in the consuming role. |

### Records · INS-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Records` | [Records.xml](../screen/Insights/Records.xml) | Open the default child `OrderDetail` and return to the area. |
| `Records/Customer360` | [screen/Shared/Customer360.xml](../screen/Shared/Customer360.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/Employee360` | [screen/Shared/Employee360.xml](../screen/Shared/Employee360.xml) | Read-only Overview, with the return to the report. Compare the record link with People. |
| `Records/EquipmentDetail` | [screen/Shared/EquipmentDetail.xml](../screen/Shared/EquipmentDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/FacilityDetail` | [screen/Shared/FacilityDetail.xml](../screen/Shared/FacilityDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/InvoiceDetail` | [screen/Shared/InvoiceDetail.xml](../screen/Shared/InvoiceDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/OrderDetail` | [screen/Shared/OrderDetail.xml](../screen/Shared/OrderDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/Product360` | [screen/Shared/Product360.xml](../screen/Shared/Product360.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/RequestDetail` | [screen/Shared/RequestDetail.xml](../screen/Shared/RequestDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/ShipmentDetail` | [screen/Shared/ShipmentDetail.xml](../screen/Shared/ShipmentDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/Supplier360` | [screen/Shared/Supplier360.xml](../screen/Shared/Supplier360.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |
| `Records/WorkItemDetail` | [screen/Shared/WorkItemDetail.xml](../screen/Shared/WorkItemDetail.xml) | Read-only InsightsRecord view. Compare the record link with the owning app. |

### ReportBuilder · INS-02, INS-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `ReportBuilder` | [ReportBuilder.xml](../screen/Insights/ReportBuilder.xml) | Open the default child `Explore` and return to the area. |
| `ReportBuilder/Analysis` | [Analysis.xml](../screen/Insights/ReportBuilder/Analysis.xml) | Supporting inspection. |
| `ReportBuilder/DatasetDetail` | [DatasetDetail.xml](../screen/Insights/ReportBuilder/DatasetDetail.xml) | Embeds [DatasetDetail](../../../base/tools/screen/Dashboards/DatasetDetail.xml) |
| `ReportBuilder/DatasetFields` | [DatasetFields.xml](../screen/Insights/ReportBuilder/DatasetFields.xml) | Embeds [DatasetFields](../../../base/tools/screen/Dashboards/DatasetFields.xml) |
| `ReportBuilder/DatasetView` | [DatasetView.xml](../screen/Insights/ReportBuilder/DatasetView.xml) | Embeds [DatasetView](../../../base/tools/screen/Dashboards/DatasetView.xml) |
| `ReportBuilder/Datasets` | [Datasets.xml](../screen/Insights/ReportBuilder/Datasets.xml) | Embeds [Datasets](../../../base/tools/screen/Dashboards/Datasets.xml) |
| `ReportBuilder/Explore` | [tools/screen/Dashboards/Explore.xml](../../../base/tools/screen/Dashboards/Explore.xml) | Dialogs — Save search / add to dashboard, Full message, Exception, View document · Render modes — html, html-print, text, qvt, tui |
| `ReportBuilder/Split` | [tools/screen/Dashboards/Split.xml](../../../base/tools/screen/Dashboards/Split.xml) | Inspect `CompareOptions`. |

### Reports · INS-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Reports` | [Reports.xml](../screen/Insights/Reports.xml) | Inspect `ReportFind`, `ReportContext`, `ReportCatalog`. |

### SavedReports · INS-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `SavedReports` | [SavedReports.xml](../screen/Insights/SavedReports.xml) | Dialogs — Save as |

### ScheduledReports · INS-03, INS-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `ScheduledReports` | [ScheduledReports.xml](../screen/Insights/ScheduledReports.xml) | Open the default child `Schedules` and return to the area. |
| `ScheduledReports/ReportDelivery` | [tools/screen/Dashboards/ReportDelivery.xml](../../../base/tools/screen/Dashboards/ReportDelivery.xml) | Dialogs — Retry, Reconcile · Render modes — html, qvt, tui |
| `ScheduledReports/ScheduledReportDetail` | [tools/screen/Dashboards/ScheduledReportDetail.xml](../../../base/tools/screen/Dashboards/ScheduledReportDetail.xml) | Dialogs — Change recipients · Render modes — html, qvt, tui |
| `ScheduledReports/Schedules` | [tools/screen/Dashboards/Schedules.xml](../../../base/tools/screen/Dashboards/Schedules.xml) | Dialogs — New schedule, Pause · Render modes — html, qvt, tui |

### Settings · INS-04, INS-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Settings` | [Settings.xml](../screen/Insights/Settings.xml) | Open the default child `AnalyticsSettings` and return to the area. |
| `Settings/AnalyticsSettings` | [AnalyticsSettings.xml](../screen/Insights/Settings/AnalyticsSettings.xml) | Render modes — html, qvt, tui |
| `Settings/DataReadiness` | [DataReadiness.xml](../screen/Insights/Settings/DataReadiness.xml) | Dialogs — Request refresh · Render modes — html, qvt, tui |

### WallDisplay · INS-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `WallDisplay` | [WallDisplay.xml](../screen/Insights/WallDisplay.xml) | Embeds [WallDisplay](../../../base/tools/screen/Dashboards/WallDisplay.xml) |

## 4. Verification and design reconciliation

The first activity uses [InsightsDashboardsWalk](../test/client/Insights/InsightsDashboardsWalk.spec.js) as a fixture and navigation reference. Related scenario sources are [InsightsDrillUsable](../test/acceptance/Insights/InsightsDrillUsable.spec.js), [InsightsDeliveryUsable](../test/acceptance/Insights/InsightsDeliveryUsable.spec.js), [InsightsReviewWalk](../test/acceptance/Insights/InsightsReviewWalk.spec.js). See the [suite inventory](../test/README.md) for other scenarios and the distinction between regression and acceptance.

Use the [framework review method](../../../../../docs/dev/UI-Review.md). Check the main desktop flow at 1920 × 1080 in light and dark themes. Sample keyboard, 1280 px and 390 px where an activity’s layout or controls change. Exercise custom terminal views in the terminal. Capture the measured viewport or terminal width, role, before and after states, and persisted result. For delivery, inspect the captured output. Record a missing device, provider, fixture or renderer against the affected branch.

| Design-only candidates | Disposition |
|---|---|
| CashForecast, public dashboard links and cross-dataset joins | Deferred in the [implementation record](impl-insights.md#7-later). Reconcile a subsequently mounted route when the inventory changes. |

## 5. Coverage and findings

| Activity | Current status | Result, evidence and finding |
|---|---|---|
| INS-01 — Copy and edit a dashboard | exercised | The author changed the dashboard title without saving, left the editor, and reloaded the original title. A separate browser scenario saved and shared a copy and checked the original and its unavailable panel. [INS-01-discard-edit](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/INS-01-discard-edit.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) |
| INS-02 — Build a report and explain a result | exercised | The combined Insights reader and Customer Service manager drilled a Retail orders bar, opened the same order in Customer Service and returned to the original orders panel. A filter for an absent order gave count 0. The other-app reader’s export was refused and disclosed neither the order ID nor grand total. The authorized export contained the author’s scoped rows. [insights scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/insights-scenarios.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) |
| INS-03 — Schedule a report and inspect delivery | exercised | The Sales profile restricted the saved CalcGrid workbook to the author’s Retail rows and denied an ungranted reader. With the disposable schedule due, the dispatch rendered one XLSX, captured its delivery and checked its order contents. A second evaluation of the same cron occurrence was ineligible. [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) · [Regression results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/supporting-regressions.json) |
| INS-04 — Trace an alert to its metric | exercised | The recipient followed their firing notification to the rule, its measured value and their own delivery. The steward found the service-breach source under Data readiness. The rule offered no direct link to that dataset. A stale source moved the rule to Error; repeated evaluation suppressed duplicate alerts. INS-UI-002 records the extra navigation. [insights scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/insights-scenarios.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) · [INS-04-source](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/INS-04-source.json) |
| INS-05 — Present an approved view | exercised | The editor linked a readable Knowledge story, checked an unavailable target under a narrower role, and followed the Commerce step to its orders. The wall registration and revocation scenario enforced the display’s organization. The browser player advanced through two dashboards with an unavailable panel. [insights scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/insights-scenarios.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) |
| INS-06 — Admit a dataset with the correct scope | exercised | Admission refused the unbuilt inventory index; the steward rebuilt and admitted it. The Sales dashboard returned only Retail orders to the Retail reader and only Services orders to the Services reader. The author’s export matched their visible rows. [insights scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/insights-scenarios.json) |
| INS-07 — Recover one failed digest delivery | exercised | The schedule refused the out-of-scope Services recipient with a reason. Disabling its distributor paused it; an authorized second distributor took it over and resumed delivery. The selective retry preserved the successful recipient’s delivery. [insights scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/insights-scenarios.json) |
| INS-S — Supporting inspection | exercised / fixed | The linked Knowledge story, attachment, read-only controls, return to the selected step and separate no-Commons reader were exercised. INS-UI-003 was rechecked with Commons access granted, removed and restored. [Story attachment and return](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/INS-story.json) |

**INS-UI-001 — P2, fixed in the framework and verified December 5.** On December 4 a missing sender left one recipient displayed as Not known with a Reconcile action. Framework commits `7f1ccdcf4` and `997966ef5` record the transport refusal separately for each recipient. See the release retest below. [Run receipt](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/insights/group-outcomes.json) · [Local relay comparison](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/insights/smtp-capture.json).

**December 5, R8 links follow-up.** FlowMap's Print is a link to "." with the map, organization, counts and step in
html-print in a new window, not a literal /apps URL (bf953beb); InsightsFlowMaps checks it on FlowMap's one render.
Left: a step's Open link, the target URL FlowMaps.js builds, the report email's dashboard link
(template/InsightsReportEmail.xml, an absolute address in mail), and the Insights services' /qapps palette, record and
card URLs. The December 5 retest followed the map print and a customer record owner link.

## 6. Batch record

December 4, 2026 — Source inventory and activity preparation only. For each live batch record its date, revision, actors, activity IDs, evidence location, findings, and any blocked or partial continuations.

## Live review · December 4, 2026

Framework `5ecb33cae`, mr-boss `e8a8f1d9`, Mantle `8bf3624c`. A fresh disposable demo database was loaded with local email capture. The review used named roles in Chromium at 1920 × 1080 unless a different size is stated. [Run receipts](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/INS.md).

[Report, schedule, alert, playlist and digest evidence](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/insights/README.md).

## Branch continuation · December 4, 2026

**INS-UI-002 · P2 · fixed December 5 (70763f3e, ca01377a); verified in Material and InsightsAlerts.** Recorded at first under INS-UI-001, which names the scheduled-report defect. The Retail recipient’s notification opened the firing alert. The rule named the service-breach source and showed the measured value, but had no link to open the dataset or its readiness entry. The steward could reach the source separately through Settings → Data readiness. AlertDetail now names a saved rule’s dataset below the rule and, for an Insights reader, links to its Data readiness entry, where the steward’s dataset link is. [Recipient and steward checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/INS-04-source.json)

[Continuation evidence and review conditions](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/README.md).

## Release retest · December 5, 2026

**INS-UI-001 (P2), verified.** An actual group send with the From address unset produced two failed recipient records, each with reason `not-sent`. The schedule owner opened the occurrence and saw “0 sent, 2 failed,” the reason beside each name, and Retry in the selection menu. Retrying one recipient while the sender remained unset reported zero sent and kept both failures visible. The framework ReportAudience regression also passed the successful individual retry and uncertain-delivery cases. [Persisted outcomes](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/INS-001-outcomes.json) · [Rendered recipients](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/INS-001.json) · [Retry](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/INS-001-retry.json)

**INS-UI-002 (P2), verified.** From a saved, evaluated service-breach rule, the distributor followed Data readiness directly to the matching source. Flow map Print opened a separate printable document containing the selected map. John Doe also followed Open in Customer Service from the Insights customer record for JoeDist and reached Joe & Joe's Distributing on ServiceOverview. [Alert and map](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/INS-follow.json) · [Customer handoff](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/INS-record-owner.json)

## December 5 supporting-branch review

The seven numbered activities already have live outcomes. The flow editor copied the Customer flow for Retail and linked its approval step to **Returns policy**. In a separate Chromium session an editor added a text attachment. The scoped service manager followed **Read procedure**, downloaded the exact contents, saw no **Add files** action and used **Back to** to return to the same map and step. On the standard Customer flow, **Open Store orders** loaded Commerce with the Placed filter, and browser Back restored the approval step. [Story, download and return](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/INS-story.json) · [Flow step to Commerce](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/INS-flow-target.json)

**INS-UI-003 · P3 · fixed and verified.** The Chatter, Files and linked Knowledge page now return HTTP 403 for an Insights reader without Commons access. On the shared fixture the reader could open the customer flow throughout. All three requests returned the expected policy record with HTTP 200 before access was removed and after it was restored. While access was removed, each returned its permission message and withheld the policy. [Original HTTP 500 responses](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/coordinator/INS-no-commons.json) · [Access and restoration recheck](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-eleven/coordinator/ins-after.json)

## Fix review · December 5, 2026

A review of the December 5 fix commits against the application practices, the testing skill and the UI review method (fix a shared cause in its owning layer) left these follow-ups. The fix commits each finding names are the original corrections; the follow-ups do not change the behavior verified above unless the entry says so.

- **INS-UI-003** fixed in mr-boss `ad4eb03a`. The regression checks the refusal's text: a test render answers no status for a render that raised an error, so the 403 is the framework's mapping of the `unauthorized` error mark, covered by its own tests, and was verified live above.
