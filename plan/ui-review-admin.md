# IronStone BOSS — UI review: Admin

Prepare the first live review of Admin from its [app root](../screen/Admin.xml) at `/qapps/Admin`. The inventory and activities were checked against mr-boss `320ea2e8` on December 4, 2026. The December 4 live outcomes are in §5.

## 1. Scope and setup

[People](ui-review-people.md) supplies employment lifecycle changes. [Commons](ui-review-drawers-commons.md) owns the end-user Vault. The tools component owns the embedded System screens. Review the delegated user’s entry and return in Admin.

Use the [design](design-admin.md) for intent and the [implementation record](impl-admin.md) for ownership. Prepare separate disposable records for activities that change state. Start from [42Users](../data/demo/42Users.xml). Check the [browser walk](../test/client/Admin/AdminUsersWalk.spec.js) and [client suite fixtures](../test/client/suite.js) for the first activity. Record the actual login, organization, record and date before starting.

## 2. Activities

Start with **ADM-01** using the client fixture above. Prepare fresh records for the recovery branches. Record the current result in §5.

### ADM-01 — End a membership and a session

- **Start.** `admin.admin`, Walk Staff with the Purchasing buyer membership and a disposable live session from AdminClientFixtures.
- **Actions.** Find Walk Staff, open the user, end the buyer membership with a reason, then sign the selected session out. Reopen Sessions and history.
- **Expected result.** Membership remains recorded as ended and the selected session shows a sign-out time.
- **Recovery.** Cancel the confirmation once, check the session remains live and verify other sessions are unaffected.

### ADM-02 — Review a grant and manage a recovery key

- **Start.** `admin.access` and a separately authorized key custodian, one scoped group and a disposable recovery-key fixture.
- **Actions.** Open Access review, inspect a sealed grant and how the review marks it (access explanation is deferred), then enter Security → Recovery keys under the custodian role. Record which operations are available to each.
- **Expected result.** Sealed grants are marked and immutable in the review. The custodian sees the organization’s key holders, threshold and key state. ADM-09 covers the recovery itself.
- **Recovery.** Cancel a key operation and verify its prior state. Record control labels and state only in the evidence.

### ADM-03 — Inspect an organization and revise a setting

- **Start.** `admin.configure`, an administered organization, a mapped address and a disposable application setting.
- **Actions.** Open the organization, inspect its location and return. Review a config change or Constitution rule, check its group/level and save a disposable edit.
- **Expected result.** The selected organization and setting are identifiable after reload and the rule appears in its intended group.
- **Recovery.** Cancel one edit and restore the original value after a save. Compare `admin.reader`, who is refused Organizations and the Constitution.

### ADM-04 — Follow a queued message to its destination

- **Start.** `admin.integrations` and `admin.operations`, one local connection, test message and capture mailbox.
- **Actions.** Inspect the connection and message type, open the individual system message, then inspect Mail queue or the protocol status for its delivery path.
- **Expected result.** The record identifies the destination, attempt and outcome. Match any delivered message to the capture.
- **Recovery.** Inspect one failed attempt and its reason. Keep provider receipt pending when only queue state is available.

### ADM-05 — Explain an import and its audit trail

- **Start.** `admin.data`, `admin.operations` and `admin.audit`, a disposable import with valid and rejected rows.
- **Actions.** Open Imports, open the run in its import detail, inspect counts and rejected rows, then locate the corresponding event in the audit view.
- **Expected result.** Accepted rows remain identifiable and the reason for each rejected row is visible to its operator.
- **Recovery.** Correct only rejected input and check for duplicate accepted rows. Inspect backup status with the appropriate backup role.

### ADM-06 — Follow a framework administration handoff

- **Start.** `admin.admin` (the Agents area, without AgentAdmin or System) and an instance administrator in ADMIN (AgentAdmin and System).
- **Actions.** From Agents home inspect Agent definitions, Gateway client keys and A2A tasks. Follow an authorized link to System, note the destination and return.
- **Expected result.** The instance administrator follows the links into System and returns. For `admin.admin` each destination reads “Opens in System for instance administrators”, and the BOSS entry and restrictions remain.
- **Recovery.** Compare the visible actions before and after returning to Agents. Record any unconfigured provider separately from a missing grant.

### ADM-07 — Replace a staff invitation and complete enrollment

