## Bank Reconciliation

Bank lines come from the bank's statements. Each line is matched with the payment, deposit or ledger entry it records,
or left unreconciled with a reason, and a statement is finished when its lines are cleared and its closing balance has
no difference. Banking is for treasury, finance readers and the finance administrator; receivables staff do not see
bank statements.

### Statement import

Choose the bank account, the format (BAI2, OFX or CSV) and the file, or paste the statement. A CSV also needs its
columns: the date and its format, one signed amount or separate money in and money out columns, the description,
reference and memo, the separator and whether the first row holds column names.

Review statement shows every row as one of:

- **New lines**: lines not imported before.
- **Duplicates**: lines already imported. A file imported again adds nothing.
- **Rejected rows**: rows that could not be read, each with its problem.

Import new lines imports only the new lines; duplicates and rejected rows are left out. Open the bank account goes to
its lines; Import another statement starts again.

### Open lines

Open lines lists the bank lines of every account that are not yet matched, with what the bank rules and amounts suggest
and why. Apply rules reconciles only the lines whose rule finds exactly one payment; ambiguous lines stay open. Other
lines are matched by a person on their bank account or in a statement.

### Bank rules

A bank rule suggests who a bank line is from or to. It matches text in the line's name, memo or reference (any case),
and may be limited to one bank account, a direction (money in or out) and an amount range. It names the customer or
supplier whose payments it looks for. Rules are tried in priority order, the lowest number first.

When it finds one payment, a rule either Suggests it or Reconciles the line. It reconciles only an exact, unambiguous
match: one payment of the same amount. Test shows every open line the rule matches, the payments found, and what it
would do and why, and changes nothing. Edit changes a rule and End stops it; Show ended rules lists those too.

### Statements

Start a statement on Banking > Statements takes the bank account, the statement reference, its from and through days,
and the closing balance. Only the first statement of an account takes an opening balance; later ones open at the last
closing balance.

The statement shows Opening, Cleared in, Cleared out, Closing, Difference and Lines to clear, and below them the bank
lines of its period in date order, each Open, Matched or Not reconciled, and Cleared by this statement, In another
statement, or Not cleared.

- **Match** finds the payments, deposits and ledger entries of this bank with the same amount near the line's date;
  Match and clear matches the line and clears it.
- **Not reconciled** clears a line without a match, with a reason (a bank fee, for example).
- **Clear** clears a line already matched or not reconciled; **Unclear** takes it back out of this statement.
- **Clear selected** clears several lines at once.

A line is cleared in one statement only. Rows rejected at import are part of the difference until they are added as bank
lines; the statement names them with a link to see them.

Finish statement finishes the statement when every line of its period is cleared and the difference is zero; its lines
then stay reconciled. Edit statement under More changes the reference and closing balance before it is finished. Print
gives the statement as a record.
