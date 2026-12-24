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
