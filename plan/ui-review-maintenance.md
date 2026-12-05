# IronStone BOSS — UI review: Maintenance

Prepare the first live review of Maintenance from its [app root](../screen/Maintenance.xml) at `/qapps/Maintenance`. The inventory and activities were checked against mr-boss `320ea2e8` on December 4, 2026. See §5 for the December 4 live outcomes.

## 1. Scope and setup

[Purchasing](ui-review-purchasing.md) owns the purchase and [Warehouse](ui-review-warehouse.md) the stock issue. [Manufacturing](ui-review-manufacturing.md) owns production equipment availability. Retain the asset and work order IDs through each handoff.

Use the [design](design-maintenance.md) for intent and the [implementation record](impl-maintenance.md) for ownership. Prepare separate disposable records for activities that change state. Start from [42Users](../data/demo/42Users.xml), [22MaintenanceAssets](../data/demo/22MaintenanceAssets.xml), [62MaintenanceWork](../data/demo/62MaintenanceWork.xml). Check the [browser walk](../test/client/Maintenance/MaintenanceWorkOrdersWalk.spec.js) and [client suite fixtures](../test/client/suite.js) for the first activity. Record the actual login, organization, record and date before starting.

## 2. Activities

Start with **MNT-01** using the client fixture above. Prepare fresh records for the recovery branches. Record the current result in §5.

### MNT-01 — Complete a corrective work order

- **Start.** `maint.planner`, `maint.tech` and `maint.supervisor`, facility BOSS_MNT_ROOM_101 and a unique work description.
- **Actions.** Create the work order for the room, assign the technician, start work, record time, complete it and have the supervisor close it. Reopen the intervention report.
- **Expected result.** The same facility, assignee, time entry and closed status survive reload and agree with the report.
- **Recovery.** Cancel completion once and correct the time entry. Verify that a different technician cannot complete the assigned task.

### MNT-02 — Share a technician’s location

- **Start.** `maint.tech`, an assigned customer visit, disposable customer link and an open customer repair and a browser or Android device able to request location.
- **Actions.** From the assigned work order open Share my location with the customer, choose approximate or exact location and an expiry within the visit, review consent, start sharing, inspect the permitted customer view and stop sharing.
- **Expected result.** The customer view reflects the active visit and ceases showing a live position after stop.
- **Recovery.** Deny device permission, confirm the share stops and the customer link stays unsent, leave the screen and return. Record native/device behavior as blocked when no device can supply it.

### MNT-03 — Triage a request against the right asset

- **Start.** `maint.requester` and `maint.planner`, a facility and equipment record in the same organization.
- **Actions.** As the requester, file it with Commons' Report a problem (that group opens no Maintenance root). As the planner, open it in Maintenance → Requests, open its asset and facility, inspect the map, and issue work from the request. Follow the new order back to the asset.
- **Expected result.** The request, location, asset and order stay linked to the same organization.
- **Recovery.** Use a record with no map point and try a reader who cannot change the location. Return to the original request.

### MNT-04 — Generate work from a due plan

- **Start.** `maint.author`, `maint.approver` and `maint.planner`, a due plan with a procedure revision.
- **Actions.** Inspect instructions and required resources, approve a disposable revision, open Due maintenance and generate the next work order. Inspect history and the work checklist.
- **Expected result.** The work refers to the approved procedure and the due occurrence appears in its history.
- **Recovery.** Revisit the same occurrence and check for duplicate generated work. Try an unapproved revision.

### MNT-05 — Resolve a booking conflict

- **Start.** `maint.booking` and `maint.resources`, one bookable resource with an existing reservation and a blackout.
- **Actions.** Find the resource on the calendar, request overlapping time, inspect the policy and move the request to an available slot.
- **Expected result.** The calendar identifies the resource, conflict and new time consistently.
- **Recovery.** Cancel the replacement request once and check the original booking. Inspect the terminal calendar’s representation of the same interval.

### MNT-06 — Explain the cost of completed work

- **Start.** `maint.cost` and `maint.admin`, a closed work order with recorded labor or parts.
- **Actions.** Open the maintenance cost report for the order’s period, drill to its work, and compare recorded time, parts and cost basis. Inspect the relevant work policy.
- **Expected result.** Report and work detail agree on the record, measure and currency.
- **Recovery.** Select an empty period and repeat the drill as a reader without cost access. Leave missing rates as an explicit prerequisite.

### MNT-07 — Restore equipment after a production outage

- **Start.** An operator who can report a stop on Ziziwork Services' line (the fixture uses `john.doe`; `manufacturing.operate` is Retail's only), `maint.tech` and `maint.supervisor`, a running production fixture on Services' line and Services' compressor (`BOSS_MNT_COMPRESSOR` in the fixture) or a disposable Services asset.
- **Actions.** Report the equipment-fault stop in Manufacturing. In Maintenance find the outage, start and finish the repair with a follow-up and end the production stop. Have the supervisor restore the asset.
- **Expected result.** One outage connects the two apps. The completed repair and the explicit restoration remain separate and Manufacturing reflects availability after restoration.
- **Recovery.** Try restoration without its reason. Reopen the asset and verify its state before submitting the reason. Cross-reference MFG-21. [Source and fixture](../test/acceptance/Maintenance/MaintenanceOutageWalk.spec.js).

