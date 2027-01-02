# Upgrading an existing database

BOSS's groups and what they open (`data/BossSetup*.xml`, `data/BossAccountingSetupData.xml`) are initial data
(`seed-initial`), so that a seed load does not undo an administrator's changes to them. A database made before one of them
changed gets the change only by loading its file; one made before December 2026 needs all of them ([Run-Deploy](../../../../../docs/Run-Deploy.md)
has the order). A new database needs nothing. See also Mantle's notes (mr-mantle
`docs/Upgrading.md`) and Marble's (mr-marble `docs/Upgrading.md`).

## Stock requests and the lists of choices (January 2027)

No file to load. What works differently:

- A stock request is submitted and cancelled by who raised it or by a stock planner, and completed by the move role or a stock planner.
- Supplier360 in Manufacturing and in Warehouse opens a supplier of the user's organizations or a shared one (`_NA_`), as in
  Purchasing. One with no owner opens there only for an administrator of every organization: give it an owner.
- The products and categories offered for inspections, counts, transfers, approval steps and return policies are those of the user's
  organizations, the shared ones and those with no owner.

Mantle's side, with who reaches supply plans, dispositions and equipment places: mr-mantle `docs/Upgrading.md`.

## A business alert by email (December 2026)

A user may choose email for **Business alerts** in Settings, Notifications, which the alert's topic had no message for. Load its
file, with the server stopped:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData12DeliveryAlertsAndFlows.xml
```

It writes the file's topics, templates and grants as shipped, so redo a deployment's own changes to those rows afterwards. The same
page now lists the notices of chat, shared locations, vault members, report alerts, a full mail account and an ending fixed term,
which needs no file.

## Work orders without a work center (December 2026)

A work order's operation is no longer scheduled at a work center that only the routing's draft names. One without a work center is
not on the schedule, and the work order's Operations say so and what to do.

A routing is released only when each of its operations has a work center or the new tick **Needs no work center**. How to find
these orders and routings, and what to do with a release that waits for approval: mr-mantle `docs/Upgrading.md`.

## All day events that repeat (December 2026)

The repeat of an all day event was not made from the event's own day. Weekly with no weekday chosen repeated on Saturday, monthly on
the 1st, or on the first or last Saturday. It is made from its day now, and what was saved before stays as it is. To find these, look
in Tools, Data at `mantle.work.effort.WorkEffortAndRecurrence` with `allDayStart` not empty: an `rrule` with `BYDAY=SA`, `BYDAY=1SA`,
`BYDAY=-1SA` or `BYMONTHDAY=1` may be one. Open the event and save its repeat again. For a weekly
one, first choose the right weekday in place of Saturday.

## The registrations of a cancelled event (December 2026)

**Cancel its registrations**, on the registrations of a cancelled event, runs in the background and needs a grant of its own
(`BOSS_SVC_MARKETING_EVENT_MANAGE`), for Marketing's events managers and its administrator. Without it the step says that it is
not authorized and changes nothing. With the server stopped, load the two files:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupServiceGrantsData.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupZRoleRegistry.xml
```

They write their groups' grants as shipped, so redo a deployment's own changes to those rows afterwards.

## Who confirms for a mailing list (December 2026)

A list's setting **The person confirms each request** now holds for the people whom staff add, and for a list with no policy: staff
accept nobody there, and the list's confirmation message asks them (mr-mantle `docs/Upgrading.md`). Look at each list's page after the
upgrade: it says in its policy box what keeps it from asking. Choose **Staff may accept with evidence** on a list for which staff
go on accepting. **Ask to confirm**, on a member's page, needs `BossSetupServiceGrantsData.xml` loaded, as above.

## A project's client and an organization's own settings (December 2026)

