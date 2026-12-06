# IronStone BOSS — UI review: Marketing

Prepare the first live review of Marketing from its [app root](../screen/Marketing.xml) at `/qapps/Marketing`. The inventory and activities were checked against mr-boss `320ea2e8` on December 4, 2026. The December 4 live outcomes are recorded in §5.

## 1. Scope and setup

[Sales](ui-review-sales.md) receives captured leads. [Commerce](ui-review-commerce.md) handles store offers. Public preferences and event registration belong to PASS. Check the staff result when the public actor returns.

Use the [design](design-marketing.md) for intent and the [implementation record](impl-marketing.md) for ownership. Prepare separate disposable records for activities that change state. Start from [80Marketing](../data/demo/80Marketing.xml) (the `marketing.*` users and records), with [42Users](../data/demo/42Users.xml) for the other apps’ users. Check the [browser walk](../test/client/Marketing/MarketingSendWalk.spec.js) and [client suite fixtures](../test/client/suite.js) for the first activity. Record the actual login, organization, record and date before starting.

## 2. Activities

Start with **MKT-01** using the client fixture above. Prepare fresh records for the recovery branches. Record the current result in §5.

### MKT-01 — Approve and deliver a campaign send

- **Start.** `marketing.author`, `marketing.approver` and `marketing.dispatch`, campaign BOSS_MKT_CMP_SPRING, template BOSS_MKT_TPL_NEWS, one eligible synthetic recipient and a local capture mailbox.
- **Actions.** Create the send, prepare it, check eligible count, request approval, approve as the second actor and release as dispatcher. Follow the recipient detail to the delivery outcome.
- **Expected result.** Draft, approval, release and recipient outcome remain distinguishable. Compare the app’s sent count with the captured message.
- **Recovery.** Exercise an uncertain handoff on a separate prepared send. Reconcile the attempt before retrying so the recipient receives it only once.

### MKT-02 — Plan a campaign and check its schedule

- **Start.** `marketing.author` and `marketing.approver`, a dated draft campaign with a budget.
- **Actions.** Open Campaigns, set its schedule and submit its plan. Review the decision and locate the campaign on Calendar.
- **Expected result.** The approved dates, budget and campaign identity agree in detail and calendar.
- **Recovery.** Refuse the request with a reason (the decision is Approve or Refuse) and confirm the author can revise and resubmit. Move between browser and terminal calendar views at the dates shown.

### MKT-03 — Build an audience with consent

- **Start.** `marketing.audience`, a disposable list and an import containing eligible, duplicate and suppressed contacts.
- **Actions.** Preview the import, inspect member details, resolve the duplicate and preview the segment. Open a customer and follow its address map.
- **Expected result.** Counts can be traced to named inclusion and suppression reasons. Consent and customer scope survive the drill.
- **Recovery.** Correct a rejected row and confirm an already accepted contact has one membership. Follow a prepared PASS preference change back to eligibility.

### MKT-04 — Follow one enrollment into Sales

- **Start.** `marketing.author` and `marketing.sales`, a prepared event or lead form with both an automation trigger and a lead rule, and an eligible contact.
- **Actions.** Open the automation and inspect the contact’s enrollment and next step (an automation step only sends, waits or branches). Follow the lead the lead rule handed to Sales and identify the receiving queue or rep.
- **Expected result.** Enrollment history explains the outcome and the Sales handoff identifies the same contact.
- **Recovery.** Inspect a stopped or suppressed enrollment and confirm the reason before considering a retry.

### MKT-05 — Verify a promotion and its published content

- **Start.** A Marketing author who also holds Commerce’s promotion read and edit (the fixture’s `mkpromo.author`, MarketingSpecLib), a campaign, dated promotion and draft content. Compare `marketing.author`, who sees the promotion link on CampaignDetail read only.
- **Actions.** Open the campaign’s promotion and content, follow their store/publication references, and inspect the tracking link’s destination.
- **Expected result.** Campaign, offer dates and public destination agree. Store checkout and publication can be traced to their owners.
- **Recovery.** Inspect expired content or an unissued offer and verify its state is clear before following any public link.

### MKT-06 — Register an attendee and collect a response

- **Start.** `marketing.events` for registration and check-in, `marketing.author` for the survey distribution and `marketing.audience` or `marketing.analyst` for the response (Surveys refuses the events manager), a demo event with registration and a survey distribution using synthetic answers.
- **Actions.** Follow registration to check-in, locate the attendee, check in once and inspect the survey response from its distribution.
- **Expected result.** Attendance and response are separate records with the correct event, contact and audience.
- **Recovery.** Try an already checked-in attendee and a closed distribution. The PASS public page is a separate handoff.

### MKT-07 — Explain campaign performance

- **Start.** `marketing.analyst` and `marketing.admin`, a campaign with both eligible and suppressed recipients.
- **Actions.** Open Delivery analysis and Campaign performance and set the same period. As `marketing.admin` follow a send’s count to the send and its recipients; confirm the analyst sees the totals without the send link (Sends is not the analyst’s). Inspect campaign defaults.
- **Expected result.** Each total has an identifiable period and delivery basis. Reader and administrator controls match their grants.
- **Recovery.** Use an empty period and a restricted audience. Distinguish no matches from a missing grant.

### MKT-08 — Release the winner of a send experiment