- **Start.** `admin.identity`, a disposable invitee, a Purchasing role bundle and local mail capture.
- **Actions.** Issue an invitation, resend it, open the old link and then the replacement. Complete enrollment and open Commons and Purchasing under the new account.
- **Expected result.** The old link is invalid and the intended staff identity receives only its assigned apps after enrollment.
- **Recovery.** Use a bundle requiring a factor. Stop before confirmation, resume and verify access is available only once enrollment completes. [Source and fixture](../test/acceptance/Admin/AdminInvitationsUsable.spec.js).

### ADM-08 — Route a failed order to its owner

- **Start.** `admin.operations` and a Commerce operator, a failed synthetic channel order staged for recovery.
- **Actions.** Open Integrations → System messages, find the order and its reported owner, then compare offered retry actions under the two roles. Reopen the order after the authorized recovery.
- **Expected result.** The operator can identify the failed stage and only the actor with Commerce’s capability can retry it.
- **Recovery.** Compare a second failed item with a different owner. Verify that recovering the first leaves the other item pending. [Source and fixture](../test/acceptance/Admin/AdminRecoveryUsable.spec.js).

### ADM-09 — Recover an organization vault with its holders

- **Start.** A maker and enough disposable VAULT_RECOVERY holders for the chosen threshold, a recently signed-in member with a new personal key.
- **Actions.** Open Security → Recovery keys. Compare fingerprints and start the recovery. Have the holders seal their shares. Finish in the starter’s session and inspect the used key’s state.
- **Expected result.** The intended member regains access and the key is marked for replacement. Evidence records the roles, threshold and outcome.
- **Recovery.** Cancel a separate recovery before threshold. Inspect the terminal guidance separately from the browser workflow. Use only disposable material. [Screen source](../screen/Admin/Security/RecoveryKeys.xml).

### ADM-S — Supporting inspection

Inspect the listed dialogs, hidden routes, embedded screens and custom render variants as part of their parent activity. For the shared conversation and file panels, open a permitted Admin record, follow an attachment or reply and return to that record. Compare a reader’s available controls. The [drawers and Commons plan](ui-review-drawers-commons.md) owns the shared controls.

Open View map on a permitted organization’s address in OrganizationDetail, the only Admin screen that offers it. Check the label, available actions and return path with a mapped and an unmapped record. Keep the app entry here and use the [framework Maps review](../../../../../plans/ui-review-maps.md) for the map controls.

## 3. Screen and mount inventory

Routes below are relative to `/qapps/Admin`. Each group names its activities. A route with a different source name is a mount; its listed owner supplies the screen. A mounted subtree belongs to the same supporting inspection as its entry. Follow links visible to the named actor, including Back and an unavailable-record branch. For dialogs check the opening control, focus, validation, cancellation and return.

### Admin · ADM-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `/` | [Admin.xml](../screen/Admin.xml) | Open the default child `Home` and return to the area. |

### Access · ADM-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Access` | [Access.xml](../screen/Admin/Access.xml) | Open the default child `Groups` and return to the area. |
| `Access/AccessReview` | [AccessReview.xml](../screen/Admin/Access/AccessReview.xml) | Supporting inspection. |
| `Access/Capabilities` | [tools/screen/System/Access/Capabilities.xml](../../../base/tools/screen/System/Access/Capabilities.xml) | Render modes — html, qvt, tui |
| `Access/GroupDetail` | [GroupDetail.xml](../screen/Admin/Access/GroupDetail.xml) | Dialogs — Add member, End |
| `Access/Groups` | [Groups.xml](../screen/Admin/Access/Groups.xml) | Embeds [Groups](../../../base/tools/screen/System/Access/Groups.xml) |
| `Access/RowRules` | [tools/screen/System/Access/RowRules.xml](../../../base/tools/screen/System/Access/RowRules.xml) | Dialogs — Bind · Render modes — html, qvt, tui |

### Agents · ADM-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Agents` | [Agents.xml](../screen/Admin/Agents.xml) | Open the default child `Home` and return to the area. |
| `Agents/AgentsHome` | [AgentsHome.xml](../screen/Admin/Agents/AgentsHome.xml) | Inspect `AgentAdminLinks`. |
| `Agents/Home` | [AgentsHome.xml](../screen/Admin/Agents/AgentsHome.xml) | Inspect `AgentAdminLinks`. |

