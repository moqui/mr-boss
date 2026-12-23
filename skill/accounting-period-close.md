---
name: accounting-period-close
title: Closing a fiscal period
description: Use when the user asks what keeps a fiscal period from closing, how to close or reopen one, or what remains for the month-end close.
kind: procedure
aliases: [month end, month-end close, close the month, close the period, year end close, close the year, what blocks the close, period checklist, reopen the period, why can't I close the period]
screens: [/qapps/Accounting/PeriodClose/Periods, /qapps/Accounting/PeriodClose/PeriodCloseDetail, /qapps/Accounting/PeriodClose/PeriodRuns]
risk: confirm
---
A fiscal period closes on Accounting's Close period screen, read as the signed-in user: its checklist lists each check that
is not clear, with its items, and Close period is offered only while nothing blocks. Closing stops every posting dated in the
period. Only a finance approver closes or reopens a period, with a reason; never press Close period, Reopen period or Post run
for the user, and never post, unpost or delete an entry to clear a check.

## Steps
1. Find the period: `screen go=/qapps/Accounting/PeriodClose/Periods` lists the organization's years, quarters and months with
   their state; open one, or `screen go=/qapps/Accounting/PeriodClose/PeriodCloseDetail?timePeriodId=<the period>`.
2. Read the checklist: for each check, its count and the items it names (unposted or failed entries in the error journal,
   unbalanced entries, invoices, bills and payments not posted, bank lines not on a finished statement, missing exchange
   rates, bills on hold, stock movements that posted nothing, project time not posted). A check that could not run shows as
   unavailable and blocks too. Say which block and which only call for a look.
3. Say what must come first: the period must have ended, and the periods before it and inside it must be closed.
4. For each blocker, name the screen its item links to and who clears it there: a bill on hold is released by a finance
   approver who did not place the hold, a bank line is cleared on its statement, a failed posting is fixed on its source. A
   bill or payment run waiting for approval is decided by its approver on the record or in Accounting's Approvals, never by
   you. Period runs (depreciation, project cost) are calculated and posted by the general ledger role on Period runs.
5. When the user has cleared items, they press Check again; when the screen says "Nothing keeps the period from closing",
   the finance approver presses Close period with a reason. Closing runs the checklist again, so a change made meanwhile can
   still stop it. It runs in the background: the screen shows Closing until it ends, the approver gets a notification, and a
   close that did not go through shows its reason there.

## After
A closed year posts its closing entries to the net income account. Reopen period (under More, with a reason) is refused
while the next or the parent period is closed; the close stays in the Close history. Offer the trial balance from Reports of
the period.
