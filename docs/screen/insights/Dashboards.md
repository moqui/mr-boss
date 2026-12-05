## Dashboards and panels

A dashboard is a set of panels in a layout, each panel a chart, table or figure computed from a business dataset. A
library panel is a panel kept on its own, so one panel can show on several dashboards, on Home and in digests. Every
panel is computed as the person looking at it, for their own organizations and the data they may read.

### Finding a dashboard

**Dashboards** lists the dashboards you may read: your own, those shared with your groups and those the apps ship.
**Folder**, **Tag** and **Starred only** narrow the list; **Star** keeps one under Starred here and on Home, and the
ones you opened last are under Recent. **Shipped** marks one that comes with an app. Authors and dataset stewards also
have **New dashboard** and **Definition and versions**; **Explore data** opens Report builder › Explore.

**Library panels** lists the library panels; **Preview a library panel** shows one for the last day.

### Reading a dashboard

**Organization** chooses one of your organizations, or all of them; a dashboard never shows another organization's
records, whatever its variables say. Currencies are shown apart, each in its own. The time picker (or **From**,
**Through** and **Refresh**) sets the range, 30 days by default, and a variable's choice narrows the panels that use it.

**Meaning** lists each panel that shows a registered measure: what it counts, its basis, a rate's numerator and
denominator, what it excludes, how it may be compared and its source. A panel with no registered measure is an
analysis, not a certified measure.

A panel says **Not available** with its reason when you may not read its dataset or its query fails: that is never a
zero. A dashboard that does not exist or is not shared with you says so.

Each panel's menu offers view, inspect, export, explore and **Drill**. Changing a panel (edit, duplicate, remove) saves
the dashboard, so it is for an author or dataset steward who may save it; **New alert rule** is for authors and
distributors.

### Copying and editing

**Edit / save a copy / versions** opens the editor, for authors and dataset stewards. A shipped dashboard is read only:
under **Make a copy** give a **New ID** and **Copy title** and **Save as copy**. A copy over a dataset you may not read
is refused until you are given it.

In the editor change the **Title**, **Folder**, **Tags** and the panels, add a **Version note** and **Save version**.
A save is refused if someone saved the dashboard since you opened it: open it again. Each save is a version; **Compare
versions** shows what changed and **Restore version** brings an earlier one back as a new version. **Used in** lists
what uses the definition. **Delete definition** is the owner's, for a definition that is not shipped, and is refused
while another definition uses it.

A library panel opens in its own editor. Its owner may attach a **Business measure**, one an app registers (**Save
measure**), and, with a measure, a **Target**: **Compare with** a value or another measure, the **Unit**, **Over** (the
panel's range, a month, a quarter or a year) and whether higher or lower is better. A money target names one currency,
and the panel must be filtered to that currency. With no target the comparison is unavailable.

### Sharing

**Share** on a dashboard is offered to its owner, an author. A dashboard is shared with one group at a time: **Share
with** one of your own groups, or the wall displays, and **Save sharing**; leave it empty to make it private again.
Choosing another group takes it from the group it is shared with now. A group sees the dashboard; each person still
sees only the data they may read.

### Drilling into a figure

**Drill**, on a panel's menu, opens the figure behind a value. The header names the panel and the selection (**The
whole panel** until you choose a value).

- **Meaning** repeats the measure's definition when it has one.
- **Breakdown**: **Choose a value** among the panel's own values, or **Break down by** one more field of the dataset.
  A breakdown that would add amounts across currencies, average a rate or add a balance across dates is refused with
  its reason.
- **Source records**: the records behind the selection, with the query's own columns, a page at a time. When more
  match, the list says it shows a page, not all of them. A record opens read only in Insights.

**Clear the selection** goes back to the whole panel, **Back to the dashboard** returns with the same range, and
**Open as analysis** starts an analysis on the same dataset (it needs analysis authoring). Someone who may read a
total but not its records is told so; cost and margin fields are neither a column nor a breakdown for someone who may
not see costs. A panel computed by an app's own service has no drill.

### Wall display

**Wall display** lists the playlists you may read: dashboards that play in turn. **Play full screen** plays one;
authors make them with **New playlist** and **Share with wall displays**. **Register as display** sets up a screen
that plays one playlist unattended, for an access administrator; it shows only what the display's own account may
read.