### Audit · ADM-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Audit` | [Audit.xml](../screen/Admin/Audit.xml) | Open the default child `AuditChanges` and return to the area. |
| `Audit/AccessLog` | [AccessLog.xml](../screen/Admin/Audit/AccessLog.xml) | Inspect `AccessFind`, `AccessEvidence`. |
| `Audit/AuditChanges` | [tools/screen/System/Audit/AuditChanges.xml](../../../base/tools/screen/System/Audit/AuditChanges.xml) | Inspect `AuditFind`, `AuditList`, `EntityAuditLogList`. |

### Chatter · ADM-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Chatter` | [screen/Shared/Chatter.xml](../screen/Shared/Chatter.xml) | Render modes — html, qvt, qvue, tui · [Chatter.qvue](../screen/Shared/Chatter.qvue). Inherited entries include `ChatterTui`. Inspect the available descendants in the consuming role. |

### Data · ADM-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Data` | [Data.xml](../screen/Admin/Data.xml) | Open the default child `Imports` and return to the area. |
| `Data/Backups` | [Backups.xml](../screen/Admin/Data/Backups.xml) | Embeds [Backups](../../../base/tools/screen/System/Data/Backups.xml) |
| `Data/DataExport` | [tools/screen/System/Data/DataExport.xml](../../../base/tools/screen/System/Data/DataExport.xml) | Inspect `ExportSelection`, `ExportFields`, `ExportReview`, `ExportElsewhere`. |
| `Data/DataImport` | [screen/Shared/DataImport.xml](../screen/Shared/DataImport.xml) | Dialogs — Column defaults, Value mappings, Formats and clearing |
| `Data/Exports` | [tools/screen/System/Data/Exports.xml](../../../base/tools/screen/System/Data/Exports.xml) | Render modes — html, qvt, tui |
| `Data/ImportDetail` | [ImportDetail.xml](../screen/Admin/Data/ImportDetail.xml) | Supporting inspection. |
| `Data/Imports` | [Imports.xml](../screen/Admin/Data/Imports.xml) | Inspect `ImportFind`, `ImportList`. |

### Home · ADM-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Home` | [Home.xml](../screen/Admin/Home.xml) | Render modes — html, qvt, tui |

### Integrations · ADM-04, ADM-08

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Integrations` | [Integrations.xml](../screen/Admin/Integrations.xml) | Open the default child `Connections` and return to the area. |
| `Integrations/ConnectionDetail` | [ConnectionDetail.xml](../screen/Admin/Integrations/ConnectionDetail.xml) | Dialogs — Permit an organization |
| `Integrations/Connections` | [Connections.xml](../screen/Admin/Integrations/Connections.xml) | Inspect `ConnectionFind`, `ConnectionList`. |
| `Integrations/MessageTypeDetail` | [MessageTypeDetail.xml](../screen/Admin/Integrations/MessageTypeDetail.xml) | Embeds [MessageTypeDetail](../../../base/tools/screen/System/Integrations/MessageTypeDetail.xml) |
| `Integrations/MessageTypes` | [MessageTypes.xml](../screen/Admin/Integrations/MessageTypes.xml) | Embeds [MessageTypes](../../../base/tools/screen/System/Integrations/MessageTypes.xml) |
| `Integrations/SystemMessageDetail` | [SystemMessageDetail.xml](../screen/Admin/Integrations/SystemMessageDetail.xml) | Embeds [SystemMessageDetail](../../../base/tools/screen/System/Integrations/SystemMessageDetail.xml) |
| `Integrations/SystemMessages` | [SystemMessages.xml](../screen/Admin/Integrations/SystemMessages.xml) | Embeds [SystemMessages](../../../base/tools/screen/System/Integrations/SystemMessages.xml) |

### LocalMap · ADM-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LocalMap` | [screen/Shared/LocalMap.xml](../screen/Shared/LocalMap.xml) | Embeds [LocalMap](../../../base/tools/screen/Maps/LocalMap.xml) |

### LogNote · ADM-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LogNote` | [LogNote.xml](../screen/Admin/LogNote.xml) | Inspect `LogNoteForm`. |