- **Start.** `marketing.author`, `marketing.approver` and `marketing.dispatch`, two variants and a synthetic audience with one withdrawn recipient.
- **Actions.** Define sample sizes, prepare, approve and release both samples. After the observation window, review the outcome and release the winner.
- **Expected result.** The winning delivery is distinguishable from each sample and excludes the withdrawn recipient.
- **Recovery.** Reopen the result after release and check that a second confirmation adds no delivery. Record the time window in evidence. [Source and fixture](../test/acceptance/Marketing/MarketingExperimentScenario.spec.js).

### MKT-09 — Respect SMS consent at dispatch

- **Start.** `marketing.admin` (binds the number), `marketing.author` (makes and prepares the send), `marketing.approver` and `marketing.dispatch`, the local provider stand-in (a closed local port: each hand-off is recorded and retried, nothing leaves the machine), a bound Retail messaging number and a consenting test contact.
- **Actions.** Prepare a text send, inspect the segment count and cost estimate at approval, release it and inspect the recorded hand-off, then record the contact’s STOP and inspect eligibility for the next send.
- **Expected result.** The withdrawn contact drops out of the next audience. The readiness message names a missing messaging number for an unconfigured organization.
- **Recovery.** Use the local provider’s refused or unavailable state. Keep the delivery branch blocked without a capture. [Source and fixture](../test/acceptance/Marketing/MarketingSmsScenario.spec.js).

### MKT-10 — Follow a campaign link to its reported visit

- **Start.** `marketing.author` and `marketing.analyst`, a synthetic landing page, tracked link and two recipients with different consent.
- **Actions.** Preview the address and QR code, follow the link to the public site, then open the matching campaign report. Compare the consenting and direct-link paths.
- **Expected result.** The eligible visit is counted once and a recipient who declined tracking is not identified. Commerce can show the store-level result.
- **Recovery.** Reload the landing page and compare the original count. Record the public-side prerequisite separately. [Source and fixture](../test/acceptance/Marketing/MarketingTrackingScenario.spec.js).

### MKT-S — Supporting inspection

Inspect the listed dialogs, hidden routes, embedded screens and custom render variants as part of their parent activity. For the shared conversation and file panels, open a permitted Marketing record, follow an attachment or reply and return to that record. Compare a reader’s available controls. The [drawers and Commons plan](ui-review-drawers-commons.md) owns the shared controls.

Open View map on a permitted address, facility or asset. Check the label, available actions and return path with a mapped and an unmapped record. Keep the app entry here and use the [framework Maps review](../../../../../plans/ui-review-maps.md) for the map controls.

## 3. Screen and mount inventory

Routes below are relative to `/qapps/Marketing`. Each group names its activities. A route with a different source name is a mount; its listed owner supplies the screen. A mounted subtree belongs to the same supporting inspection as its entry. Follow links visible to the named actor, including Back and an unavailable-record branch. For dialogs check the opening control, focus, validation, cancellation and return.

### Marketing · MKT-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `/` | [Marketing.xml](../screen/Marketing.xml) | Open the default child `Home` and return to the area. |

### Audiences · MKT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Audiences` | [Audiences.xml](../screen/Marketing/Audiences.xml) | Open the default child `Lists` and return to the area. |
| `Audiences/AudienceImport` | [AudienceImport.xml](../screen/Marketing/Audiences/AudienceImport.xml) | Dialogs — Apply · Render modes — html, qvt, tui |
| `Audiences/AudienceMerge` | [AudienceMerge.xml](../screen/Marketing/Audiences/AudienceMerge.xml) | Dialogs — Merge |
| `Audiences/AudiencePreview` | [AudiencePreview.xml](../screen/Marketing/Audiences/AudiencePreview.xml) | Render modes — html, qvt, tui |
| `Audiences/Consent` | [screen/Comms/Consent.xml](../screen/Comms/Consent.xml) | Open the default child `List` and return to the area. Inherited entries include `Contact`, `List`. Inspect the available descendants in the consuming role. |
| `Audiences/ListDetail` | [ListDetail.xml](../screen/Marketing/Audiences/ListDetail.xml) | Dialogs — Add members, Edit list, Archive, Edit, Bind a template, End · Render modes — html, qvt, tui |
| `Audiences/Lists` | [Lists.xml](../screen/Marketing/Audiences/Lists.xml) | Dialogs — New list · Render modes — html, qvt, tui |
| `Audiences/MemberDetail` | [MemberDetail.xml](../screen/Marketing/Audiences/MemberDetail.xml) | Dialogs — Confirm with evidence, Withdraw · Render modes — html, qvt, tui |
| `Audiences/SegmentDetail` | [SegmentDetail.xml](../screen/Marketing/Audiences/SegmentDetail.xml) | Dialogs — Edit segment, Duplicate, Archive, Classification, Geography, Dimension bounds, Remove, Add a condition, Add a member, End · Render modes — html, qvt, tui |
| `Audiences/Segments` | [Segments.xml](../screen/Marketing/Audiences/Segments.xml) | Dialogs — New segment · Render modes — html, qvt, tui |
| `Audiences/Suppressions` | [screen/Shared/Suppressions.xml](../screen/Shared/Suppressions.xml) | Dialogs — Add a suppression, End · Render modes — html, qvt, tui |

### Automations · MKT-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Automations` | [Automations.xml](../screen/Marketing/Automations.xml) | Open the default child `Automations` and return to the area. |
| `Automations/AutomationDetail` | [AutomationDetail.xml](../screen/Marketing/Automations/AutomationDetail.xml) | Dialogs — Request approval, Approve, Resume / Activate, Edit enrollment rule, Enroll a person, Pause, End, Add step, Change · Render modes — html, qvt, tui |
| `Automations/Automations` | [Automations.xml](../screen/Marketing/Automations/Automations.xml) | Dialogs — New automation · Render modes — html, qvt, tui |
| `Automations/EnrollmentDetail` | [EnrollmentDetail.xml](../screen/Marketing/Automations/EnrollmentDetail.xml) | Dialogs — Stop · Render modes — html, qvt, tui |

