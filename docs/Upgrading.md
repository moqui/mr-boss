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

## Repositories: who merges, runs made again, and pipelines of drives (December 2026)

Rules of the framework's git server that a user of Projects, Code may notice from the day of the upgrade. No data has to change.

- A branch rule with a user group that pushes directly and no required approval: only a member of the group merges into the
  branch. To let others merge, ask for an approval in the rule, or add them to the group.
- A pipeline run made again gets the protected secrets only when the first run was protected and its branch or tag still leads to
  its commit. For another commit start a new run on the branch.
- The repository of a drive or of a wiki space runs no pipelines until an operator with `GIT_CI_ADMIN` turns them on for it
  (Tools, Git repository, or `pipelinesEnabled` of `update#GitRepository`).
- An import from an address that a user gives goes to public addresses only, for `http` as for `https`. For a git server in the
  own network set `git-server@webhook-private-network` (mr-moqui `docs/security/Attack-Surface-Git.md`).
- The sizes in the list of drives are left empty where a tree is too large to add up in a few seconds.
