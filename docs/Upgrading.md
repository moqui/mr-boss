# Upgrading an existing database

BOSS's groups and what they open (`data/BossSetup*.xml`, `data/BossAccountingSetupData.xml`) are initial data
(`seed-initial`), so that a seed load does not undo an administrator's changes to them. A database made before one of them
changed gets the change only by loading its file. A new database needs nothing. See also Mantle's notes (mr-mantle
`docs/Upgrading.md`) and Marble's (mr-marble `docs/Upgrading.md`).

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
  and every file link, chat invite and call link it shared. A server that reports with such a key goes silent until it
  has a new one, and guests lose the links. The question names them before, and the answer counts them after.

## Commerce shows no internal notes of a case (December 2026)

A case's page in Commerce lists what was said with the customer. The case's internal notes and messages are read in Customer
Service only, and Commerce opens no notes and files panel of a request. Store staff can still write an internal note there,
for the people who work the case. Somebody who has to read them needs Customer Service.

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