### Operations · ADM-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Operations` | [Operations.xml](../screen/Admin/Operations.xml) | Open the default child `Health` and return to the area. |
| `Operations/Health` | [Health.xml](../screen/Admin/Operations/Health.xml) | Inspect `ReadinessFind`. |
| `Operations/JobDetail` | [JobDetail.xml](../screen/Admin/Operations/JobDetail.xml) | Embeds [JobDetail](../../../base/tools/screen/System/Operations/JobDetail.xml) |
| `Operations/JobRunDetail` | [tools/screen/System/Operations/JobRunDetail.xml](../../../base/tools/screen/System/Operations/JobRunDetail.xml) | Render modes — html, qvt, tui |
| `Operations/JobRuns` | [tools/screen/System/Operations/JobRuns.xml](../../../base/tools/screen/System/Operations/JobRuns.xml) | Render modes — html, qvt, tui |
| `Operations/Jobs` | [tools/screen/System/Operations/Jobs.xml](../../../base/tools/screen/System/Operations/Jobs.xml) | Render modes — html, qvt, tui |
| `Operations/Monitoring` | [Monitoring.xml](../screen/Admin/Operations/Monitoring.xml) | Inspect `MonitoringDestinations`, `TelemetrySources`, `OpenIncidents`. |
| `Operations/SupportSummary` | [tools/screen/System/Operations/SupportSummary.xml](../../../base/tools/screen/System/Operations/SupportSummary.xml) | Inspect `SummaryChecks`, `SummaryProtocols`, `SummarySettings`. |
| `Operations/TopicDetail` | [TopicDetail.xml](../screen/Admin/Operations/TopicDetail.xml) | Embeds [TopicDetail](../../../base/tools/screen/System/Operations/TopicDetail.xml) |
| `Operations/Topics` | [Topics.xml](../screen/Admin/Operations/Topics.xml) | Embeds [Topics](../../../base/tools/screen/System/Operations/Topics.xml) |

### Protocols · ADM-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Protocols` | [Protocols.xml](../screen/Admin/Protocols.xml) | Open the default child `Home` and return to the area. |
| `Protocols/Home` | [Home.xml](../screen/Admin/Protocols/Home.xml) | Render modes — html, qvt, tui |
| `Protocols/MailQueue` | [MailQueue.xml](../screen/Admin/Protocols/MailQueue.xml) | Embeds [MailQueue](../../../base/tools/screen/System/Protocols/MailQueue.xml) |
| `Protocols/MailRelayDetail` | [tools/screen/System/Protocols/MailRelayDetail.xml](../../../base/tools/screen/System/Protocols/MailRelayDetail.xml) | Supporting inspection. |
| `Protocols/MailRelays` | [tools/screen/System/Protocols/MailRelays.xml](../../../base/tools/screen/System/Protocols/MailRelays.xml) | Dialogs — New relay · Render modes — html, qvt, tui |
| `Protocols/ServerConfiguration` | [ServerConfiguration.xml](../screen/Admin/Protocols/ServerConfiguration.xml) | Embeds [ServerConfiguration](../../../base/tools/screen/System/Protocols/ServerConfiguration.xml) |

### RecordFiles · ADM-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `RecordFiles` | [screen/Shared/RecordFiles.xml](../screen/Shared/RecordFiles.xml) | Render modes — html, qvt, qvue, tui · [RecordFiles.qvue](../screen/Shared/RecordFiles.qvue). Inherited entries include `RecordFilesTui`. Inspect the available descendants in the consuming role. |

### Security · ADM-02, ADM-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Security` | [Security.xml](../screen/Admin/Security.xml) | Open the default child `SignInPolicy` and return to the area. |
| `Security/Devices` | [Devices.xml](../screen/Admin/Security/Devices.xml) | Dialogs — Register device · Render modes — html, qvt, tui |
| `Security/IdentityProviderDetail` | [tools/screen/System/Security/IdentityProviderDetail.xml](../../../base/tools/screen/System/Security/IdentityProviderDetail.xml) | Dialogs — Test, Add mapping, Add role mapping · Render modes — html, qvt, tui |
| `Security/IdentityProviders` | [tools/screen/System/Security/IdentityProviders.xml](../../../base/tools/screen/System/Security/IdentityProviders.xml) | Dialogs — New provider · Render modes — html, qvt, tui |
| `Security/RecoveryKeys` | [RecoveryKeys.xml](../screen/Admin/Security/RecoveryKeys.xml) | Render modes — qvue, tui · [RecoveryKeys.tui.json](../screen/Admin/Security/RecoveryKeys.tui.json) · [Vault.qvue](../screen/Commons/Vault.qvue) |
| `Security/SignInPolicy` | [tools/screen/System/Security/SignInPolicy.xml](../../../base/tools/screen/System/Security/SignInPolicy.xml) | Render modes — html, qvt, tui |

