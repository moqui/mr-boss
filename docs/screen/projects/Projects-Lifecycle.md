## Projects: creating, team, health and status

A project holds a piece of work: its work items, team, plan, requests, code, documents, time and money. Its **key**
(one to eight letters or digits) numbers its work items and cannot change. A project under another one is a
sub-project; the one above it is its program.

### The project list

**Projects** lists the projects you see, by **Active** (Approved and In Progress), **Mine**, **Planned**, **On hold**,
**At risk**, **Completed**, **Closed** and **All**. **Show sub-projects** indents each program's sub-projects under
it. The board groups the projects by status, and a manager drags one to move it. **Timeline** shows the same projects
as bars with their milestones and releases. Managers may select projects to **Set manager**, **Put on hold** or
**Close** them; closing completes first those not complete. Templates are not listed here.

### Making a project

**New project** opens five steps:

1. **Start**: a template or a blank project, the name, the key (empty takes it from the name), purpose, client (empty
   for an internal project), project manager, start and target dates, who sees it (everyone in the organization, or its
   members only), program and description. **Next** makes the project, In Planning, so leaving the steps keeps it as a
   draft. **Create now** takes the template's or the default settings for the rest.
2. **Team**: members with their roles; hours a week allocates them.
3. **Modules and code**: the modules, estimates in hours or story points, the work item flow (Default, Development
   with In Review and In Testing, or another made for projects), a repository (none, a new one, or one linked whose settings you may change) and where
   the documentation lives.
4. **Money**: the billing basis (time and materials, fixed price, by milestones, not billed), the hours and client
   budgets, the client's sales order line it fulfils, and rates of its own.
5. **Review**, with **Change** for each part, then **Create**.

The steps change only a project still In Planning; after that, its page and settings do. Only project managers make
projects; the **+** menu's Project is the short form of Start.

**Templates.** Settings › Templates lists the templates. A template opens like a project with a banner, is changed
the same way, and is left out of the project lists. **Save as template** (More) and **Clone** copy a project with its
work items, members and settings, the items back in planning and without dates.

### The project's page

The title row shows the key, the name, the stages, the health with the date of the last update, the client and the
manager; the cards show **Open items**, **Overdue**, **Next milestone** and **Hours**, and for managers **Budget
used** and **Unbilled**. The tabs are Overview, Activity, Work items, Backlog, Plan, Roadmap, Requests, Requirements, Code,
Docs, Team, Time, Money, Files and Settings.

**Overview** has the latest status, the next milestones and releases, the work items by status, the breakdown of the
top-level items, time and budget, the description, members, repositories, recent activity and the conversation.

**Activity** has what moved in the project, day by day with the newest first: what each save changed, comments, status
updates, commits and time. Choose a **Kind**, a **Person** or **Until** a day and click **Show**; **Load older** goes on from
the last entry and **Newest** comes back. You see what you may see on the items themselves: a private note, a restricted item
or someone's time is not here when it is not for you.

**Requirements** lists what the project must meet, each with the work items that implement, test, fix, deploy or
deliver it and their states. **Add requirement** (anyone on the team) records one with its standard or reason and a
date; **Withdraw** takes back one no longer needed. A requirement is **Fulfilled** when all of its work is done, and
open again when an item is reopened or more work is linked; the items are linked from their own pages.

**Team** holds the members and their roles (**Add member**, **End**), teams, client contacts (Customer, Client
manager, Client billing, with whether they may sign in), and allocations (**Request allocation**). Where one
installation keeps several organizations, a member is one of your own group of organizations, a contractor or a client;
another organization's people are put on the project by one of their own.

**Settings** (managers) holds General (name, purpose, priority, who sees it, client, program, dates), the modules,
how work items behave, components, intake, code, client access, the template choice, and **Close or delete**.

**Components** are the parts of what the project makes: each has a name, a lead, a description and its open items, which open
the list. Click a name, lead or description to change it. The lead is someone who works on the project; a new work item of the
component is theirs when no one is chosen. A component you **Close** is no longer offered and stays on its items; **Open again**
brings it back.

**Modules** say which parts the project uses: Backlog and sprints, Requests, Code, Docs, Time, Money and Client
access. Every tab stays on the page; a tab whose module is off says so or offers less.

### Status and health

A project goes **In Planning**, **Approved**, **In Progress**, **Complete**, **Closed**; it may be put **On Hold**
while in progress, and **Cancelled** before it is complete. The main button follows the status: Approve, Begin,
Post update (In Progress), Resume, Close, Re-open. The other moves are under **More**, with Follow, Clone, Save as
template and **Print status report**.

**Health** is separate: **On track**, **At risk** or **Off track**, set by the latest **Post update** (health,
progress, summary and **Shown to the client**). An update not shown to the client stays internal.

A **Closed** project is read only; **Re-open** brings it back to In Planning. **Cancel the project** ends one that
will not be done. **Delete** is refused for a project with work items, time, invoices or commits.

### Who may do what

Project managers, and those who hold a manager role on the project, change a project, its team and its settings,
and not once it is Closed. Members work in it. **Budget used** shows to managers, and **Unbilled** and the Money tab's
figures only to managers who manage money. A client contact sees the overview, the work items shared with them, the
plan, roadmap and requests, the code only when the project shares its repositories, and the hours only when the
project shares them.
