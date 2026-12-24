## Projects overview

Projects holds an organization's project work: the projects and their teams, the work items, requests, code, time,
staffing and billing. A project has a key of one to eight letters or digits, and its work items are numbered from it
(**IRON-12**); the key is also what commit messages and branch names name.

### Who uses it

- **Team members** work on projects: their work items, requests, code reviews and their own time. They see the team
  planner and the reports without money.
- **Project managers** also make projects, manage the team, approve timesheets and allocations, bill the work and keep
  the settings. Work item import, Billing and Settings are theirs only; the menu leaves them out for the team.
- **Client contacts** are people of a client with a sign-in. They see only the shared part of their own projects:
  the status updates posted for them, the work items shared with them, milestones, their requests and invoices.
  They raise and cancel their own requests, send messages to the project's people and decide the milestones they
  approve. They change nothing else and see no other app.

A team member sees the projects open to everyone in the organization and those they are on. A project kept to its
members (Work group) is seen only by its members.

### Home

Home shows what the user has waiting:

- **My open items**, **Due this week**, **Overdue**, **Reviews waiting** (merge requests asking for the user's review)
  and **My hours** (this week's hours against the working hours, with "submitted" or "approved" once the week's
  timesheet is). Each number opens its list.
- **My work items**: the next ten assigned to the user, by due date then priority, each with **Start timer**.
- While a timer runs, a strip at the top shows the work item and the elapsed time, with **Stop** and **My time**.
- **Recently changed in my projects**, and the user's projects with their status, health and progress.

Managers also get **Approve time** (submitted timesheets), **Allocation requests**, **At risk** (open projects whose
health is At risk or Off track, or whose numbers warn), **Milestones** (due in the next 14 days) and, for those who
manage money, **Unbilled**. The **Approvals** block lists the weeks and allocations waiting for them, and two charts
show the hours by project over the last four weeks and the unbilled amount by client, each with a **Table** of its
figures.

A client contact's Home has **Open requests**, **Waiting for your reply**, **Waiting for your approval**,
**Milestones in 30 days** and **Invoices due**, with their projects, open requests, the team's recent replies and
**New request**.

A user on no project sees **Get started with Projects**, with Create a project and Import work items for managers.

### Quick create

The **+** menu of the header, and the shortcuts on Home, offer:

- **Work item**: project, type, title, assignee (or **Assign to me**), priority, due and, where the project uses
  sprints, the sprint. **More options** goes on in the full
  [New work item](Work-Items.md#new-work-item) form with what you typed.
- **Log time**: work item, day, hours, **Billable**, work type and **What was done**.
- **Project** (managers): name, key, client and template. The maker is the project manager and the project is seen by
  everyone in the organization; both change in the project's settings. **More options** opens the full New project
  steps.

A work item made on a project's screen takes that project.

### Keys

In Projects, `g w` opens Work items, `g b` the Backlog, `g r` Requests, `g o` Code and `g t` My time; `c` creates a
work item. The palette (Ctrl+K) opens a project, work item or request by its key, finds repositories and merge
requests (`!12`), and has New work item, New project, Log time, My time and Team planner.

### Today and notifications

The Today panel shows the running timer with Stop, merge requests waiting for review, older weeks still to submit,
and new requests waiting for triage in the projects the user triages. Notifications tell of assigned work items,
project status updates, reviews, requests, timesheets to approve, returned and approved, missing time and
allocation decisions.