A client's contacts in Projects find none of an organization's settings, campaigns, forms, messages, people's records and the
like, which no page of theirs shows (`BOSS_PROJECT_CLIENT`). What a client does there still sends its notices. Load the file,
and Mantle's organization filters with it (mr-mantle `docs/Upgrading.md`), with the server stopped:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData02Projects.xml
```

It writes the file's groups, permissions and grants as shipped, so redo a deployment's own changes to those rows afterwards.

## Bundles only an access administrator gives (December 2026)

These bundles are given, and the sign-in of who holds them (email address, username, password reset, second factor, end of
access) is changed, only by somebody with the access management permission (`ADMIN_ACCESS_MANAGE`), no longer by an identity
operator: `BOSS_ACCOUNTING_AP`, `_PAYROLL`, `_TREASURY`, `_TAX` and `_APPROVE`; `BOSS_PEOPLE_MANAGER`, `_HR`, `_PAYROLL`,
`_PAYROLL_APPROVE`, `_DEVELOP`, `_CASE` and `_INSIGHTS`. `BOSS_PEOPLE_INSIGHTS` counts as sensitive too: an access
administrator does not give it to their own account.

- Decide who gives these before you upgrade: an identity operator's proposal or invitation with one of them is refused, and
  so is the operator's help to a payroll or HR user who cannot sign in. The memberships people have stay.
- An invitation sent before the change with one of these bundles by an operator without the permission is refused when it is
  accepted: send it again as an access administrator.
- With the server stopped, load the three files:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData08CapabilityRegistry.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData14PeopleAccess.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupPeopleReportData.xml
```

A bundle of your own that opens such work gets the same with `delegablePermissionId="ADMIN_ACCESS_MANAGE"` on its
`CapabilityBundle`.

## A person who works for two organizations (December 2026)

In Admin, Login as for a person who works for two organizations on one server, and every change of such a person's groups (a hire's
too), need an administrator of both or the permission `ADMIN_IDENTITY_GLOBAL` (`ADMIN` holds it), as an invitation does (the owner's
decision of December 2026); an administrator of one organization goes on doing both for the people who work only there. Nothing is
to load.

## A shared customer's or supplier's contact information (December 2026)