### Settings · ADM-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Settings` | [Settings.xml](../screen/Admin/Settings.xml) | Open the default child `SettingsHome` and return to the area. |
| `Settings/Constitution` | [Constitution.xml](../screen/Admin/Settings/Constitution.xml) | Dialogs — Customize, Reset, Add rule, Edit, Group and level, Add group, Add reference, Add note · Render modes — html, html-print, text, qvt, tui |
| `Settings/InstanceSettings` | [InstanceSettings.xml](../screen/Admin/Settings/InstanceSettings.xml) | Embeds [InstanceSettings](../../../base/tools/screen/System/Settings/InstanceSettings.xml) |
| `Settings/Localization` | [Localization.xml](../screen/Admin/Settings/Localization.xml) | Embeds [Localization](../../../base/tools/screen/System/Settings/Localization.xml) |
| `Settings/OrganizationDetail` | [OrganizationDetail.xml](../screen/Admin/Settings/OrganizationDetail.xml) | Dialogs — Change parent, View map, Edit contacts, Add member, Edit |
| `Settings/Organizations` | [Organizations.xml](../screen/Admin/Settings/Organizations.xml) | Dialogs — New organization |
| `Settings/ReferenceData` | [ReferenceData.xml](../screen/Admin/Settings/ReferenceData.xml) | Inspect `ReferenceFind`, `ReferenceOwners`. |
| `Settings/SettingsHome` | [SettingsHome.xml](../screen/Admin/Settings/SettingsHome.xml) | Embeds [SettingsHome](../../../base/tools/screen/System/Settings/SettingsHome.xml) |

### System · ADM-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `System` | [tools/screen/System.xml](../../../base/tools/screen/System.xml) | Open the default child `Home` and return to the area. Inherited entries include `Access`, `Audit`, `Cache`, `Certificates`, `Components`, `Conf`, `Constitution`, `Data`, `EdgeClients`, `EdgeNode`, `EntitySync`, `Home`, `Instances`, `Integrations`, `Llm`, `Monitor`, `Operations`, `Print`, `Protocols`, `Resource`, `Security`, `Settings`, `TerminalSessions`, `ThreadList`, `Vaults`, `Visit`. Inspect the available descendants in the consuming role. |

### Users · ADM-01, ADM-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Users` | [Users.xml](../screen/Admin/Users.xml) | Open the default child `Users` and return to the area. |
| `Users/Invitations` | [Invitations.xml](../screen/Admin/Users/Invitations.xml) | Render modes — html, qvt, tui |
| `Users/InviteStaff` | [InviteStaff.xml](../screen/Admin/Users/InviteStaff.xml) | Inspect `InviteStaff`. |
| `Users/LifecycleDetail` | [LifecycleDetail.xml](../screen/Admin/Users/LifecycleDetail.xml) | Dialogs — Transfer |
| `Users/LifecycleOperations` | [LifecycleOperations.xml](../screen/Admin/Users/LifecycleOperations.xml) | Inspect `LifecycleFind`, `LifecycleList`. |
| `Users/Sessions` | [Sessions.xml](../screen/Admin/Users/Sessions.xml) | Inspect `SessionFind`. |
| `Users/UserDetail` | [UserDetail.xml](../screen/Admin/Users/UserDetail.xml) | Dialogs — Add organization, End, Add access, Disable, Remove from organization, Restore · Render modes — html, qvt, tui |
| `Users/Users` | [Users.xml](../screen/Admin/Users/Users.xml) | Dialogs — Disable users, New staff account, New display account |

## 4. Verification and design reconciliation

The first activity uses [AdminUsersWalk](../test/client/Admin/AdminUsersWalk.spec.js) as a fixture and navigation reference. Related scenario sources are [AdminGroupsWalk](../test/acceptance/Admin/AdminGroupsWalk.spec.js), [AdminLifecycleUsable](../test/acceptance/Admin/AdminLifecycleUsable.spec.js), [AdminRecoveryUsable](../test/acceptance/Admin/AdminRecoveryUsable.spec.js), [AdminReviewWalk](../test/acceptance/Admin/AdminReviewWalk.spec.js). See the [suite inventory](../test/README.md) for other scenarios and the distinction between regression and acceptance.

Use the [framework review method](../../../../../docs/dev/UI-Review.md). Check the main desktop flow at 1920 × 1080 in light and dark themes. Sample keyboard, 1280 px and 390 px where an activity’s layout or controls change. Exercise custom terminal views in the terminal. Capture the measured viewport or terminal width, role, before and after states, and persisted result. For delivery, inspect the captured output. Record a missing device, provider, fixture or renderer against the affected branch.

