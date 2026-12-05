# IronStone BOSS — Documentation

Dec 5, 2026

The plan of record for BOSS's user documentation: the help shown on the screens, and the documents behind it. What is
done, the conventions a document follows, the status of each app, and what comes next.

Sections: [1 done](#1-what-is-done) · [2 conventions](#2-conventions) · [3 status by app](#3-status-by-app) ·
[4 this pass](#4-this-pass-dec-2026) · [5 open](#5-found-while-writing-still-open) · [6 next documents](#6-next-documents)

---

## 1. What is done

**The mechanism.** A `moqui.screen.ScreenDocument` row (screenLocation, docIndex, docTitle, docLocation) attaches a
document to a screen. The menu data lists, for every level of the screen path, that level's documents with the path of
the screen that sends them; the /qapps header's help button and the terminal's F1 list them all (a title once), and each
opens in a dialog from its own screen's `screenDoc` transition, rendered by its file's renderer (`.md` as markdown). So a
document on a screen shows on its subscreens too: one on a detail screen covers each of its tabs, one on an area covers
the area. (mr-moqui `docs/ui/Qvt-Client.md`, "The documentation".)

**Mantle's references** (`mr-mantle/docs/screen/`): order statuses, order roles and parts, invoice statuses, payment
statuses, shipment statuses, GL account classes. Both Marble ERP (`mr-marble/data/SimpleScreensSetupData.xml`) and BOSS
attach them; they were Marble's `document/` folder, moved to Mantle so BOSS, which does not depend on Marble, can use
them. Their README says how a screen document is written.

**BOSS's first pass** (`docs/screen/`, rows in `data/BossScreenDocumentData.xml`):

- Mantle's references on the shared order, invoice and shipment details (`Shared/OrderDetail.xml`, `InvoiceDetail.xml`,
  `ShipmentDetail.xml`) and the lists that show those records.
- Accounting (12): overview, setup, bills and holds, invoice matching, payment runs, collections and credit, bank
  reconciliation, period close, fixed assets, budgets, inventory valuation, currencies.
- Warehouse (12): overview, receiving, putaway, counts, picking, packing, shipping and labels, inspection, returns,
  transfers and stock requests, stock policies, adjustments.
- Manufacturing's prints and exports; Products' import.

They were written from the user-facing parts of the `docs/*Implementation.md` notes, which keep their developer content
and point to them, and from the screens' own labels.

**docs/ as Knowledge.** Each component's `docs/` folder is a Knowledge folder space in its seed data (`DOCS_BOSS`,
`DOCS_MANTLE`, `DOCS_MARBLE`, `DOCS_PASS`, `DOCS_L10N`), with the folder's README.md as its home page, so the screen
help can also be read as a whole. On a production instance no one changes these spaces: their files are the installed
software's. mr-moqui's own `docs/` is `DOCS_MOQUI`, demo data like the plan spaces.

