## My time, timesheets and approval

Time is kept as entries on work items: who, the day (with from and to, or hours), the work type, whether it is
billable and what was done. Each person has one timesheet a week, which they submit and an approver approves. The same
screens are in Projects under Time and in People under Time & leave.

### My time

**My time** shows one week: a row per work item, a column per day, with the row and day totals and the week's total
against the working hours. A day below its hours is marked. **Previous week**, **Next week** and **This week** move
through the weeks.

- Type hours in a cell to log them; Enter, the arrow keys and Escape move between cells or drop an edit.
- A cell's menu opens **The entry in full**: from and to (or hours), break, work type, **Billable** and **What was
  done**. A day with several entries opens its list, with **Add an entry**.
- **Add row** adds a work item; **Copy last week's rows** adds the items with time last week.
- The **timer**: **Start a timer on** a work item, then **Stop**. One timer runs per person; starting one on another
  item stops the first. It can also be started from a work item, and in Projects from Home.

Hours are rounded to the smallest entry the time settings name. An entry may be refused when the settings require a
work item or refuse future days.

### The week's status

A week is **Open** while time is being logged, **Submitted** once its person submits it, and **Approved** when an
approver approves it. A submitted week sent back is **Returned**, with the approver's reason shown on the week, and is
open again for changes.

**Submit week** asks to confirm when some days are below their hours (**Submit anyway**). Once submitted, the week's
time is locked (unless the time settings turn the lock off) until it is returned or reopened: hours, days, work items,
work types and comments do not change; billable and rates may still change, by those who manage money. An invoiced
entry is never changed.

### Approving

**Timesheets** lists the weeks by **To approve**, **Mine**, **Returned**, **Missing**, **Approved** and **All**,
with hours, billable hours, working hours, the difference, when submitted and the approvers. **Missing** lists the
people whose week is not submitted; **Remind** tells them. Selected weeks take **Approve**, or **Return** with what to
change, each week on its own.

A week opens in its **timesheet**: the entries by day, the totals by project, **Flags** (entries without a comment
where one is wanted, time on no work item, time on a day off or on a closed item, days over 12 hours) and the history
of its status. Its approver has **Approve**, **Return** and **Reopen**; its person has **Submit week**; **Open the
week** opens it in My time and **Print** gives it on paper. The return's reason and any answers are in its
conversation.

**Reopen** takes an approved week back to Open, with an optional reason. It is refused once an entry of the week is
invoiced, and for a week payroll has paid, which stays approved; a correction pays any difference.

Who approves is the organization's choice in the time settings: the managers of the projects the week's time is on
(the default), the person's line manager, or any project manager who may approve time. Nobody approves their own
week. Where one installation keeps several organizations, a project's manager approves the weeks of the people of their
own or the project's organization, and of contractors; a person lent from another organization has their week approved
there, by the manager of a project of their own organization in that week, else by their line manager, and the project's
manager sees and corrects their time on the project. The person and their approvers are told by notification when a week
waits, is returned or is approved, and people are reminded of weeks not submitted.

### Time entries

**Time entries** lists every entry you may see: your own, the time on projects you manage and of the people you
manage. The chips are **This week**, **Last week**, **This month**, **Unbilled** (billable and on no client invoice),
**Not on a work item** and **All**. Each row shows the week's status: Open, Returned, Submitted, Approved, Invoiced
or Running (a timer).

- **Log time** adds an entry; a manager may log time for the people whose weeks they approve.
- **Edit** opens an entry in full while its week is open.
- Selected entries take **Move** (to another work item), **Work type**, **Billable**, **Not billable**, **Update
  rates** (those who manage money) and **Delete**. Each entry changes on its own; invoiced entries stay, and those of
  submitted weeks change only in billable and rates.
- **Import** reads a time entries CSV (at most 5,000 rows and 10 MB) in three steps (Source, Preview, Import). Each row
  goes in on its own; a row on a submitted week, or naming a person or item not found, fails and is named. A file
  imported again adds nothing.
- **Print** gives the found entries as a team timesheet: by day, with the hours by person and lines to sign.

A project's Time tab is this list with the project fixed, with its hours by person, work item and work type above.

### Rates and amounts

Rates and amounts show only to those who manage project money. An employee's pay rate shows only to those who may see
pay, such as the people administrators and payroll, and only the people administrators and payroll change it. It stays so
when the employment ends; for someone who works on as a contractor, add a rate that begins after it.
