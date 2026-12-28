## Insights overview

Insights is where owners, managers and analysts read the business's numbers across the apps: dashboards, the report
catalog, analyses, scheduled reports and digests, business alerts and flow maps. Every number is read as the person
looking at it: it counts only the records of their own organizations, and only data they may read in the app that owns
it. Insights only reads; work is done in the app a link opens.

### Who does what

- **Readers** open dashboards, reports, saved reports, digests, alerts and flow maps, and schedule reports for
  themselves.
- **Authors** also create and copy dashboards, library panels and analyses, share them with a group of their own, and
  set business alerts.
- **Dataset stewards** keep the business datasets (create, check, admit, rebuild and retire them), and edit dashboards
  and analyses too.
- **Distributors** schedule reports and digests for other people and groups, compose digests and set business alerts.
- **Flow editors** copy flow maps or make them from process stories, and keep their organization's.
- The **Insights administrator** keeps the organization's analytics settings. That role alone reads no business data.

Sharing a dashboard or digest shares the definition, never the data: each person still sees only the rows they may read.
People's datasets (headcount, leave balances and qualifications) are read only by people given People's data in
Insights. Sales items with their costs and margins are a dataset of their own, read only by people who may see product
costs; everyone else reads the sales items without them. Assist answers about costs and margins, and a drill shows their
fields, only for people who may see product costs. A panel over data you may not read says Not available; it never shows
a zero in its place.

### Home

**Organization** and **Period** (the last 7, 30 or 90 days, or the last year) set the scope of Home's panels; the line
below names the scope. Currencies are always shown apart.

- **Needs attention**: the work waiting in the apps you use, a card per list, grouped by app, each opening the list
  that produced its count. Counts are never added together, since the same work can be in more than one list. A card
  shows only when you may open its list; a count that could not be read is named on its own.
- **Management panels**: up to six panels of the dashboard you chose, or of the suite overview, with **Open
  dashboard**.
- **Your management digest**: two panels of each section of the digest you chose to show on Home (Management digest,
  **Show on Home**), or of the organization's default digest. A section you may not read is counted, not shown.
- **Starred and recent dashboards** and **Pinned reports** (pin a report in Reports to keep it here).

**Open a dashboard** goes to Dashboards; **New dashboard** is an author's. **Arrange** chooses the organization Home
opens in, the dashboard whose panels it shows and up to six of them; it changes what Home shows you, not what anyone
may read. On first use, **Getting started** points to Dashboards and Reports.

### The areas

Dashboards, Library panels and Wall display; Report builder (Explore, Analysis and Datasets); Reports, the catalog of
every app's reports you may open, and Saved reports, your own and your groups' saved work; Scheduled reports and
Management digest; Business alerts; Business flows; Settings; and CalcGrid, which also opens a spreadsheet of your files
and saves a sheet to them ([Spreadsheets](../commons/Files-Drives.md#spreadsheets)).

### Asking Assist

Assist answers from the same queries the screens run, as you, and only reads. Its prompts are **Explain this number**
(on a dashboard: what a panel measures, its basis and scope and what it leaves out), **Compare with last period**
(both periods, each currency apart) and **Which source is stale?**. A refusal, such as costs you may not see, is the
answer; Assist does not work around it.

**Add to my dashboard** on an answer saves the query it ends with as a library panel of your own, optionally on one of
your dashboards, under a **Panel name** and **Show as**. It needs authoring; a reader is asked to have an author save
it, or to open the numbers in Explore.

### Settings and data readiness

**Settings** shows the controls in effect for an organization to every reader. The Insights administrator sets its
analytics defaults: the Home dashboard, the flow map and the management digest people start from, the display time
zone, the day a week starts on, when a source counts as stale and the most recipients a group delivery may have.
Each person's own choices come first.

**Data readiness** lists the sources you may read with their state: **Ready**, **Stale** (older than the
organization allows, with its lag), **Needs review**, **Failed** or **Unavailable**. **Request refresh** asks the
owner's rebuild of a source, with a reason, and is offered only to those who may run it, usually the dataset steward.