### Calendar · MKT-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Calendar` | [Calendar.xml](../screen/Marketing/Calendar.xml) | Render modes — html, qvt, qvue, tui · [Calendar.qvue](../screen/Commons/Calendar.qvue) |

### CalendarTui · MKT-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `CalendarTui` | [CalendarTui.xml](../screen/Marketing/CalendarTui.xml) | Inspect `CampaignAgenda`. |

### Campaigns · MKT-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Campaigns` | [Campaigns.xml](../screen/Marketing/Campaigns.xml) | Open the default child `Campaigns` and return to the area. |
| `Campaigns/Approvals` | [Approvals.xml](../screen/Marketing/Campaigns/Approvals.xml) | Open the default child `Notifications` and return to the area. |
| `Campaigns/Approvals/Notifications` | [screen/Commons/Notifications.xml](../screen/Commons/Notifications.xml) | Dialogs — Refuse · Render modes — qvt, tui |
| `Campaigns/CampaignDetail` | [CampaignDetail.xml](../screen/Marketing/Campaigns/CampaignDetail.xml) | Dialogs — Request approval, Approve, Start, Complete, Duplicate, Cancel campaign, Edit, Add, Change organization, End, Edit budget, Record a cost, Reverse, Link a list or segment, New send, New automation, Link content, New link, Link a promotion, New event, Link an event · Render modes — html, qvt, tui |
| `Campaigns/CampaignPlan` | [CampaignPlan.xml](../screen/Marketing/Campaigns/CampaignPlan.xml) | Inspect `PlanParties`, `PlanCosts`, `PlanLinks`, `PlanDecisions`. |
| `Campaigns/Campaigns` | [Campaigns.xml](../screen/Marketing/Campaigns/Campaigns.xml) | Dialogs — New campaign · Render modes — html, qvt, tui |

### Chatter · MKT-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Chatter` | [screen/Shared/Chatter.xml](../screen/Shared/Chatter.xml) | Render modes — html, qvt, qvue, tui · [Chatter.qvue](../screen/Shared/Chatter.qvue). Inherited entries include `ChatterTui`. Inspect the available descendants in the consuming role. |

### Contacts · MKT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Contacts` | [Contacts.xml](../screen/Marketing/Contacts.xml) | Open the default child `ContactDetail` and return to the area. |
| `Contacts/ContactDetail` | [ContactDetail.xml](../screen/Marketing/Contacts/ContactDetail.xml) | Dialogs — Add to list |

### Content · MKT-05, MKT-10

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Content` | [Content.xml](../screen/Marketing/Content.xml) | Open the default child `Content` and return to the area. |
| `Content/BlogPostDetail` | [BlogPostDetail.xml](../screen/Marketing/Content/BlogPostDetail.xml) | Dialogs — Link to campaign, Add to category · Render modes — html, qvt, tui |
| `Content/BlogPosts` | [BlogPosts.xml](../screen/Marketing/Content/BlogPosts.xml) | Dialogs — New post, New from page · Render modes — html, qvt, tui |
| `Content/Content` | [Content.xml](../screen/Marketing/Content/Content.xml) | Dialogs — Link content · Render modes — html, qvt, tui |
| `Content/ContentDetail` | [ContentDetail.xml](../screen/Marketing/Content/ContentDetail.xml) | Dialogs — Create draft send · Render modes — html, qvt, tui |
| `Content/Knowledge` | [screen/Commons/Knowledge.xml](../screen/Commons/Knowledge.xml) | Render modes — qvue, tui · [Knowledge.qvue](../screen/Commons/Knowledge.qvue). Inherited entries include `Review`, `SpaceDetail`, `Spaces`. Inspect the available descendants in the consuming role. |
| `Content/KnowledgeTui` | [screen/Commons/KnowledgeTui.xml](../screen/Commons/KnowledgeTui.xml) | Inspect `KnowledgeTuiSetupForm`, `KnowledgeTuiLinkedPages`, `KnowledgeTuiSpaces`, `KnowledgeTuiChildren`. |
| `Content/LandingPages` | [screen/Shared/Pages.xml](../screen/Shared/Pages.xml) | Dialogs — New page · Render modes — html, qvt, tui |
| `Content/PageDetail` | [screen/Shared/PageDetail.xml](../screen/Shared/PageDetail.xml) | Dialogs — Request review, Review · Render modes — html, qvt, tui. Inherited entries include `PageContent`, `PageHistory`, `PagePublication`, `PageRoute`, `PageText`. Inspect the available descendants in the consuming role. |
| `Content/TrackingLinkDetail` | [TrackingLinkDetail.xml](../screen/Marketing/Content/TrackingLinkDetail.xml) | Dialogs — Edit link · Render modes — html, qvt, tui |
| `Content/TrackingLinks` | [TrackingLinks.xml](../screen/Marketing/Content/TrackingLinks.xml) | Dialogs — New link · Render modes — html, qvt, tui |

### Customers · MKT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Customers` | [Customers.xml](../screen/Marketing/Customers.xml) | Open the default child `Customer360` and return to the area. |
| `Customers/Customer360` | [screen/Shared/Customer360.xml](../screen/Shared/Customer360.xml) | Dialogs — View map. Inherited entries include `Activities`, `Agreements`, `Contact`, `Credit`, `Files`, `FinanceDetails`, `InsightsRecord`, `Money`, `Orders`, `SalesAgreements`, `SalesContacts`, `SalesInvoices`, `SalesOrders`, `SalesOverview`, `SalesQuotes`, `ServiceActivities`, `ServiceBilling`, `ServiceCases`, `ServiceDeliveredItems`, `ServiceOrders`, `ServiceOverview`, `ServiceReturns`, `ServiceStatistics`. Inspect the available descendants in the consuming role. |