**Disagreements found.** Writing the first pass from the notes and checking them against the screens found the places
where they disagree; [§4](#4-this-pass-dec-2026) settles them.

## 2. Conventions

**Who it is for.** The person using the screen: what a status, role or field means, the usual flow, what each action
does and when it is refused, and who may do what, by role in words. Not entity, service, permission or file names, nor
demo data. One screen-sized topic a document; 30 to 90 lines.

**What it says.** What is built, not what is designed: the screen wins over the notes, and the impl files' "not built"
notes say what to leave out. Status words are the screens' own, from Mantle's status labels
([§4](#4-this-pass-dec-2026)), the same in the chip, the filter, the board and the history.

**Format.** Markdown starting with an `##` title, then `###` sections. No relative links, images or Mermaid diagrams:
the dialog shows the document's HTML with no base address, and draws no diagrams. An absolute link to a screen
(`/qapps/Accounting/PeriodClose/Periods`) is fine, sparingly. Plain, factual sentences; lines wrapped at about 120.

**Files.** `docs/screen/<app>/<Topic>.md`, hyphenated names; `docs/screen/README.md` lists them by app. Mantle's
references stay in mr-mantle; the documents of basic-comms screens are basic-comms'.

**Rows.** In the seed data of the component that owns the screen (`data/BossScreenDocumentData.xml` here), grouped by app:

- docIndex 100s for Mantle's references, 200s for the app's own; a screen lists them in that order. docTitle always.
- On the highest screen whose subscreens all need it: an area or detail screen covers its tabs. Lower when the parent
  holds unrelated screens.
- On the `.xml` screen, never its `.qvue` or `*Tui.xml`; on BOSS's wrapper, never on a tools screen it mounts.
- A row on a shared or mounted screen shows in every app that mounts it, so its document is neutral: `Shared/*`, and
  notably `Commons/Notifications.xml` (every app's Approvals), `Commons/Knowledge.xml` (Projects' Docs tab), the Projects
  time screens (People › Time & leave), and basic-comms screens (also at `/qapps/BasicComms`).
- No row on `Shared/RequestDetail.xml`: six of its eleven mounts replace its page with their own. Rows go on each app's
  mount parent (`CustomerService/Cases.xml`, `Purchasing/Requests.xml`, `Maintenance/Requests.xml`, ...).

**Writing one.** Sources: `plan/design-<app>.md` (what each screen is for), `plan/impl-<app>.md` (what was built and
what was not), the scripted tasks of `plan/ui-review-<app>.md` (steps a user takes), the Assist skills in `skill/`, and
mr-moqui's `docs/` for the framework's features (Comms, chat, calls, vaults, wiki, sync, monitoring). Then the screen
itself: its labels, actions and disable messages.

**Checks.** A fresh reviewer reads each batch against the screens. `test/Shared/ScreenDocuments.spec.js` checks the
mechanism and that every row names a screen and a document that exist. A browser look at the help on one screen per app.

## 3. Status by app

Every app now has help on its main screens (177 rows in `data/BossScreenDocumentData.xml`, 9 in basic-comms'):

| App | Documents |
|---|---|
| Accounting | Overview, setup, bills and holds, invoice matching, payment runs, collections and credit, bank reconciliation, period close, fixed assets, budgets, inventory valuation, currencies |
| Warehouse | Overview, receiving, putaway, counts, picking, packing, shipping and labels, inspection, returns, transfers and stock requests, stock policies, adjustments |
| Manufacturing | Prints and exports, work order statuses |
| Products | Import |
| Commons | Overview, notifications and approvals (on every app's Approvals), tasks, calendar and events, contacts, files and drives, vault |
| Comms | basic-comms: overview, Inbox, mail accounts, chat, calls; BOSS: Comms in BOSS (on the app root), consent |
| Admin | Overview, users and invitations, offboarding, groups and access |
| Insights | Overview, dashboards, report builder, scheduled reports and the digest |
| Projects | Overview, projects, work items, time and timesheets (also under People) |
| People | Overview, self-service, hiring and employment changes, leave, expenses, payroll (preview mode) |
| Sales | Overview, leads and opportunities, quotes and RFQs, approvals, orders and changes |
| Marketing | Overview, campaigns, sends, audiences and consent |
| Customer Service | Overview, working a case, case statuses and service clocks, returns |
| Commerce | Overview, store setup, checkout settings, orders and carts |
| Purchasing | Overview, purchase orders, approvals and budgets, purchase requests, RFQs and award |
| Maintenance | Overview, work orders, doing the work, requests |

Each document was written from the plans and the screens, then read against the screens and services by a second
reader, who corrected it to what the code does.

## 4. This pass (Dec 2026)

**Framework.** A form-list board's `column-labels` and a status bar's `labels` (mr-moqui `docs/ui/Qvt-Client.md`):
a map from status to the app's word, so boards and status bars say what the rest of the app says.

**Status words (mr-mantle `service/mantle/other/StatusLabels.js`).** One word for each state of a record by kind and
direction, used by the services that send a status text, the filters (`statusOptions`), boards and status bars, so
chip, history, board, bar and filter agree in every app. Kinds: sales quote (Declined or Withdrawn as it ended), sales
and purchase order (In revision for a change hold; no "by Customer" or "by Vendor"), supplier quote, sales and purchase
RFQ, purchase request (Approved, Refused), production run (Draft, Released, Running, On hold, ...) and operation
(Ready, Running, Paused, Blocked, Done, Not started; Ready only while the run runs and its predecessors have started),
support case (the workflow's agent labels, the same in Commons, Projects and Insights as in Customer Service), and
return (Requested, Authorized, Shipped, Received, Completed, Manual response, Cancelled). Maintenance, timesheets,
People's requests and expenses, Marketing, Commerce and Projects' health were made consistent within each app.

**Settled while doing it.** Stale notes and designs corrected (Bills' queues, fixed assets' roles, Costing policies,
receipts' owner, carriers and box types, packing, facility scope); finance approvers see the credit they set; picking
backorders counted on Warehouse Home with a Short of stock list; Insights readers get sales items without costs and
margins (impl-insights F158); a Customer Service agent changes only their own or unassigned cases on every path, a
manager any (Mantle's update, transition and tags; Commons and Projects reassign through the case rules); a purchase
approval step with an amount band names its currency; a policy with no return window gives manual review; the shop
floor completes a run on its final receipt once no other operation is open; permission ids, raw status codes and field
names shown to users replaced by words.

## 5. Found while writing, still open

- **Translations.** The new and reworded texts have Spanish and Chinese entries, except where the code builds a
  message by joining strings (the unknown expense stage, Commerce's site readiness, CaseGuard's case text, the
  production permission words, a purchase approval's amount in a currency, the opt-ins refusal) or shows a literal it
  does not localize (Commerce readiness words, Warehouse's lot correction, the theme preview, Mantle refusals through
  `denied()`): those need `${}` templates or a localize call first. Two encrypted-room notes and an Award label are
  over the catalog's 255 characters and stay English.
- **Sales order approval settings.** The seller's every-order approval and the auto-approval of accepted net-terms
  quotes (Mantle SalesApprovals.js) have no fields on Sales › Settings › Defaults (impl-sales P11); small to add.
- **Purchase approvals across currencies.** A band step fits only orders in its currency; converting is not built.
- **Quick create's More options** does not carry what was typed into the full form (no target takes it yet).
- **Insights field classes.** The cost-free dataset is guarded from widening; per-field classes (design-insights §17)
  remain the general answer.
- **Return policy settings** with no screen: a policy's own exception approver group and self-approval.
- **Duplicates cap.** Commons' Duplicates reads at most 500 flagged parties by id and 100 pairs a reason
  (ContactServices get#DuplicatePairs), so a large set of flagged parties hides pairs; a full regression run shows it
  (ContactsDuplicates passes alone).
- **Test log capture.** A test's log capture can miss the first error logged through a call site another test uses at
  the same moment (likely tracing's per-call-site interest cache); worked around in the board and status bar tests.

## 6. Next documents

The rest of the proposed help, by app, in priority order. Screens are under `screen/` unless noted; "d" is the app's
`design-*.md`, "i" its `impl-*.md`, task ids are its `ui-review-*.md`. Check each against its screens.

**Commons** (`docs/screen/commons/`)
- Rooms and equipment: `Commons/Calendar/Schedules.xml` (d-drawers-commons §7 Schedules, ResourceDetail; crosscut
  §3.13; the resource approval control is absent, DC-09).
- Importing contacts: `Contacts/Import.xml`, `ImportProgress.xml` (§6 ContactImport; DC-08; i M4).
- Requests: `Commons/Requests.xml` (§8 Requests, RequestDetail; crosscut §3.11).
- Knowledge spaces and review: `Commons/Knowledge.xml`, neutral for Projects' Docs tab and Insights' ProcessStory (§10;
  i M9, §6 whiteboards; DC-13; mr-moqui `docs/data/Revision-Management.md`).
- Notes: `Commons/Notes.xml` (§10 Notes; DC-14).
- Sync on devices: `Settings/Sync.xml`, `Settings/Calendars.xml` (§11; mr-moqui `docs/interfaces/Sync.md`; DC-10, no
  Publish control).
- Your account and preferences: `Settings/Account.xml`, `Preferences.xml` (§11; DC-21).

**Comms**: in basic-comms, Chat settings (`Settings/Chat.xml`, `ChatApps.xml`, `Stickers.xml`), Phone, voicemail and
call handling (`Calls/Voicemail.xml`, `Calls/Queues.xml`, `Settings/Phone.xml`, `PhoneDevices.xml`, `CallHandling.xml`,
`Devices.xml`; mr-moqui `docs/interfaces/Voicemail.md`, `SIP.md`), Whiteboards (`Boards.xml`; `docs/tools/Comms.md`);
in BOSS, Forum moderation (`Comms/Moderation.xml`; mr-pass design-forum §13.4; DC-20).

**Admin**: Sign-in policy, identity providers, devices and recovery keys (`Admin/Security.xml`; d §6; i P10, P18;
mr-moqui `docs/security/Vaults.md` Organization recovery; ADM-02, ADM-09); Organizations, the Constitution and
settings (`Admin/Settings.xml`, which BOSS users without Admin also open; d §7; i P7, P8; ADM-03); Connections and
system messages (`Admin/Integrations.xml`; d §8; i P11, P13; ADM-04, ADM-08; no webhooks); Mail relays, the mail queue
and server configuration (`Admin/Protocols.xml`; d §9; i P11, P12; no MailDomains); Health, jobs, monitoring and topics
(`Admin/Operations.xml`; d §10; i P2, P14; mr-moqui `docs/tools/Monitoring.md`; ADM-06); Imports, exports and backups
(`Admin/Data.xml`; d §11; i P15, P16; ADM-05); Audit (`Admin/Audit.xml`; d §12; i P17).

**Insights**: Reports and saved reports (`Reports.xml`, `SavedReports.xml`; d §6; i P4); Business alerts (`Alerts.xml`;
d §8; Monitoring.md Business alerts; INS-04); Flow maps and process stories (`Flows.xml`; d §9; i P9); Wall displays
(`Playlists.xml`, `WallDisplay.xml`; i P11; INS-05); Settings and data readiness (`Insights/Settings.xml`; d §11;
i P10).

**Projects**: Backlog, sprints and the timeline (`WorkItems/Backlog.xml`, `Timeline.xml`, `SprintDetail.xml`,
`ProjectDetail/Plan.xml`; d §5; i P4; PR-07, PR-08); Roadmap, milestones and releases (`Projects/Roadmap.xml`,
`MilestoneDetail.xml`, `ReleaseDetail.xml`; PR-09); Requests and intake (`Projects/Requests.xml`, `Requests/List.xml`,
`Settings/Intake.xml`; d §6; i P5; PR-11, PR-12); Team planner and allocations (`Resources.xml`; d §9; i P7; PR-19);
Budgets, rates and billing (`Billing.xml`, `ProjectDetail/Money.xml`, `Billing/Rates.xml`, also under People ›
Payroll; d §10; i P8; PR-20, PR-21); Repositories, merge requests and Git access (`Code.xml`, `ProjectDetail/Code.xml`,
`Settings/Code.xml`; d §7; mr-moqui `docs/interfaces/Git-Hosting.md`; PR-13 to PR-15); Reports (`Reports.xml`;
PR-22); Settings (`Settings.xml`; d §12; PR-23); Working with a project client (`ProjectDetail/ClientHours.xml`,
`Team.xml`; i P10).

**People**: Organization, org chart and positions (`Employees/OrgStructure.xml`, `OrgChart.xml`,
`Staffing/Positions.xml`, `JobClasses.xml`, `PayGrades.xml`; d §4-5; skill people-job-description); Recruiting
(`Staffing/Openings.xml`, `ApplicantPipeline.xml`, `ApplicantDetail.xml`, `OfferDetail.xml`,
`InterviewsCalendar.xml`; i P16, P17; PPL-02); Attendance, clocking, schedules and shifts (the attendance screens under
`People/Time/`; d §6; i P9, P13, P14, P30; PPL-09); Pay setup (pay components, structures, groups, assignments); Skills
and training (`Development.xml`; d §10); Reviews and goals (`Performance.xml`; d §11; PPL-06); Employee concerns
(`Employees/Grievances.xml`, a restricted audience; PPL-08); Settings (`Settings.xml`; d §12).

**Sales**: Agreements and customer prices (`Agreements/Agreements.xml`, `Shared/AgreementDetail.xml`,
`CustomerPrices.xml`, `PriceLists.xml`; i P15; SAL-09); Recurring orders and subscriptions
(`Agreements/RecurringOrders.xml`; i P16); Forecast, targets and reports (`Pipeline/Forecast.xml`, `Sales/Reports.xml`,
`Settings/Targets.xml`; d §8; i P18, P19; SAL-06); Accounts, contacts and merge (`Sales/Accounts.xml`; d §4; i P3;
SAL-02); Settings (`Sales/Settings.xml`; d §9).

**Marketing**: Automations (`Automations.xml`; d §6; i P11); Events, registration and check-in (`Events.xml`; d §9;
i P16-P18); Content and tracking links (`Content.xml`, or `Content/TrackingLinks.xml`; d §8; i P14, P15); Surveys, lead
rules and the Sales handoff (`Surveys.xml`, `Leads/LeadRules.xml`; d §10; i P12, P13); Performance and attribution
(`Reports.xml`; d §11; i P20); Settings (`Settings.xml`; d §12).

**Customer Service**: Warranty (`Returns/WarrantyClaims.xml`, `WarrantyAssessment.xml`; i P11; CS-23); Order changes
(`Orders/OrderChanges.xml`; `Shared/OrderChangeDetail.xml` is Sales' too); Knowledge and feedback (`Knowledge.xml`;
i P12, P13); Channels and intake (`Cases/ChannelSessions.xml`, `Settings/ChannelRouting.xml`; i P6); Settings
(`Settings.xml`); Reports (`Reports.xml`; i P14); The customer's Support app (`Customers.xml`; d §8; i P15).

**Commerce**: Assortment, categories and publishing (`Merchandising.xml`; d §4; i P3, P12); Reviews
(`Merchandising/Reviews.xml`; i P9); Site pages, navigation and themes (`Website.xml`; optionally neutral on
`Shared/Pages.xml` and `PageDetail.xml` for Marketing's landing pages); Promotions and codes (neutral, on
`Commerce/Promotions.xml` and `Marketing/Promotions.xml`); Customers, subscriptions and requests (`Customers.xml`;
i P8, P12); Integrations and feeds (`Integrations.xml`, `Reports/ChannelHealth.xml`; i P13, P14; skill channel-retry);
Reports.

**Purchasing**: Changing a sent order (`Orders/OrderChanges.xml`, `Acknowledgements.xml`; i P9); Blanket agreements and
releases (`Agreements.xml`; i P13); Supply planning and reorder rules (`Replenishment.xml`; d §8; i P14); Receiving
(`Receiving.xml`; i P5, P7); Supplier bills (`Bills.xml`; d §10; i P6); Suppliers and prices (`Suppliers.xml`; d §3;
i P2); Supplier performance (`Performance.xml`; d §11; i P15); Settings (`Settings.xml`; d §12).

**Maintenance**: Preventive maintenance (`Preventive.xml`, `Reports/PreventiveComplianceReport.xml`; d §5; i P13, P14);
Procedures and their approval (`Procedures.xml`; d §4.1; i P6; approvals go to the Commons inbox); Equipment,
facilities and downtime (`Equipment.xml`, `Facilities.xml`, `WorkOrders/WorkOrderDetail/Downtime.xml`; d §6; i P2, P5;
check the asset maintenance record's "In Process" beside the work order's "In Progress"); Resources, blackouts and
bookings (`Scheduling.xml`; d §7; i P15, P16); Costs and reports (`Reports.xml`, `WorkOrderDetail/Costs.xml`; i P11,
P17); Settings (`Settings.xml`); Customer repair (i P12; MNT-09).

**Shared screens**: An employee's record (`Shared/Employee360.xml`, neutral for People, Commons, Insights and
Maintenance; crosscut §3.4); Importing data (`Shared/DataImport.xml`, for Admin, Products, Maintenance, Sales and
People); The conversation and files on a record (`Shared/Chatter.xml`, `RecordFiles.xml`; d-drawers-commons §15);
Forms (`Shared/SurveyForms.xml`); a Customer 360 overview.

**Marble ERP** follows its own plan (`mr-marble/plan/MR-Upgrade.md`), after which its screens get a pass of their own.