### MNT-08 — Account for parts issued to a repair

- **Start.** `maint.planner` and an assigned technician with the stock grant, a compressor work order and two available filters.
- **Actions.** Add suggested parts, issue two filters, return one and inspect usage and cost on the order. Follow the stock reference to Warehouse.
- **Expected result.** The work order shows one used and the stock movement accounts for the returned unit.
- **Recovery.** Try a larger return than was issued and reconcile the original quantities after the refusal. [Source and fixture](../test/acceptance/Maintenance/MaintenancePartsWalk.spec.js).

### MNT-09 — Return a customer repair to the case agent

- **Start.** A Customer Service agent and a technician of an organization whose policy manages warranty repairs, prepared as MaintenanceSpecLib's `customerRepair` does with `customerservice.services`' and `maint.tech`'s groups (`customerservice.agent` is Retail's); optionally `maint.supervisor`. An open case, customer consent and a disposable repair.
- **Actions.** Capture consent on WarrantyAssessment and add the repair, which makes it a work order. As the technician, start it, record parts and completion and store the intervention report. The agent sends the report and closes the case. A supervisor closing the work order is outside the fixture.
- **Expected result.** The case stays open after technician completion. The agent can locate the same repair and report from the case.
- **Recovery.** Check that cancelling the proposed customer communication leaves the case open and inspect the actual local capture before recording delivery. [Source and fixture](../test/acceptance/Maintenance/MaintenanceCustomerRepairWalk.spec.js).

### MNT-S — Supporting inspection

Inspect the listed dialogs, hidden routes, embedded screens and custom render variants as part of their parent activity. For the shared conversation and file panels, open a permitted Maintenance record, follow an attachment or reply and return to that record. Compare a reader’s available controls. The [drawers and Commons plan](ui-review-drawers-commons.md) owns the shared controls.

Open View map on a permitted address, facility or asset. Check the label, available actions and return path with a mapped and an unmapped record. Keep the app entry here and use the [framework Maps review](../../../../../plans/ui-review-maps.md) for the map controls.

## 3. Screen and mount inventory

Routes below are relative to `/qapps/Maintenance`. Each group names its activities. A route with a different source name is a mount; its listed owner supplies the screen. A mounted subtree belongs to the same supporting inspection as its entry. Follow links visible to the named actor, including Back and an unavailable-record branch. For dialogs check the opening control, focus, validation, cancellation and return.

### Maintenance · MNT-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `/` | [Maintenance.xml](../screen/Maintenance.xml) | Open the default child `Home` and return to the area. |

### Chatter · MNT-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Chatter` | [screen/Shared/Chatter.xml](../screen/Shared/Chatter.xml) | Render modes — html, qvt, qvue, tui · [Chatter.qvue](../screen/Shared/Chatter.qvue). Inherited entries include `ChatterTui`. Inspect the available descendants in the consuming role. |

### Equipment · MNT-03, MNT-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Equipment` | [Equipment.xml](../screen/Maintenance/Equipment.xml) | Open the default child `Find` and return to the area. |
| `Equipment/AssetTags` | [AssetTags.xml](../screen/Maintenance/Equipment/AssetTags.xml) | Render modes — html, html-print, qvt, tui |
| `Equipment/Downtime` | [Downtime.xml](../screen/Maintenance/Equipment/Downtime.xml) | Dialogs — Record outage |
| `Equipment/Employee360` | [screen/Shared/Employee360.xml](../screen/Shared/Employee360.xml) | Dialogs — Edit personal information, View map, Add resume line, Approve, Refuse, Withdraw (label depends on state), Request access again, Issue letter, Issue a new badge / Issue badge, Reset PIN, Revoke badge, Change salary / Set salary · Render modes — html, qvt, tui |
| `Equipment/EquipmentDetail` | [screen/Shared/EquipmentDetail.xml](../screen/Shared/EquipmentDetail.xml) | Dialogs — Capitalize, Adjust book, Dispose, Repair acquire cost, Reverse · Render modes — html, qvt, tui. Inherited entries include `Assignments`, `Book`, `Conversation`, `Files`, `Hierarchy`, `Identity`, `InsightsRecord`, `Maintenance`, `Meters`, `Registrations`, `Schedule`. Inspect the available descendants in the consuming role. |
| `Equipment/EquipmentImport` | [EquipmentImport.xml](../screen/Maintenance/Equipment/EquipmentImport.xml) | Open the default child `Index` and return to the area. |
| `Equipment/EquipmentImport/Index` | [screen/Shared/DataImport.xml](../screen/Shared/DataImport.xml) | Dialogs — Column defaults, Value mappings, Formats and clearing |
| `Equipment/Find` | [Find.xml](../screen/Maintenance/Equipment/Find.xml) | Dialogs — New equipment, Print tags · Render modes — html, qvt, tui |
| `Equipment/Product360` | [screen/Shared/Product360.xml](../screen/Shared/Product360.xml) | Dialogs — Clone · Render modes — html, qvt, tui. Inherited entries include `Associations`, `BOM`, `Categories`, `Connections`, `Costs`, `Dimensions`, `Documents`, `Equipment`, `Features`, `History`, `Identifiers`, `InsightsRecord`, `KitComponents`, `Packaging`, `PaidAccess`, `Parties`, `Prices`, `PurchaseHistory`, `Replenishment`, `SpareParts`, `Stock`, `Summary`, `Suppliers`. Inspect the available descendants in the consuming role. |