### Events · MKT-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Events` | [Events.xml](../screen/Marketing/Events.xml) | Open the default child `Events` and return to the area. |
| `Events/CheckIn` | [CheckIn.xml](../screen/Marketing/Events/CheckIn.xml) | Dialogs — Check in / Admit anyway · Render modes — html, qvt, tui |
| `Events/EventDetail` | [screen/Commons/Calendar/EventDetail.xml](../screen/Commons/Calendar/EventDetail.xml) | Dialogs — With a note, Send invitations (count) / Send again, Cancel event / Delete, Restore this event · Render modes — qvt, tui |
| `Events/Events` | [Events.xml](../screen/Marketing/Events/Events.xml) | Dialogs — New event · Render modes — html, qvt, tui |
| `Events/RegistrationDetail` | [RegistrationDetail.xml](../screen/Marketing/Events/RegistrationDetail.xml) | Dialogs — Give a seat / Confirm, Correct or substitute, Send again, New entry code, Cancel registration · Render modes — html, qvt, tui |
| `Events/RegistrationSetup` | [RegistrationSetup.xml](../screen/Marketing/Events/RegistrationSetup.xml) | Dialogs — New offer, Publish, Edit offer, Add video call, Close registration, New ticket type, Edit, End, Choose questions, New notice · Render modes — html, qvt, tui |
| `Events/Registrations` | [Registrations.xml](../screen/Marketing/Events/Registrations.xml) | Dialogs — New registration · Render modes — html, qvt, tui |

### Home · MKT-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Home` | [Home.xml](../screen/Marketing/Home.xml) | Dialogs — New campaign |

### Leads · MKT-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Leads` | [Leads.xml](../screen/Marketing/Leads.xml) | Open the default child `Leads` and return to the area. |
| `Leads/Accounts` | [screen/Sales/Accounts/Accounts.xml](../screen/Sales/Accounts/Accounts.xml) | Dialogs — New account, New person, Add to list (evidenced) · Render modes — qvt, tui |
| `Leads/LeadRuleDetail` | [LeadRuleDetail.xml](../screen/Marketing/Leads/LeadRuleDetail.xml) | Dialogs — End, Try again · Render modes — html, qvt, tui |
| `Leads/LeadRules` | [LeadRules.xml](../screen/Marketing/Leads/LeadRules.xml) | Dialogs — New lead rule · Render modes — html, qvt, tui |
| `Leads/Leads` | [screen/Sales/Pipeline/Leads.xml](../screen/Sales/Pipeline/Leads.xml) | Dialogs — New lead, Add to list (evidenced), Qualify · Render modes — html, qvt, tui |

### LocalMap · MKT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LocalMap` | [screen/Shared/LocalMap.xml](../screen/Shared/LocalMap.xml) | Embeds [LocalMap](../../../base/tools/screen/Maps/LocalMap.xml) |

### LogNote · MKT-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LogNote` | [LogNote.xml](../screen/Marketing/LogNote.xml) | Inspect `LogNoteForm`. |

### Newsletters · MKT-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Newsletters` | [Newsletters.xml](../screen/Marketing/Newsletters.xml) | Redirect kept for old links, to Sends; check it lands. |

### Promotions · MKT-05

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Promotions` | [Promotions.xml](../screen/Marketing/Promotions.xml) | Open the default child `Promotions` and return to the area. |
| `Promotions/PromoCodeDetail` | [screen/Shared/PromoCodeDetail.xml](../screen/Shared/PromoCodeDetail.xml) | Dialogs — Add customer · Render modes — html, qvt, tui |
| `Promotions/PromoCodes` | [screen/Shared/PromoCodes.xml](../screen/Shared/PromoCodes.xml) | Dialogs — Generate codes, New code · Render modes — html, qvt, tui |
| `Promotions/PromotionDetail` | [screen/Shared/PromotionDetail.xml](../screen/Shared/PromotionDetail.xml) | Dialogs — Link to a campaign, Set, Add product · Render modes — html, qvt, tui |
| `Promotions/Promotions` | [screen/Shared/Promotions.xml](../screen/Shared/Promotions.xml) | Dialogs — New promotion · Render modes — html, qvt, tui |

### QuickCreate · MKT-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `QuickCreate` | [QuickCreate.xml](../screen/Marketing/QuickCreate.xml) | Supporting inspection. |
| `QuickCreate/NewCampaign` | [NewCampaign.xml](../screen/Marketing/QuickCreate/NewCampaign.xml) | Supporting inspection. |
| `QuickCreate/NewEvent` | [NewEvent.xml](../screen/Marketing/QuickCreate/NewEvent.xml) | Supporting inspection. |
| `QuickCreate/NewList` | [NewList.xml](../screen/Marketing/QuickCreate/NewList.xml) | Supporting inspection. |
| `QuickCreate/NewSend` | [NewSend.xml](../screen/Marketing/QuickCreate/NewSend.xml) | Supporting inspection. |

### RecordFiles · MKT-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `RecordFiles` | [screen/Shared/RecordFiles.xml](../screen/Shared/RecordFiles.xml) | Render modes — html, qvt, qvue, tui · [RecordFiles.qvue](../screen/Shared/RecordFiles.qvue). Inherited entries include `RecordFilesTui`. Inspect the available descendants in the consuming role. |

### Reports · MKT-07, MKT-10

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Reports` | [Reports.xml](../screen/Marketing/Reports.xml) | Open the default child `Catalog` and return to the area. |
| `Reports/Attribution` | [Attribution.xml](../screen/Marketing/Reports/Attribution.xml) | Dialogs — Correct |
| `Reports/AudienceGrowth` | [AudienceGrowth.xml](../screen/Marketing/Reports/AudienceGrowth.xml) | Inspect `ReportOptions`, `AudienceChanges`, `OptOutReasons`. |
| `Reports/CampaignPerformance` | [CampaignPerformance.xml](../screen/Marketing/Reports/CampaignPerformance.xml) | Inspect `ReportOptions`, `Performance`. |
| `Reports/Catalog` | [Catalog.xml](../screen/Marketing/Reports/Catalog.xml) | Inspect `MarketingReportCatalog`. |
| `Reports/DeliveryAnalysis` | [DeliveryAnalysis.xml](../screen/Marketing/Reports/DeliveryAnalysis.xml) | Inspect `ReportOptions`, `DeliveryMeasures`, `EngagementMeasures`, `VariantMeasures`. |

