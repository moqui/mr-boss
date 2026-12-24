# Upgrading an existing database

BOSS's groups and what they open (`data/BossSetup*.xml`, `data/BossAccountingSetupData.xml`) are initial data
(`seed-initial`), so that a seed load does not undo an administrator's changes to them. A database made before one of them
changed gets the change only by loading its file. A new database needs nothing. See also Mantle's notes (mr-mantle
`docs/Upgrading.md`) and Marble's (mr-marble `docs/Upgrading.md`).

## A project's Requirements tab, and outside access on accounting's pages (December 2026)

With the server stopped, load the two files:

```
moqui load location=runtime/components/addon/mr-boss/data/BossSetupData02Projects.xml
moqui load location=runtime/components/addon/mr-boss/data/BossAccountingSetupData.xml
```

- `BossSetupData02Projects.xml` keeps the Requirements tab of a project to its staff (`BOSS_PROJECTS_INTERNAL`). Until it is
  loaded a client's contacts still open the tab.
- `BossAccountingSetupData.xml` opens to accounting (`BOSS_ACCOUNTING_ACCESS`) the services of Outside access on a customer's
  and a supplier's page: the list of the contacts who sign in for the record, and End access. Until it is loaded somebody whose
  only access is accounting's does not see the list there.

Each load writes the file's groups, permissions and grants as shipped, so redo a deployment's own changes to those rows
afterwards. The rows with the earlier names stay beside the new ones and do no harm.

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