### Facilities · MNT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Facilities` | [Facilities.xml](../screen/Maintenance/Facilities.xml) | Open the default child `Find` and return to the area. |
| `Facilities/FacilityDetail` | [screen/Shared/FacilityDetail.xml](../screen/Shared/FacilityDetail.xml) | Dialogs — View map, Move, Edit facility · Render modes — html, qvt, tui. Inherited entries include `BoxTypes`, `Certifications`, `Children`, `Conversation`, `Equipment`, `Files`, `InsightsRecord`, `Locations`, `Overview`, `Policies`, `Printers`, `Products`, `Rooms`, `Schedules`, `WorkCenter`, `WorkOrders`. Inspect the available descendants in the consuming role. |
| `Facilities/Find` | [Find.xml](../screen/Maintenance/Facilities/Find.xml) | Render modes — html, qvt, tui |

### Home · MNT-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Home` | [Home.xml](../screen/Maintenance/Home.xml) | Inspect `HomeFilters`, `CounterRows`, `MyWork`, `TeamWork`. |

### LocalMap · MNT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LocalMap` | [screen/Shared/LocalMap.xml](../screen/Shared/LocalMap.xml) | Embeds [LocalMap](../../../base/tools/screen/Maps/LocalMap.xml) |

### LogNote · MNT-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LogNote` | [LogNote.xml](../screen/Maintenance/LogNote.xml) | Inspect `LogNoteForm`. |

### Preventive · MNT-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Preventive` | [Preventive.xml](../screen/Maintenance/Preventive.xml) | Open the default child `Plans` and return to the area. |
| `Preventive/DueMaintenance` | [DueMaintenance.xml](../screen/Maintenance/Preventive/DueMaintenance.xml) | Dialogs — Generate due work, Resolve · Render modes — html, qvt, tui |
| `Preventive/Plans` | [Plans.xml](../screen/Maintenance/Preventive/Plans.xml) | Open the default child `Find` and return to the area. |
| `Preventive/Plans/Find` | [Find.xml](../screen/Maintenance/Preventive/Plans/Find.xml) | Dialogs — New plan · Render modes — html, qvt, tui |
| `Preventive/Plans/PlanDetail` | [PlanDetail.xml](../screen/Maintenance/Preventive/Plans/PlanDetail.xml) | Dialogs — End plan · Render modes — html, qvt, tui |
| `Preventive/Plans/PlanDetail/DueHistory` | [DueHistory.xml](../screen/Maintenance/Preventive/Plans/PlanDetail/DueHistory.xml) | Dialogs — Decide, Correct · Render modes — html, qvt, tui |
| `Preventive/Plans/PlanDetail/GeneratedWork` | [GeneratedWork.xml](../screen/Maintenance/Preventive/Plans/PlanDetail/GeneratedWork.xml) | Inspect `GeneratedWorkList`. |
| `Preventive/Plans/PlanDetail/Schedule` | [Schedule.xml](../screen/Maintenance/Preventive/Plans/PlanDetail/Schedule.xml) | Dialogs — Edit terms · Render modes — html, qvt, tui |

### Procedures · MNT-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Procedures` | [Procedures.xml](../screen/Maintenance/Procedures.xml) | Open the default child `Find` and return to the area. |
| `Procedures/Find` | [Find.xml](../screen/Maintenance/Procedures/Find.xml) | Dialogs — New procedure · Render modes — html, qvt, tui |
| `Procedures/ProcedureDetail` | [ProcedureDetail.xml](../screen/Maintenance/Procedures/ProcedureDetail.xml) | Dialogs — Request approval, Approve · Render modes — html, qvt, tui |
| `Procedures/ProcedureDetail/Approval` | [Approval.xml](../screen/Maintenance/Procedures/ProcedureDetail/Approval.xml) | Dialogs — Approve, Refuse |
| `Procedures/ProcedureDetail/Instructions` | [Instructions.xml](../screen/Maintenance/Procedures/ProcedureDetail/Instructions.xml) | Dialogs — Edit |
| `Procedures/ProcedureDetail/Overview` | [Overview.xml](../screen/Maintenance/Procedures/ProcedureDetail/Overview.xml) | Dialogs — Edit |
| `Procedures/ProcedureDetail/Resources` | [Resources.xml](../screen/Maintenance/Procedures/ProcedureDetail/Resources.xml) | Dialogs — Add requirement |
| `Procedures/ProcedureDetail/Steps` | [Steps.xml](../screen/Maintenance/Procedures/ProcedureDetail/Steps.xml) | Dialogs — Add step, Edit, Waits for |
| `Procedures/ProcedureDetail/Usage` | [Usage.xml](../screen/Maintenance/Procedures/ProcedureDetail/Usage.xml) | Inspect `ExecutionList`. |