### Segments · MKT-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Segments` | [Segments.xml](../screen/Marketing/Segments.xml) | Redirect kept for old links, to Audiences › Segments; check it lands. |

### SendMessage · MKT-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `SendMessage` | [SendMessage.xml](../screen/Marketing/SendMessage.xml) | Inspect `SendMessageForm`. |

### Sends · MKT-01, MKT-08, MKT-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Sends` | [Sends.xml](../screen/Marketing/Sends.xml) | Open the default child `Sends` and return to the area. |
| `Sends/CampaignDelivery` | [screen/Shared/CampaignDelivery.xml](../screen/Shared/CampaignDelivery.xml) | Dialogs — Retry failures · Render modes — html, qvt, tui |
| `Sends/Compose` | [Compose.xml](../screen/Marketing/Sends/Compose.xml) | Dialogs — Send a test, Attach a file, Remove · Render modes — qvt, html, tui |
| `Sends/ExperimentDetail` | [ExperimentDetail.xml](../screen/Marketing/Sends/ExperimentDetail.xml) | Dialogs — Set up the test, Choose the winner, Release the winner, Edit the setup, Choose again, Remove the test, Edit, Test · Render modes — html, qvt, tui |
| `Sends/MessageTemplateDetail` | [screen/Shared/MessageTemplateDetail.xml](../screen/Shared/MessageTemplateDetail.xml) | Dialogs — Publish, End · Render modes — qvt, html, tui |
| `Sends/MessageTemplates` | [screen/Shared/MessageTemplates.xml](../screen/Shared/MessageTemplates.xml) | Dialogs — New template · Render modes — html, qvt, tui |
| `Sends/RecipientDetail` | [RecipientDetail.xml](../screen/Marketing/Sends/RecipientDetail.xml) | Dialogs — Reconcile, Retry · Render modes — html, qvt, tui |
| `Sends/SendDetail` | [SendDetail.xml](../screen/Marketing/Sends/SendDetail.xml) | Dialogs — Prepare, Request approval, Approve, Release, Resume, Prepare again, Edit topic and sender, Duplicate, Pause, Cancel send, Edit audience, Schedule, Set up an A/B test · Render modes — html, qvt, tui |
| `Sends/Sends` | [Sends.xml](../screen/Marketing/Sends/Sends.xml) | Dialogs — New send · Render modes — html, qvt, tui |

### Settings · MKT-07, MKT-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Settings` | [Settings.xml](../screen/Marketing/Settings.xml) | Open the default child `Index` and return to the area. |
| `Settings/Adoption` | [Adoption.xml](../screen/Marketing/Settings/Adoption.xml) | Inspect `AdoptionRecords`. |
| `Settings/CampaignDefaults` | [CampaignDefaults.xml](../screen/Marketing/Settings/CampaignDefaults.xml) | Inspect `PolicyScope`, `MarketingPolicy`, `PolicyPreviewChoice`, `PolicyPreview`. |
| `Settings/Index` | [Index.xml](../screen/Marketing/Settings/Index.xml) | Render modes — html, qvt, tui |
| `Settings/LeadSources` | [screen/Sales/Settings/LeadSources.xml](../screen/Sales/Settings/LeadSources.xml) | Dialogs — New source, Rename, Map a source, Set |
| `Settings/SendingProfiles` | [screen/Shared/SendingProfiles.xml](../screen/Shared/SendingProfiles.xml) | Render modes — html, qvt, tui |
| `Settings/Vocabularies` | [Vocabularies.xml](../screen/Marketing/Settings/Vocabularies.xml) | Dialogs — Offer a value, End |