The addresses, phone numbers, emails and web addresses of a customer or supplier that every organization shares (owned by none)
are now also corrected by a holder of the edit permission of its roles (`SALES_ACCOUNT_EDIT`, `SUPPLIER_PROFILE_EDIT`), as its name
and details are (the owner's decision of December 2026): only while it has no user account, works for none of the organizations and
has no role but a customer's or a supplier's. Its ID numbers, relationships and files stay a contact administrator's. Nothing is to
load.

## The payments a run's bank file left out (December 2026)

**Release the payments left out** and **Write a new bank file** on a payment run need the grants of their services: with the server stopped, load
`data/BossAccountingSetupData.xml` as shown under A project's Requirements tab. A new database needs nothing.

## A project's purchase requests (December 2026)

In Projects, an organization's purchase request is given its assignee, or none, by its requester or a buyer (`PURCHASE_ORDER_EDIT`),
as in Marble and in Purchasing (the owner's decision of December 2026); so are its customer, project and type, until it is approved.
Requester is who filed it and anyone named on it, so its assignee may hand it on.
Whoever triages the project's requests still sees it and changes its priority and due day, but Assign is not offered to them, and a
bulk assign names each request it left. Nothing is to load; a project's lead who should assign purchase requests needs a buyer's group.

## A project's Requirements tab, and outside access on accounting's pages (December 2026)

With the server stopped, load the four files:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData02Projects.xml
moqui load location=runtime/components/addon/mr-boss/data/BossAccountingSetupData.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupOperationGrantsData.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData14PeopleAccess.xml
```

- `BossSetupData02Projects.xml` keeps the Requirements tab of a project to its staff (`BOSS_PROJECTS_INTERNAL`). Until it is
  loaded a client's contacts still open the tab.
- `BossAccountingSetupData.xml` opens to accounting (`BOSS_ACCOUNTING_ACCESS`) the services of Outside access on a customer's
  and a supplier's page: the list of the contacts who sign in for the record, and End access. Until it is loaded somebody whose
  only access is accounting's does not see the list there. It also opens the approval of a payment by a second person, and
  the notice of a payment that waits for one.
- `BossSetupOperationGrantsData.xml` lets the approver of a payment approve it. An organization that sets no amount for the
  second person's approval does not need it yet.
- `BossSetupData14PeopleAccess.xml` gives the notice of the groups a person lost with a move to another organization its
  link to the account. Until it is loaded that notice opens a page without a record.

Each load writes the file's groups, permissions and grants as shipped, so redo a deployment's own changes to those rows
afterwards. The rows with the earlier names stay beside the new ones and do no harm.

## Changing one's own password, and Revoke all access (December 2026)

Nothing to load; what staff and administrators see changes.

- Commons › Settings › Account offers, ticked, to end a person's login keys, app passwords, connected AI clients and
  mesh radios when they change their password. Whoever wants to keep them unticks it; otherwise their apps, sync clients
  and radios are signed in or linked again. SSH keys and desk phones stay either way.
- Admin › Users, "Revoke all access" ends, with the sign-ins and keys of the account, the monitoring ingest keys it made
  and every file link, chat invite and call link it shared, and what was mailed to the person and not used yet: a reset
  password, codes, open invitations. A server that reports with such a key goes silent until it has a new one, and guests
  lose the links. The question names them before, and the answer counts them after. Mail a password reset after it, not
  before.

## A case's internal notes outside Customer Service (December 2026)

The internal notes and messages of a support case show only to people who may open the case in Customer Service, to the
members of its queue's service team and to the person it is assigned to (the owner's decisions of December 2026): in Commons, on its
card in a channel and in its Chatter panel anywhere, in the search and in notices. Any other colleague of the same organization sees
the rest of the request, their own notes and the messages sent to them. Somebody who has to read the notes needs Customer Service and
the case's queue, a place in the queue's service team, or the case assigned to them. The team and the assignee need no Customer Service
permission for it; in a restricted queue the assignment alone is not enough. A person mentioned in a note who does not read it is told
who mentioned them, without the case, as before.

The rule is registered by seed data, so load it with the server stopped (`moqui load types=seed`), and index the requests again (mr-mantle
`docs/Upgrading.md`).

## Commerce shows no internal notes of a case (December 2026)

A case's page in Commerce lists what was said with the customer, and Commerce opens no notes and files panel of a request.
The case's internal notes and messages are read in Customer Service, and by the queue's service team and the assignee in
Commons too. Store staff can still write an internal note in Commerce, for the people who work the case.

## A part of a case goes to another team's queue (December 2026)

Nothing to load. In Customer Service, **Split into a new case** and **Open a follow-up case** offer every queue of the case's
organization, also one whose team the agent is not in and a restricted one. Who does not see the new case stays on the first
one, which says to which queue the part went. Moving and assigning a whole case is as before. A follow-up asks for a type
when the queue does not take the earlier case's. More in mr-mantle `docs/Upgrading.md`.

## A separation closes the account (December 2026)

**Close their account** in People's Separation is ticked at first (mr-mantle `docs/Upgrading.md`). Untick it for somebody who
goes on signing in, such as a customer's contact.

## A draft of release notes says what it leaves out (December 2026)

A release's draft names no Restricted item, whoever makes it (mr-mantle `docs/Upgrading.md`). The page and the message of
**Generate draft** say how many were left out; the project's team adds a line by hand where the readers may know of one.

## Labels of another organization's project (December 2026)

One who manages a project finds its owner's labels in the project's lists, dialogs and items, whichever organization owns it,
and an import they run makes the labels it lacks for that owner (mr-mantle `docs/Upgrading.md`). Settings, Labels still lists
those of the user's own organizations.

## The server's seal and a new root key (December 2026)

An existing `seal.json` is read as it is, and there is nothing to do at the first start. In a cluster, start every member on the
new build before the next `moqui operator rotate-root`: an earlier build refuses the `seal.json` a new root key leaves for its first
minutes. After it, export the recovery bundle at once (`moqui operator export-seal`), since the one from before no longer opens
the database, and restore each other member from the new one (mr-moqui `docs/Run-Deploy.md`).

## Rotations that wait for an approval (December 2026)

In an environment with machine access, a Docker host or image repository that changed no longer holds back the whole nightly rotation
of managed credentials: only those of the database or search server there wait, and one approval lets them go on. The administrators
are told, and again after `manage@rotate-retry-days` (7) while it waits; the log has a warning each night. The next start adds the
column that keeps this. The notifications of managed instances (`InstanceRotationWaiting`, `InstanceRotationFailed`,
`InstanceUnsealApproval`, `InstanceUnsealRefused`, `InstanceLinkAddress`) now reach everyone they are sent to who has not turned the
topic off; before, only those who had turned it on. Their topics are seed data (`moqui load types=seed`; mr-moqui
`docs/Run-Deploy.md`, Rotation).

## Repositories: who merges, runs made again, and pipelines of drives (December 2026)

Rules of the framework's git server that a user of Projects, Code may notice from the day of the upgrade. No data has to change.

- A branch rule with a user group that pushes directly and no required approval: only a member of the group merges into the
  branch. To let others merge, ask for an approval in the rule, or add them to the group.
- A branch rule with protected files (Settings, Branch rules of a repository) and no user group for them: a lead of its projects,
  or an administrator, approves a merge request that changes one, never its author. Before, such a merge request did not merge. To
  keep the approval to fewer people, name a user group in the rule.
- A pipeline run made again gets the protected secrets only when the first run was protected and its branch or tag still leads to
  its commit. For another commit start a new run on the branch.
- The repository of a drive or of a wiki space runs no pipelines until an operator with `GIT_CI_ADMIN` turns them on for it
  (Tools, Git repository, or `pipelinesEnabled` of `update#GitRepository`).
- Any import over `http` or `https` goes to public addresses only: one from an address that a user gives, one from the
  repository's own stored address, and the update of a component from the address it came from, on a development or test server
  too. Where the git server is in the server's own network, set `git-server@webhook-private-network` to true, which opens that
  network to webhooks and mirrors as well (mr-moqui `docs/security/Attack-Surface-Git.md`).
- A fetch from another server (an import, a mirror, a component) ends with an error after two hours or 8 GiB. For a larger
  repository, whose first fetch takes it whole, raise `git-server@remote-fetch-max-seconds` and `remote-fetch-max-bytes`.
- Each pipeline builds its caches once more after the upgrade: a trusted run that finds none stores them again. An untrusted
  run of a merge request stores none, so it builds without them until a run on an unprotected branch, which found none to
  restore, has stored one. In a repository with a protected `main` untrusted runs mostly build without caches.
- A job of a protected run is run again only while the branch or tag still has the run's commit.

Drives:

- One copy, or move to another drive, takes at most 100,000 files and folders, 32 deep, and 4 GB. Past that nothing is copied,
  and a message names the limit; copy a larger tree in parts.
- The sizes in the list of drives are left empty where a tree is too large to add up in a few seconds. A drive with a quota
  takes no new files while its size cannot be counted, as with over a million files and folders: divide it, or take off its quota.

## A client's contacts find nothing of customer service's own records (December 2026)

`BOSS_PROJECT_CLIENT` has rules for customer service's settings and for what the staff alone have of a case (its relations to other
cases, clocks and their events, warranty decisions, the follow-up of its feedback): a client finds none. No page of a client showed
them. With the server stopped, load the file:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData02Projects.xml
```

It writes that set and the project groups as shipped, so redo a deployment's own changes to them afterwards. Load Mantle's organization
filters too (mr-mantle `docs/Upgrading.md`).

## Store-limited staff and clients under the rules of sales, marketing and stores (December 2026)

Mantle's organization filters cover the parts of sales, marketing, message and store records now (mr-mantle `docs/Upgrading.md`). For
Commerce's store-limited staff `COMMERCE_STORE` holds the parties of a group of stores to the groups that have one of their stores now, and
a store's promotion codes, feeds, approvals, themes and reviews' images to their stores. `BOSS_PROJECT_CLIENT` lets a client find
their own membership of a list, and nothing of a list's policy and links or a store's promotions, feeds, approvals and themes; no page
of a client showed them. With the server stopped, load both files, and Mantle's with them:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData02Projects.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData06CommerceAndAdmin.xml
```

They write those sets and their groups as shipped, so redo a deployment's own changes to them afterwards.

## Another person approves a raise of a budget (December 2026)

A revision that raises an approved budget's total waits on the budget until a finance approver who wrote none of it approves it, and
other decisions ask for a second person too (mr-mantle `docs/Upgrading.md`, What waits for another person now). With the server
stopped, load the grants and the links of the notices, after Mantle's file:

```
moqui load location=runtime/components/addon/mr-boss/data/BossAccountingSetupData.xml
```

It writes Accounting's groups and topics as shipped, so redo a deployment's own changes to them afterwards.

## Flow maps from process stories (December 2026)

Insights' flow editors make a flow map from a process story of the server's components. The new operation and the
framework's permission to read those stories (`HEMP_STORY_VIEW`) are in the setup data: until it is loaded, a flow editor
finds an empty list that says which permission is missing. With the server stopped, load the framework's permission first,
then the flow editors' grants:

```
moqui load location=runtime/components/base/framework/data/SecurityTypeData.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData12DeliveryAlertsAndFlows.xml
```

They write their permissions and groups as shipped, so redo a deployment's own changes to them afterwards. No map that
exists changes.

## The notice of a high priority order opens the order (December 2026)

It named a page of an app that is not there. The Sales setup data has the link now:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupSalesData.xml
```

It writes the setup rows of Sales as shipped, so redo a deployment's own changes to them afterwards.

## The notice of a customer's invoice to approve opens the invoice (December 2026)

A customer's invoice or credit that waits for another person is sent to who may approve it. Mantle has the notice's topic, and the
Accounting setup data its link. With the server stopped, load both, in this order:

```
moqui load location=runtime/components/addon/mr-mantle/data/15-seed-initial/Accounting.xml
moqui load location=runtime/components/addon/mr-boss/data/BossAccountingSetupData.xml
```

They write Accounting's groups and topics, Mantle's accounting jobs and its payment reminder's email as shipped, so redo a deployment's
own changes to them afterwards.

## The notice of what was decided on a quote opens the quote (December 2026)

Who asked for a quote's approval, and its owner, are told what was decided and why. Mantle has the notice's topic, and the Sales setup
data its link. With the server stopped, load both, in this order:

```
moqui load location=runtime/components/addon/mr-mantle/data/15-seed-initial/Notifications.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupSalesData.xml
```

They write Mantle's topics and email templates and the setup rows of Sales as shipped, so redo a deployment's own changes to them
afterwards.

## The CAPTCHA of the public request form needs both keys (January 2027)

A form that asks for a CAPTCHA now refuses requests while the `reCAPTCHA.site.key` preference is set and `reCAPTCHA.secret.key` is
not. Set both, or neither (the CAPTCHA is then not asked). Projects, Settings, Intake says when a key is missing.

## The notices of a refused purchase approval and payment, and of an ended page review, open the record (January 2027)

Who asked is told that the approval of a purchase or the validation of a payment was refused, and why; who was asked to review a landing
page is told when its text was saved again. Mantle has the topics, and BOSS's setup data their links. With the server stopped, load, in
this order:

```
moqui load types=seed
moqui load location=runtime/components/addon/mr-mantle/data/15-seed-initial/Purchasing.xml
moqui load location=runtime/components/addon/mr-mantle/data/15-seed-initial/Accounting.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData05PurchasingAndCustomerService.xml
moqui load location=runtime/components/addon/mr-boss/data/BossAccountingSetupData.xml
moqui load location=runtime/components/addon/mr-boss/data/BossSetupMarketingData.xml
```

The seed load brings the topic of the ended review: with BOSS's link alone that notice reaches nobody. The files write their topics,
jobs, settings and grants as shipped, so redo a deployment's own changes to them afterwards. Mantle's Accounting.xml also starts the job
that removes the gateway cards of ended payment methods, those that ended long ago in its first run: mr-mantle `docs/Upgrading.md`.