### RecordFiles · MNT-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `RecordFiles` | [screen/Shared/RecordFiles.xml](../screen/Shared/RecordFiles.xml) | Render modes — html, qvt, qvue, tui · [RecordFiles.qvue](../screen/Shared/RecordFiles.qvue). Inherited entries include `RecordFilesTui`. Inspect the available descendants in the consuming role. |

### Reports · MNT-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Reports` | [Reports.xml](../screen/Maintenance/Reports.xml) | Open the default child `Overview` and return to the area. |
| `Reports/MaintenanceCostReport` | [MaintenanceCostReport.xml](../screen/Maintenance/Reports/MaintenanceCostReport.xml) | Render modes — html-print |
| `Reports/Overview` | [Overview.xml](../screen/Maintenance/Reports/Overview.xml) | Inspect `ReportOptions`, `ReportLinks`. |
| `Reports/PreventiveComplianceReport` | [PreventiveComplianceReport.xml](../screen/Maintenance/Reports/PreventiveComplianceReport.xml) | Render modes — html, qvt, tui |
| `Reports/WorkStatusReport` | [WorkStatusReport.xml](../screen/Maintenance/Reports/WorkStatusReport.xml) | Inspect `StatusOptions`, `StatusMeasures`, `StatusTotals`, `StatusRows`. |

### Requests · MNT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Requests` | [Requests.xml](../screen/Maintenance/Requests.xml) | Open the default child `Find` and return to the area. |
| `Requests/Find` | [Find.xml](../screen/Maintenance/Requests/Find.xml) | Render modes — html, qvt, tui |
| `Requests/RequestDetail` | [screen/Shared/RequestDetail.xml](../screen/Shared/RequestDetail.xml) | Dialogs — Comment, Reassign, Edit, Make work item, Link work item, Assign, Set project, Resolve, Convert to project · Render modes — qvt, tui |

### Scheduling · MNT-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Scheduling` | [Scheduling.xml](../screen/Maintenance/Scheduling.xml) | Open the default child `Resources` and return to the area. |
| `Scheduling/Blackouts` | [Blackouts.xml](../screen/Maintenance/Scheduling/Blackouts.xml) | Dialogs — Plan blackout |
| `Scheduling/BookingRequests` | [BookingRequests.xml](../screen/Maintenance/Scheduling/BookingRequests.xml) | Dialogs — Deny |
| `Scheduling/ResourceCalendar` | [ResourceCalendar.xml](../screen/Maintenance/Scheduling/ResourceCalendar.xml) | Render modes — html, qvt, qvue, tui · [Schedules.qvue](../screen/Commons/Calendar/Schedules.qvue) |
| `Scheduling/ResourceCalendarTui` | [ResourceCalendarTui.xml](../screen/Maintenance/Scheduling/ResourceCalendarTui.xml) | Inspect `ResourceCalendarTuiResources`, `ResourceCalendarTuiIntervals`. |
| `Scheduling/ResourcePolicyDetail` | [ResourcePolicyDetail.xml](../screen/Maintenance/Scheduling/ResourcePolicyDetail.xml) | Dialogs — Add approver, End |
| `Scheduling/Resources` | [Resources.xml](../screen/Maintenance/Scheduling/Resources.xml) | Dialogs — Bookability |

### SendMessage · MNT-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `SendMessage` | [SendMessage.xml](../screen/Maintenance/SendMessage.xml) | Inspect `SendMessageForm`. |

### Settings · MNT-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Settings` | [Settings.xml](../screen/Maintenance/Settings.xml) | Open the default child `SettingsHome` and return to the area. |
| `Settings/Lookups` | [Lookups.xml](../screen/Maintenance/Settings/Lookups.xml) | Dialogs — Add value, Edit, Applies to, End · Render modes — html, qvt, tui |
| `Settings/Readiness` | [Readiness.xml](../screen/Maintenance/Settings/Readiness.xml) | Render modes — html, qvt, tui |
| `Settings/SettingsHome` | [SettingsHome.xml](../screen/Maintenance/Settings/SettingsHome.xml) | Inspect `SettingsFind`, `SettingRows`. |
| `Settings/Teams` | [Teams.xml](../screen/Maintenance/Settings/Teams.xml) | Inspect `TeamsFind`, `TeamList`, `TeamMembers`, `TeamDefaults`. |
| `Settings/WorkPolicy` | [WorkPolicy.xml](../screen/Maintenance/Settings/WorkPolicy.xml) | Inspect `PolicyOrganization`, `MaintenanceSettings`, `DatedPolicies`. |