### Surveys · MKT-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Surveys` | [Surveys.xml](../screen/Marketing/Surveys.xml) | Open the default child `Surveys` and return to the area. |
| `Surveys/ResponseDetail` | [screen/Shared/SurveyResponseDetail.xml](../screen/Shared/SurveyResponseDetail.xml) | Dialogs — Follow up |
| `Surveys/Responses` | [screen/Shared/SurveyResponses.xml](../screen/Shared/SurveyResponses.xml) | Inspect `ResponseFind`, `ResponseCounts`, `ResponseChoices`, `PublicationResponseList`. |
| `Surveys/SurveyDetail` | [screen/Shared/SurveyFormDetail.xml](../screen/Shared/SurveyFormDetail.xml) | Dialogs — Publish, Rename, Add question, Edit, End · Render modes — html, qvt, tui |
| `Surveys/SurveyDistribution` | [SurveyDistribution.xml](../screen/Marketing/Surveys/SurveyDistribution.xml) | Dialogs — New publication, Publish, New invitation send, Close · Render modes — html, qvt, tui |
| `Surveys/Surveys` | [screen/Shared/SurveyForms.xml](../screen/Shared/SurveyForms.xml) | Dialogs — New (label depends on form type) · Render modes — html, qvt, tui |

### Forms and dialogs supplied by templates

Inspect the shared form or dialog through the listed areas and their activities above. The template owns its fields and layout.

| Source | Consuming areas |
|---|---|
| [ContactRecord.xml](../template/ContactRecord.xml) | Contacts |
| [MarketingAudiences.xml](../template/MarketingAudiences.xml) | Audiences, QuickCreate |
| [MarketingAutomations.xml](../template/MarketingAutomations.xml) | Automations, Campaigns |
| [MarketingCampaigns.xml](../template/MarketingCampaigns.xml) | Campaigns, Home, QuickCreate |
| [MarketingContent.xml](../template/MarketingContent.xml) | Campaigns, Content |
| [MarketingCustomer360.xml](../template/MarketingCustomer360.xml) | Customers |
| [MarketingEvents.xml](../template/MarketingEvents.xml) | Campaigns, Events, QuickCreate |
| [MarketingSegments.xml](../template/MarketingSegments.xml) | Audiences |
| [MarketingSends.xml](../template/MarketingSends.xml) | Campaigns, QuickCreate, Sends |
| [MarketingTracking.xml](../template/MarketingTracking.xml) | Campaigns, Content |

## 4. Verification and design reconciliation

The first activity uses [MarketingSendWalk](../test/client/Marketing/MarketingSendWalk.spec.js) as a fixture and navigation reference. Related scenario sources are [MarketingDispatchScenario](../test/acceptance/Marketing/MarketingDispatchScenario.spec.js), [MarketingSmsScenario](../test/acceptance/Marketing/MarketingSmsScenario.spec.js), [MarketingRegistrationScenario](../test/acceptance/Marketing/MarketingRegistrationScenario.spec.js), [MarketingTrackingScenario](../test/acceptance/Marketing/MarketingTrackingScenario.spec.js). See the [suite inventory](../test/README.md) for other scenarios and the distinction between regression and acceptance.

Use the [framework review method](../../../../../docs/dev/UI-Review.md). Check the main desktop flow at 1920 × 1080 in light and dark themes. Sample keyboard, 1280 px and 390 px where an activity’s layout or controls change. Exercise custom terminal views in the terminal. Capture the measured viewport or terminal width, role, before and after states, and persisted result. For delivery, inspect the captured output. Record a missing device, provider, fixture or renderer against the affected branch.

