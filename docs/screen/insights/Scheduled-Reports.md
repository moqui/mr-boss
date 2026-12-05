## Scheduled reports and the management digest

A scheduled report sends a dashboard, report or management digest by email at set times. It is rendered as its owner,
and another person receives it only when they may read exactly what the owner reads; each recipient gets a message of
their own and a result of their own. A report whose readers see different data, such as each manager's own region, is
set up by each of them as their own schedule.

### Schedules

**Scheduled reports** has three lists under **Show**: **Mine** (the schedules that go to you alone), **Shared
administration** (the schedules you own that go to other people, for a distributor) and **Received** (the reports
delivered to you, with **Open my report**). **Report** and **State** (**Active**, **Paused**) narrow the list. Each
schedule shows when it runs and in what format, whom it goes to, its state and its **Last run**.

Every Insights reader may schedule a report for themselves and sees what they received. Sending to other people is the
distributor's.

### A new schedule

**New schedule** takes the **Report** (a dashboard or report you may read), **When** (daily, on weekdays, weekly on
Monday or monthly on the 1st, at 6 AM), the **Format** (PDF, Excel workbook, CSV or a picture in the message) and a
**Subject** (empty uses the report's name). A distributor also chooses **Send to**: **Only me**, or **People and
groups**, naming Insights readers and groups they belong to.

Each person, and every member of each group, is checked when you save. A named person is refused, with the reason,
when their access to the report's data differs from yours, when the report or a dashboard or panel it uses is not
shared with them (a private dashboard or digest goes to its owner alone), or when their account is not active or has
no email address. A group may have at most the organization's recipient limit; members past it are skipped.

### A schedule

A schedule's page shows **Timing and output** (**When**, **Format**, **Skip when empty**, **From**, **Through**,
**Subject**; **Save**), the **Recipients** with each one's result, **Your preview** (the report as you read it now,
with **Download as**) and its **Runs**. **Change recipients** checks them again; deliveries not yet sent to the earlier
recipients are cancelled.

- **Pause** stops it; **Resume** checks its recipients again first.
- **Send now** makes a new run, not a repeat of an earlier one.
- A schedule whose owner is no longer active pauses itself until it is handed to a new owner, who resumes it after
  their own check of the recipients.

A schedule made in owner mode, outside Insights, goes to an address line or a server location without the check of
each recipient. Its timing and output may be changed here; its recipients stay as they were made.

### A run and its deliveries

A run opens from **Last run** or **Runs**: what ran, its state (**Running**, **Complete**, **Incomplete**, **Skipped**
or **Failed**, with why) and each recipient's **Result**: **Pending**, **Sending**, **Sent**, **Skipped**, **Failed**
or **Not known**, with **Why** and when it was **Attempted**. A reason says why a delivery was not sent, never what the
report held. A recipient sees their own delivery alone. **Export status** downloads the results as CSV.

**Retry**, for the schedule's owner, sends the selected failed deliveries again with a reason, each after its
recipient is checked again; a delivery already sent is never repeated. Correct the cause first (an email address, an
account), then retry. Retry is refused if the schedule or the report changed since the run: use **Send now**.

A delivery whose arrival is **Not known** is never retried blind. **Reconcile** records the outcome (**It did arrive**
or **It did not arrive**) and **How you know**; one that did not arrive can then be retried.

**Open my report** renders the report again for you with what you may read now; what was sent is not kept.

### The management digest

A digest is a short management summary: one to six dashboards in order, one period (the last 7, 30 or 90 days) and a
commentary in your own words. **Management digest** lists the digests you read (**Yours** or **Shared with you**).
**New digest** and **Edit** are for authors and distributors: **Name**, **Dashboards**, **Period**, **Commentary**,
**Share with** one of your groups (empty keeps it private) and **Save digest**.

**Your preview** shows the digest as you read it now; a section you may not read is counted, not shown. **Download as
PDF** gives the file as it would be sent. **Schedule** opens a new schedule of the digest: it is delivered like any
other report, to you or to recipients who read the same. **Show on Home** puts its preview on your Insights Home, and
**Remove from Home** takes it off; without your choice Home shows the organization's default digest, if one is set.