### WorkOrders · MNT-01–MNT-04, MNT-06–MNT-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `WorkOrders` | [WorkOrders.xml](../screen/Maintenance/WorkOrders.xml) | Open the default child `Find` and return to the area. |
| `WorkOrders/Find` | [Find.xml](../screen/Maintenance/WorkOrders/Find.xml) | Dialogs — Assign, Schedule, Cancel · Render modes — html, qvt, tui |
| `WorkOrders/InterventionReport` | [InterventionReport.xml](../screen/Maintenance/WorkOrders/InterventionReport.xml) | Dialogs — Store for the customer · Render modes — html, html-print, qvt, tui |
| `WorkOrders/InventoryAvailability` | [screen/Shared/InventoryAvailability.xml](../screen/Shared/InventoryAvailability.xml) | Open the default child `Summary` and return to the area. Inherited entries include `Locations`, `Movements`, `Policy`, `Projection`, `Reservations`, `Summary`. Inspect the available descendants in the consuming role. |
| `WorkOrders/MaterialIssueReceipt` | [screen/Shared/MaterialIssueReceipt.xml](../screen/Shared/MaterialIssueReceipt.xml) | Dialogs — Material source action, Backflush, Receive, Return |
| `WorkOrders/NewWorkOrder` | [NewWorkOrder.xml](../screen/Maintenance/WorkOrders/NewWorkOrder.xml) | Inspect `NewWork`. |
| `WorkOrders/OrderDetail` | [screen/Shared/OrderDetail.xml](../screen/Shared/OrderDetail.xml) | Dialogs — Send estimate for approval |
| `WorkOrders/ShareLocation` | [ShareLocation.xml](../screen/Maintenance/WorkOrders/ShareLocation.xml) | Render modes — qvue, tui · [ShareLocation.qvue](../screen/Maintenance/WorkOrders/ShareLocation.qvue) |
| `WorkOrders/WorkItemDetail` | [screen/Shared/WorkItemDetail.xml](../screen/Shared/WorkItemDetail.xml) | Dialogs — Reassign, Set due, Edit, Repeat rule / Repeat, Move to project, Add label, Add link, Create branch, Add time · Render modes — qvt, tui |
| `WorkOrders/WorkOrderDetail` | [WorkOrderDetail.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail.xml) | Dialogs — Primary action for the current state, Lifecycle, Add video call · Render modes — html, qvt, tui |
| `WorkOrders/WorkOrderDetail/Conversation` | [Conversation.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Conversation.xml) | Supporting inspection. |
| `WorkOrders/WorkOrderDetail/Costs` | [Costs.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Costs.xml) | Inspect `CostTotals`, `CostProjects`, `CostSources`. |
| `WorkOrders/WorkOrderDetail/Downtime` | [Downtime.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Downtime.xml) | Dialogs — Record outage |
| `WorkOrders/WorkOrderDetail/Files` | [Files.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Files.xml) | Supporting inspection. |
| `WorkOrders/WorkOrderDetail/History` | [History.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/History.xml) | Inspect `HistoryRows`. |
| `WorkOrders/WorkOrderDetail/Instructions` | [Instructions.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Instructions.xml) | Render modes — html, html-print, qvt, tui |
| `WorkOrders/WorkOrderDetail/Overview` | [Overview.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Overview.xml) | Dialogs — Edit, Assign and schedule |
| `WorkOrders/WorkOrderDetail/Parts` | [Parts.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Parts.xml) | Dialogs — Add part, Edit |
| `WorkOrders/WorkOrderDetail/Procedure` | [Procedure.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Procedure.xml) | Dialogs — Amend, Respond, Correct, Skip, Waive · Render modes — html, qvt, tui |
| `WorkOrders/WorkOrderDetail/Purchasing` | [Purchasing.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Purchasing.xml) | Dialogs — Request a purchase, Accept outside service, Link an order line |
| `WorkOrders/WorkOrderDetail/Time` | [Time.xml](../screen/Maintenance/WorkOrders/WorkOrderDetail/Time.xml) | Dialogs — Record time |

### Forms and dialogs supplied by templates

Inspect the shared form or dialog through the listed areas and their activities above. The template owns its fields and layout.

| Source | Consuming areas |
|---|---|
| [MaintenanceChecklistParts.xml](../template/MaintenanceChecklistParts.xml) | WorkOrders |
| [MaintenanceDowntimeParts.xml](../template/MaintenanceDowntimeParts.xml) | Equipment, WorkOrders |
| [MaintenanceParts.xml](../template/MaintenanceParts.xml) | Facilities |
| [MaintenanceSchedulingParts.xml](../template/MaintenanceSchedulingParts.xml) | Equipment, Facilities, Scheduling |
| [MaintenanceWorkOrderParts.xml](../template/MaintenanceWorkOrderParts.xml) | WorkOrders |

## 4. Verification and design reconciliation

The first activity uses [MaintenanceWorkOrdersWalk](../test/client/Maintenance/MaintenanceWorkOrdersWalk.spec.js) as a fixture and navigation reference. Related scenario sources are [MaintenancePreventiveWalk](../test/acceptance/Maintenance/MaintenancePreventiveWalk.spec.js), [MaintenancePurchaseWalk](../test/acceptance/Maintenance/MaintenancePurchaseWalk.spec.js), [MaintenanceDispatchWalk](../test/acceptance/Maintenance/MaintenanceDispatchWalk.spec.js), [MaintenanceCustomerRepairWalk](../test/acceptance/Maintenance/MaintenanceCustomerRepairWalk.spec.js). See the [suite inventory](../test/README.md) for other scenarios and the distinction between regression and acceptance.