| Design-only candidates | Disposition |
|---|---|
| Offline event check-in, a branching journey canvas and multi-touch attribution | Deferred in the [implementation record](impl-marketing.md#7-later). Reconcile a subsequently mounted route when the inventory changes. |

## 5. Coverage and findings

| Activity | Current status | Result, evidence and finding |
|---|---|---|
| MKT-01 — Approve and deliver a campaign send | exercised | Three separate Chromium users authored, approved and dispatched the synthetic send. The Completed view reported one sent. Starting from zero, local capture held one matching personalized single-recipient newsletter with its unsubscribe content. MarketingDispatchScenario reconciled a separate uncertain handoff, verified zero duplicate mail for that recipient and kept duplicate bounce counts stable. [Browser or terminal record MKT-01](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-01.json) · [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Live record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-01-delivery.json) |
| MKT-02 — Plan a campaign and check its schedule | exercised / finding | The author requested approval for a $300 campaign running December 5–19. The approver refused and asked for December 21. The author changed the date on the same campaign, resubmitted, and the approver accepted. The decision history retained each step. Campaign detail showed December 5–21. The actual Material and terminal calendars both displayed the campaign on December 5–20 (MKT-UI-002). The earlier December and February calendars showed the seeded send and webinar. [Browser or terminal record MKT-02](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-02.json) · [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Live record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-02-refused.json) |
| MKT-03 — Build an audience with consent | exercised | MarketingImportWalk imported four pending contacts from six rows, identified the malformed and unsubscribed entries, and merged lists with their history. On a second disposable public site MarketingSubscribeHttp subscribed one visitor, kept the confirmation GET safe and applied the explicit preference withdrawal to the intended list only. On import 100000 the audience manager remapped its single INVALID_ADDRESS row using a different column in the same file. Applying that preview filed the matched subscriber as pending. Its public preferences page showed the pending Garden topic; saving the withdrawal ended it, left the mailbox accepted and created no Kitchen membership. [Import and subscriber preferences](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/MKT-03-public.json) [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Browser record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-03-member.json) |
| MKT-04 — Follow one enrollment into Sales | exercised | A published Retail form enrolled its authenticated respondent in the form-answer automation and sent the same answer to one Retail East lead. A staff account holding Marketing author and Retail Sales manager access opened enrollment 100000 and Sales lead 100051; the source was form:100000. Earlier checks covered suppression and selective retry. [Continuation receipt](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/MKT-04-06-joined.json) |
| MKT-05 — Verify a promotion and its published content | exercised | A visitor opened the published campaign landing page. Withdrawing it through the Marketing publication control removed the same destination. A separate anonymous request to /marketing/pages/spring returned HTTP 200 with its published text before its end time and HTTP 404 without that text after expiry. [Continuation receipt](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/MKT-05-public-expiry.json) |
| MKT-06 — Register an attendee and collect a response | exercised | The same confirmed webinar attendee received the survey invitation and answered it. The events manager checked the participant in twice and only one attendance row was stored. The analyst could open Responses. Once the author closed the distribution, the public form was unavailable and the saved answer count stayed unchanged. [Continuation receipt](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/MKT-04-06-joined.json) |
| MKT-07 — Explain campaign performance | exercised / finding | For one populated send the administrator saw 1 prepared, 1 handed off and 1 accepted. The analyst saw the same totals without a send link. The administrator’s link pointed at another host and failed (MKT-UI-001). Through Sends → Every state, the administrator reopened the same send and its recipient, showing one attempt and Sent. Also observed the empty period, report defaults and a matching-store campaign report. MarketingReportsScenario reconciled four reports to orders, events and recipients. [Browser or terminal record MKT-07](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-07.json) · [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Browser record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-07-drill.json) |
| MKT-08 — Release the winner of a send experiment | exercised | MarketingExperimentScenario used a one-hour observation setting and separate author, approver and dispatcher actions. It checked both sample deliveries, withdrawal before winner dispatch and no additional delivery on repeated release. [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Browser record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-08-detail.json) |
| MKT-09 — Respect SMS consent at dispatch | exercised | The administrator bound the Retail SMS number. The approver saw one segment for two recipients and the dispatcher released the send. The original provider-refusal scenario passed. In a separate four-feature replay with an accepting loopback provider, Ana and Ben each generated one personalized submission, both reached Sent, and unconsented Cy generated none. Ana’s STOP excluded her on the next send. The no-number organization could still create email. A handset receipt is outside this local exercise. [Browser or terminal record MKT-09](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-09.json) · [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Live record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-09-profile.json) |
| MKT-10 — Follow a campaign link to its reported visit | exercised | MarketingTrackingScenario followed the synthetic public destination, counted repeat visits once, identified a consenting recipient’s click and kept a refusing recipient anonymous. The same Spring garden launch campaign was selected and run in the analyst’s Campaign performance UI. Its separate local demo had no attributed visits. The initial author’s public destination and QR-link record are preserved. [Browser or terminal record MKT-10](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-10.json) · [Scenario results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/scenario-results.json) · [Browser record](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-10.json) |
| MKT-S — Supporting inspection | exercised | The campaign author uploaded a 59-byte file on Spring; the analyst could read the attachment and had no upload control. The audience manager opened both a mapped and an unmapped business address from Maya’s record. Download returned the exact bytes, and dismissing each map returned to the original contact. [File and reader check](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/MKT-S-files.json) · [Address dialogs](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/MKT-S-map-dialogs.json) |

**MKT-UI-001 — P2, fixed December 5 (dfebb340, d68bf55a); verified in Material and MarketingReports.** On Delivery analysis the Marketing administrator’s populated send link resolves to host `marketing` and path `/Sends/SendDetail`, outside the running application. It cannot open the send. The analyst correctly receives plain text for the same row. The administrator can use Sends → Every state to open the same record and its recipient. The report uses the rooted screen destination as a plain URL. Retain the staff shell when constructing this link. The send link, and Campaign performance’s and Attribution’s campaign links, now go through the screen URL resolver instead of a plain URL. [Observed link, screen and workaround](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-07.json).

**MKT-UI-002 — P2, fixed December 5 (mr-mantle f81b80e6, 83a9f8bc); verified in Material, the terminal, MarketingCalendar and Campaigns.** Campaign edit labels the end date “Through,” and the approved campaign detail showed December 5 through 21. December 21 had no campaign on either the Material or terminal calendar. December 5–20 each showed the campaign. The calendar treats a midnight end as exclusive. Align the field and range wording with the calendar, or include the selected last day consistently. Mantle’s calendar now runs a campaign window through the day of its thru date, its Through day, for the Material and terminal calendars and the projected collection alike; a one-day campaign, From and Through the same day, is saved and approved, and Home’s Upcoming names a campaign’s end all through its last day. [Decision history and day-by-day calendars](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/MKT-02.json).

**December 5, R8 links follow-up.** Marketing's remaining literal /qapps paths are screen paths (8ccd10be): the
Newsletters and Segments redirects go to the resolver's path of Sends and Audiences › Segments; the shared
SendingProfiles' fix places link //Admin/Protocols/MailRelays, //Comms/Settings/MailAccounts and //system/Voice/Numbers;
the shared CampaignDelivery's Mail queue links //Admin/Protocols/MailQueue; Contacts' ContactDetail takes its own path
from sri.buildUrl('.'). The redirects were checked by a render from the webroot that is not kept; no regression render
shows them, the fix places or the Mail queue. Left: the device context's webBase, the eventUrl the campaign calendar
passes to Mantle, and the Marketing services' /qapps URLs; the report prints of batch E (d53ede7b) were not redone;
All four prints were opened in the December 5 release retest. MKT-UI-004 records the Material bookmark results.

## 6. Batch record

December 4, 2026 — Source inventory and activity preparation only. For each live batch record its date, revision, actors, activity IDs, evidence location, findings, and any blocked or partial continuations.

### December 4 live batch

The customer-operations review used mr-boss `e8a8f1d9`, framework `5ecb33cae` and the disposable server on port 8191 with captured mail. The MarketingSendWalk regression walk passed in headless Chrome at 1280 × 1000 as marketing.author, marketing.approver and marketing.dispatch. The [run summary](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/golden.log) and [named walk result](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/golden/TEST-mr-boss.client.MarketingSendWalk.xml) identify the observed path. Other modes and recovery branches remain open where the activity ledger names them.

Role-specific Chrome sessions used the same disposable database. Each linked browser record gives its login, route, viewport and observed steps. Names and values are demo data. A worklist or configuration screen viewed without performing the activity is marked inspected. Material evidence is at 1920 × 1080 unless the record says otherwise.

The real terminal client opened [campaign calendar at 120 × 40](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/MKT-02-terminal.txt). The captures show the controls and renderer text at that width. The remaining terminal interactions are open.

[Customer operations evidence index](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/customer/manifest.md).






### December 4 continuation after the first checkpoint

The result rows above distinguish direct Chrome and terminal observations from individually named screen and service scenarios. The [continuation manifest](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/customer/manifest.md) records revisions, fixtures, renderer scope, unsuccessful setup attempts and outstanding branches.

### MKT-UI-003 · P1 · fixed and verified

Marketing’s automation editor and new-draft form omitted Form answered and its publication selector. Approval refused the draft because the selected publication had been discarded. Both forms now offer Marketing publications in the author’s organization and save the selected publication. On retest one signed-in visitor’s answer enrolled that person and sent one lead to Retail East. The regression covers creation, editing and the selected publication under a different organization. A December 5 review moved the email templates’ comment in `Marketing.js` back above its own choice source and gave the publication choices a comment of their own (5b69331a). [Joined workflow and regression](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/MKT-04-06-joined.json).

## Release retest · December 5, 2026

**MKT-UI-001 (P2), verified.** The Marketing administrator opened Garden newsletter, November from Delivery analysis and Spring garden launch from Campaign performance, then returned to each report using Back. From Attribution, the administrator followed the order-backed Spring garden launch row to that same campaign. [Attribution drill](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-001-attribution.json). The analyst saw the populated send as plain text. The administrator opened the print views from all four Marketing reports in separate windows. [Links, Back and prints](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-001-follow.json) · [Analyst](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-reader.json)

**MKT-UI-002 (P2), verified.** An author created a December 5–21 campaign and a December 21-only campaign. On December 20 the Material calendar showed the longer campaign alone, on December 21 both, and on December 22 neither. The real terminal agenda displayed December 5 to 21 and December 21 respectively. The author requested approval for the one-day campaign and the approver reopened it as Approved. The CalendarDavServices projection returned December 22 as the exclusive iCalendar end for both date ranges. [Projected events](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-002-projection.json). [Three Material days](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-002-calendar.json) · [Terminal agenda](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-002-terminal.json) · [One-day approval](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-002-approval.json)

**MKT-UI-004 (P2), fixed and verified December 5.** Before the fix, marketing.admin opened either former bookmark (`/qapps/Marketing/Newsletters` or `/qapps/Marketing/Segments`) and saw an empty Material page after loading. The actions request returned a redirect while the address and work area stayed on the bookmark. Each Standard URL returned 302 to its destination. Opening either destination directly in Material displayed its populated list. [Routes and HTTP results](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-004-bookmarks.json) · [Empty Material bookmark](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-bookmark-Newsletters.png)

**R8 owner links.** On the November send, John Doe followed Mail queue into Admin. From the selected Retail sending profile he followed its relay readiness link into Admin’s Mail relays. The Marketing administrator opened the same send without the operations-only queue link. Both users opened Maya’s contact details. [Owner destinations](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-owners-john.doe.json) · [Marketing role](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/coordinator/MKT-owners-marketing.admin.json)

**MKT-UI-004 fix verification.** The two bookmark screens now return a redirect on their first Material screen request (205 with the canonical destination). The Marketing administrator opened Newsletters and saw the populated Sends list, then opened the old Segments bookmark and saw the populated audience segments. Standard still returns 302 for each route. The author reached their permitted send list; both the bookmark and the direct Segments URL enforced the same audience permission. The MarketingBookmarks regression checks all four redirect responses. [Administrator](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/coordinator/MKT-bookmarks-marketing.admin.json) · [Author](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/coordinator/MKT-bookmarks-marketing.author.json) · [Regression](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-fixes/coordinator/named-checks.json)

## Activity branch audit · December 5, 2026

All ten numbered Marketing activities have a primary receipt. MKT-S now has a complete campaign file round trip and both contact map outcomes. MKT-03 now links the same corrected row, subscriber, list and public withdrawal. MKT-09’s provider capture is local; physical handset delivery was outside the fixture.

[Individual scenario and regression results](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/commercial/current-feature-results.json).

## Fix review · December 5, 2026

A review of the December 5 fix commits against the application practices, the testing skill and the UI review method (fix a shared cause in its owning layer) left these follow-ups. The fix commits each finding names are the original corrections; the follow-ups do not change the behavior verified above unless the entry says so.

- **MKT-UI-004** fixed in mr-boss `1f3bcae0` with a fallback link in each redirect screen. The cause was the framework's: a screen whose widgets element is empty counted as a subscreens placeholder and was served as a static template, so its `always-actions` redirect never ran. The framework now renders such a screen (`223ecc7ac`), and the two redirect screens have empty widgets again (mr-boss `d7364dee`); MarketingBookmarks passes. The redirects stay: the UI review method keeps routes and records the compatibility handling, here the legacy bookmarks.
