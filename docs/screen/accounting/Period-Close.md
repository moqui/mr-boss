## Period Close

Closing a fiscal period stops entries posting into it. Period close > Fiscal periods lists the organization's years,
quarters and months with their state; a period opens its close screen, with the checklist of what keeps it from
closing.

Period close is for the general ledger role, finance approvers and finance administrators. A finance reader, who reads the
other sections, does not see it.

### Fiscal periods

Generate periods makes the year, quarters and months around a day you give, where they are missing, from the
organization's fiscal year start. A period's From and Through days come from that start.

### The checklist

The close screen lists each check that is not clear, with its count and its items. Each item links to the screen that
resolves it (an invoice, bill, payment, journal entry, bank account or period) when you may open that screen. The checks
include:

- unposted journal entries, and automatic postings that failed and wait in the error journal, each with its reason;
- unbalanced entries;
- invoices, bills and payments not yet posted;
- bank lines not on a finished statement;
- missing exchange rates;
- bills on hold;
- stock movements that posted nothing, and open work in process on completed kit and repack work;
- project time not yet posted.

Most checks block the close; some only call for a look. A check that could not run shows as unavailable and blocks.
After fixing an item, Check again reads the list again. When nothing blocks, the screen says Nothing keeps the period
from closing.

The period must have ended, and the periods before it and the periods inside it must be closed first.

### Close period

Close period is for a finance approver, with a reason, while nothing blocks. Closing runs the checklist again, so a
change made meanwhile can still stop it. It stores the period's account summaries (which the reports read), and for a
fiscal year posts the closing entries to the net income account on the year's last day. Once closed, postings dated in
the period are refused.

The close runs in the background, and the screen shows Closing until it ends, for a year with the periods closed so far.
You may leave the screen: a notification tells you when the period is closed, or that it is not. When it is not, the
screen says why the last close did not close the period, and you can close it again. While a year is being closed, no
period in it can be closed by itself, as the year closes them too. A close whose server stops ends with it: the period
stays open, and you are told that it was not closed. Of a year, the periods closed before that stay closed, and the screen
says how many they are.

Reopen period, under More, lets entries post into the period again, with a reason. It is refused while the next period
or the parent period is closed. The close stays in the Close history, marked reopened with who, when and why.

Reports of the period links the trial balance, the invoice reconciliation and the period runs. Print gives the close
screen as a record.

### Period runs

A period run calculates a period's postings for a kind of source, such as depreciation or project cost, without
posting. Start a run takes the kind, the organization, the fiscal period and the book day (the period's last day when
empty), and shows each source's amount, or why it failed. Post run posts the ready results on the book day; failed ones
stay as they are. If anything changed since the calculation, posting is refused: calculate again. A depreciation run
opens on the depreciation screen.

Period runs are started and posted by the general ledger role.