Use the [framework review method](../../../../../docs/dev/UI-Review.md). Check the main desktop flow at 1920 × 1080 in light and dark themes. Sample keyboard, 1280 px and 390 px where an activity’s layout or controls change. Exercise custom terminal views in the terminal. Capture the measured viewport or terminal width, role, before and after states, and persisted result. For delivery, inspect the captured output. Record a missing device, provider, fixture or renderer against the affected branch.

| Design-only candidates | Disposition |
|---|---|
| Technician kiosk, offline execution, calibration and fleet contracts | Deferred in the [implementation record](impl-maintenance.md#7-later). Reconcile a subsequently mounted route when the inventory changes. |

## 5. Coverage and findings

| Activity | Current status | Result, evidence and finding |
|---|---|---|
| MNT-01 — Complete a corrective work order | exercised | The assigned technician corrected a refused negative duration to 0.5 h on work 100014 and cancelled the completion dialog; the order stayed In Progress. The other technician could not open that assigned work. In the time-entry service the original technician also changed an already-saved one-hour entry to 0.5 hours on the same ID and work order. The earlier supervisor close and printed report remain verified. See mnt01-{alternate-tech,time-refusal,corrected-time-reopened,canceled-completion,retained-correction}. |
| MNT-02 — Share a technician’s location | exercised | The assigned technician shared synthetic coordinates with the real recipient of a capture-only email. A new browser showed the point and then the ended-share message after Stop. Denying permission left the form unsent. In the native app on an isolated API 36 emulator, the recipient saw movement with the app backgrounded and the Android notification’s Stop removed both sharing and the notification. See mnt02-recipient and mnt02-native-location. |
| MNT-03 — Triage a request against the right asset | exercised | The requester and planner independently reopened BOSS_MNT_REQ_COMP for compressor C-1. The cost reader followed its unmapped equipment to Room 102, where the authorized facility administrator saved a synthetic point. The reader reopened the mapped room without an edit control and returned to the original request. See mnt03-{compressor-map,reader-mapped-room,reader-mapped-return}. |
| MNT-04 — Generate work from a due plan | exercised | The approved AC-200 procedure generated the actual phone checklist; the technician supplied evidence and the supervisor amended and waived steps. The plan scenarios covered retired/inapplicable procedures and the generation service rejected a blocked plan without abandoning the other due work. |
| MNT-05 — Resolve a booking conflict | exercised | The phone approver handled Room 101 from Commons and the organizer rescheduled it. The new time required approval again. The calendar kept booked and blackout intervals distinct; the resource policy rejected dates outside its allowed interval. |
| MNT-06 — Explain the cost of completed work | exercised | The same repair contained two approved technician entries. After the rate changed from USD 40 to 60 an hour between their start times, the cost reader reopened work 100015 and saw the root/step labor total change from USD 120 to 160; the earlier hour retained the old rate. See mnt06-effective-rates. |
| MNT-07 — Restore equipment after a production outage | exercised | The production stop linked to the compressor work order. The order started and finished with the asset still down and a follow-up. The supervisor restored it with the follow-up open, and Manufacturing showed availability again. |
| MNT-08 — Account for parts issued to a repair | exercised | The technician issued two filters and returned one. The cost reader reopened the source IDs, followed Stock for the same product, and saw the Maintenance mount’s Movements limitation. Warehouse showed Issuance 100052 and Receipt 100053 on the actual asset. A Services cost reader with warehouse read access independently saw both source references in its Warehouse ledger. See mnt08-{reader-cost,reader-stock-link,stock-movements,warehouse-source-ledger,scoped-stock}. |
| MNT-09 — Return a customer repair to the case agent | exercised | The assigned technician completed the gasket repair and stored its intervention report. The service agent sent it and closed the case. The independent test recipient capture contained one addressed message, a body and InterventionReport-100011.pdf for work 100011. See mnt09-recipient-envelope. |
| MNT-S — Supporting inspection | exercised | On repair 100014 the technician logged the filter return and the cost reader independently added a follow-up. After reopening both messages survived. The same reader viewed the unmapped Services Campus and mapped Room 102 without editing, then returned to that work order’s conversation. The earlier technician attachment downloaded byte-for-byte. See mnts-{reader-reply-retained,reader-mapped-room,reader-back-to-conversation}. |

**MNT-UI-001 — P1, fixed December 5 (7548081a); regression MaintenanceWorkOrders passes; verified in the December 5 live pass below.** The verification of December 4 below was of the literal-URL fix this replaced. On closed 100015, maint.tech chose More → Print work order. The Material page at 1920 × 1080 showed only the shell, order header and footer. The link now opens the standalone instructions. On the same order the technician saw the organization, room, assignee, Closed status, procedure explanation and completion signoff. Evidence: mnt01-instructions-menu, mnt01-instructions-corrected and regressions.txt. The same link issue affected Manufacturing’s MFG-UI-003. December 5: the correction had been a literal `/apps` URL written as a plain link; the framework now leaves a new-window link to the browser and sends a `/qapps` print on to `/apps` (mr-moqui merge 87b9bbf99), so Print work order is the screen link `Instructions` again (7548081a). MaintenanceWorkOrders checks the rendered link's screen, html-print and `_blank` target, and the acceptance MaintenanceCorrectiveWalk clicks More → Print work order in the browser and reads the instructions at their `/apps` address; verified in the December 5 live pass below.

**MNT-UI-002 — P2, fixed December 5 (d1da14f9, 9ddb9454; mr-mantle 3c5a2eed); regression MaintenanceCosts and MaintenanceParts pass; verified in the December 5 live pass below.** The cost reader saw the posted issue and receipt IDs as plain text. Stock on the Parts tab opened the shared inventory summary, where Movements was unavailable on the Maintenance mount. Opening Warehouse with the same organization and read grant showed the corresponding issue and return. See `mnt08-{reader-cost,reader-stock-link,stock-movements,scoped-stock}`. Each part source on the Costs tab now links its stock in Warehouse, whose ledger shows the movement, for a reader Warehouse admits to that stock, and stays text for others. Movements stays Warehouse's (the InventoryAvailability mount row): the Maintenance mount offers no Movements tab, which MaintenanceParts now checks.

The charge-currency blocker on MNT-09 is recorded by the owning application as CS-UI-002. See the [Customer Service findings](ui-review-customer-service.md) and MNT-09 above.



### December 4 continuation of previously exercised activities

These rows extend the initial activity ledger after BOSS checkpoint `da9ca546`. The feature-by-feature evidence in mr-moqui-info is [Maintenance scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/production/mnt-executed-scenarios.md). The index maps each activity to its named scenarios. Browser observations name the role or screen. Server and regression observations identify their separate mode. Each row credits the specific branches observed; other recovery variants in the original activity retain their earlier status.

| Activity | Additional observations |
|---|---|
| MNT-01 | At phone size the technician started the compressor work and recorded time. The planner also created room work without equipment and used separate assignment; completing and closing retained explicit finish. The Admin offboarding view listed the technician’s open orders for reassignment. |
| MNT-02 | The scheduled follow-up used an assigned customer repair on a capture-only server. MaintenanceShareLocation separately exercised the assigned repair and customer linkage, sent the link only after confirmation, and confirmed stopping before send leaves mail unsent. Customer view/device checks are distinguished below. |
| MNT-03 | The requester filed the compressor leak from Commons with a photo. The planner created the linked work and treated a second report as the same fault. On a phone the requester also used Report a problem. The saved-coordinate sample for a facility has its own role and record IDs. |
| MNT-04 | The planner activated three draft plans, compared the meter’s threshold/staleness and changed an interval with a reason while keeping its old term. An inapplicable procedure blocked van plan activation. The completed AC-200 browser checklist included technician evidence, a supervisor amendment/waiver and its printed PDF. |
| MNT-05 | The booking manager saw the resource conflict. The approver approved the Room 101 request from the phone inbox. After the organizer moved the meeting it waited for approval again. Approval retained the new time and the calendar distinguished bookings and blackouts. |
| MNT-06 | The server-screen scenario issued the belt, approved two technician hours and accepted the external rewind. maint.cost saw parts, labor and outside service with sources, the project reflected the repair cost, and the planner lacked the cost panel. |
| MNT-07 | Start linked the compressor to its open outage. The work order completed with the compressor still down and a follow-up. Ending the shop stop restored nothing; Restore named the open follow-up until a reason was entered. After restoration Manufacturing showed the compressor available. |
| MNT-08 | The assigned technician issued two filters and returned one. The journal showed maintenance expense and the facility/cost center on the return. Ending the account mapping made the next issue fail until a new mapping was set. MaintenanceMaterials separately rejected a return above the available issuance. |
| MNT-09 | The agent captured consent; the technician added a gasket, completed the repair and stored its intervention report. The agent sent it from the open case and closed the case herself. The server screen walk asserted the named customer and report; it is distinct from walking the captured customer’s mailbox. |
| MNT-S | The assigned repair technician logged a note on work order 100015, reloaded it, uploaded review-repair-report.txt, and downloaded all 52 original bytes after reopen. See mnts-posted-conversation, mnts-retained-file and mnts-download-result.txt. The actual terminal distinguishes the unrelated ordinary technician for that record. |


**December 5, R8 links follow-up.** Maintenance's literal /apps and /qapps paths are screen links (eb2453a3):
WorkStatusReport's Print links "." with its options in html-print; the Reports landing's cards and report list are
screen paths from the landing with the options; Readiness's and Lookups' owners' places are //Accounting, //Admin,
//Products and //tools paths; Teams links //People/Employees/OrgStructure, Requests' Report a problem
//Commons/ReportProblem, WorkOrderDetail's Open the claim //CustomerService/Returns/WarrantyAssessment, and
ResourceCalendar's booking message the event from sri.buildUrl. A link into an app the user lacks is named and not
offered. Regressions: MaintenanceReports (the Print link and the Downtime card) and MaintenanceSettings (Readiness
rendered from the webroot). Left: the QR codes of Instructions' print and AssetTags (an absolute address a phone scans),
the video call's message text, ShareLocation's POST to /qapps/reportClientLocation, and the services' /qapps URLs.
Teams, Lookups, Requests' Find, the claim link and the booking message have no regression render that shows them;
activity retest pending.

## 6. Batch record

December 4, 2026 — Source inventory and activity preparation only. For each live batch record its date, revision, actors, activity IDs, evidence location, findings, and any blocked or partial continuations.

December 4, 2026 — Live Material review at 1920 × 1080 with Ziziwork Services on disposable demo data, framework `5ecb33cae`, mr-boss `e8a8f1d9`. Evidence stems refer to `2026-12-04-boss/production/` (PNG and JSON). [Verified job instructions](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/production/mnt01-instructions-corrected.txt) · [Regression results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/production/regressions.txt).

## December 5 release verification

- **MNT-UI-001.** Maintenance Technician chose More → Print work order on `BOSS_MNT_WO_AHU`. The separate printable document named the work order, the air handler and the organization. MaintenanceCorrectiveWalk passed 6/6 on the release, including the newly initialized desktop print session, the phone technician flow and supervisor close. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/print-mnt.json)
- **MNT-UI-002.** A Services cost reader with Warehouse read access opened the issue and return separately on Costs. Each arrived at stock `BOSS_MNT_STOCK_GASKET`. Its Ledger showed issuance `BOSS_MNT_ISS_AHU` for −2 and receipt `BOSS_MNT_RCT_AHU` for +1 against the same work order. A separate cost reader without Warehouse access saw those source names as plain text. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/maintenance-cost-links.json)
- **R8.** The scoped maintenance administrator opened Work status print and Report a problem. The authorized cross-application administrator followed Readiness to Accounting and Admin, Lookups to its four owner screens, Teams to People’s organization structure, and the report links to Work status, PM compliance and Maintenance costs. Ordinary maintenance access hid owner links for applications unavailable to that actor. [Evidence](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/links-fullmaint.json)
- The resource booking’s Open action took the planner to Commons event 100022, with the requested room, time and purpose. [Booking receipt](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/booking-link.json)
- The assigned case agent with Maintenance access opened claim MNT_SPEC_WALK_CLAIM from repair 100011. The technician could read the repair and lacked access to the claim, so the link was absent. [Assigned agent](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/dual-role-claim.json) · [role comparison](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/operations/claim-scope.json)