| Design-only candidates | Disposition |
|---|---|
| AccessInspector, retention holds and privacy case management | Deferred in the [implementation record](impl-admin.md#7-later). Reconcile a subsequently mounted route when the inventory changes. |

## 5. Coverage and findings

| Activity | Current status | Result, evidence and finding |
|---|---|---|
| ADM-01 — End a membership and a session | exercised / partial | admin.admin ended Walk Staff’s Purchasing membership with a reason and signed out the fixture session. The retained membership and session state passed the 1280 × 1000 browser assertions. Cancellation and an unaffected second session remain open. |
| ADM-02 — Review a grant and manage a recovery key | exercised / partial | admin.access opened the dated Admin review of 12 groups. The summary identified a privileged Access administrator with a sealed grant, and individual rights showed “Change · Sealed.” Recovery-key setup also requires an enrolled holder and personal key. A threshold operation and its cancellation remain open. |
| ADM-03 — Inspect an organization and revise a setting | exercised / partial | admin.configure opened Ziziwork Retail & Wholesale, returned to Organizations, and opened its inherited Constitution and Customize control. A saved, restored local edit and a mapped address remain open. |
| ADM-04 — Follow a queued message to its destination | exercised / partial | admin.integrations opened Connections and Message types. After the ADM-UI-001 repair, admin.operations followed a staged transport from its queue to its status history. Provider delivery was not verified. |
| ADM-05 — Explain an import and its audit trail | exercised / partial | admin.data opened Imports and inspected its supported transfer types. After ADM-UI-001, admin.backup opened Backups and saw the empty archive list. Mixed import results, retry and archive recovery remain open. |
| ADM-06 — Follow a framework administration handoff | exercised | admin.admin saw the instance-administrator explanation beside Agent definitions, A2A tasks and Gateway client keys. From the same page john.doe followed Models and endpoints into System and returned to the Agents table. No provider call was made. |
| ADM-07 — Replace a staff invitation and complete enrollment | exercised / partial | admin.identity sent a locally captured invitation for a synthetic Retail staff member, reopened the Invitations list and selected Resend. The same invitation remained after reload. Enrollment, invalidation of the first link and factor registration remain open. |
| ADM-08 — Route a failed order to its owner | exercised / partial | admin.operations followed failed transport 100003 through its status history. The queue explained that recovery also needs COMMERCE_CHANNEL_OPERATE. The Commerce owner saw the corresponding channel, two failures and its recovery entry. Retry and isolation of the other failed order remain open. |
| ADM-09 — Recover an organization vault with its holders | exercised / partial | The disposable Admin screen showed no recovery keys and offered New recovery key. The 120-column terminal explained the browser and local CLI paths. A maker, enrolled holders and a recoverable disposable vault are still required for the threshold walk. |
| ADM-S — Supporting inspection | inspected | admin.configure opened the Retail organization and its setup and contact panels. This record offered no map. A mapped address, attachment and reader comparison remain open. |

### ADM-UI-001 · P1 · fixed and verified

The Operations operator could not open System messages or Mail queue. The Backup operator could not open Backups. At 1920 × 1080, all three Material routes displayed an authorization error in place of the work area. The shell fetched the Admin root, then received HTTP 403 on the parent area’s `actions` request before it could display the permitted child.

The three specialist artifact groups now grant only the corresponding parent’s `actions` transition, with inheritance off. On a freshly loaded database the same operators reopened their assigned screens. All three parent requests returned HTTP 200. System messages and Mail queue showed their filter and list controls, and Backups displayed “No archive yet.” The focused `AdminAreaPanels` regression failed with 403 on the original data and passed on the corrected data. [System messages before](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/SystemMessages-before.json) · [after](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/SystemMessages-after.json) · [Mail queue after](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/MailQueue-after.json) · [Backups after](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/Backups-after.json).


## 6. Batch record

December 4, 2026 — Source inventory and activity preparation only. For each live batch record its date, revision, actors, activity IDs, evidence location, findings, and any blocked or partial continuations.

## Live review · December 4, 2026

Framework `5ecb33cae`, mr-boss `e8a8f1d9`, Mantle `8bf3624c`. A fresh disposable demo database was loaded with local email capture. The review used named roles in Chromium at 1920 × 1080 unless a different size is stated. [Run receipts](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/ADM.md).