## December 5 branch audit

All nine primary activities and the supporting inspection have dated results. The earlier branch evidence includes the recipient’s mailbox and the Android emulator in the location walk. The new run used Chromium and the actual terminal. [Browser observations](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/maintenance-browser.json) · [Terminal resource calendar](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/mnt-terminal.txt) · [Workflow scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/scenario-results.json) · [Supporting rules](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/rule-results.json)

| Activity | Latest branch evidence and any remaining limit |
| --- | --- |
| MNT-01 | The December 4 cancel/correct and independent technician comparisons cover the recovery. December 5 verified the printed instructions and the phone-to-supervisor workflow. |
| MNT-02 | In Chromium, the assigned technician opened synthetic repair 100043 and denied location permission. The UI requested share and stop, displayed the permission explanation and issued no sendLink request. Back returned to the work order; reopening offered a fresh share. Earlier evidence covers allowed location, recipient view and backgrounded Android sharing. |
| MNT-03 | MaintenanceIntakeWalk ran again. The earlier paired requester/planner lookup, unmapped equipment, mapped room, view-only reader and return to the originating request have dated evidence above. |
| MNT-04 | MaintenancePreventiveWalk generated the same due occurrences twice through the planner transition and retained one work order per occurrence. MaintenanceProceduresWalk preserved the issued instructions after a procedure edit and refused to issue new work until reapproval. The original browser plan, procedure and checklist views are cited above. |
| MNT-05 | The organizer and approver exercised conflict, approval, reschedule and reapproval in Chromium. On December 12 the native calendar showed Room 103’s 08:00–12:00 blackout, a pending 09:00 booking and the approved 10:00 booking on the same date. The approver cancelled their 10:00 booking in Chromium. After reload the other organizer’s 09:00 Busy interval and the blackout remained. |
| MNT-06 | The cost reader’s 2033-01-01 to 2033-01-02 report showed no cost, zero sources and no work-order drill. The technician’s report landing omitted the cost report. Prior work reconciled the two effective rates and their original sources. |
| MNT-07 | The linked production outage, still-down work completion, reason refusal, later restoration and Manufacturing readback were exercised in the cited outage walk. |
| MNT-08 | Over-return refusal, issue and receipt, accounting references, two-role Warehouse source links and the scoped Maintenance mount have separate evidence above. |
| MNT-09 | The assigned agent, repair, report, case closure and one intended recipient/attachment were verified. On a fresh fixture the agent opened the unsent report, dismissed it, returned to the linked case, and observed zero send requests; the case remained available and open. |
| MNT-S | Two roles reopened the same work-order conversation, the attachment downloaded byte-for-byte, and the reader compared mapped and unmapped records with return to the originating work. |

[Exact local follow-ups and device or provider limits](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/remaining-branches.md).
