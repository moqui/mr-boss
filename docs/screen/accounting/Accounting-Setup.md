## Accounting Setup and Preferences

An organization's accounting is set up once, in Settings > Setup, and then kept in Settings > Preferences. Both are for
finance administrators. Home offers Start setup (or Continue setup) to a finance administrator while the organization's
accounting is not active.

### Setup

Setup is a wizard of five steps. What each step saves is kept, so setup can be left and continued later; Next saves the
step and goes on.

1. **Basis**: the chart template the organization starts from, its base currency, the month and day its fiscal year
   starts, the costing basis, the opening day and the migration clearing account. The opening day is the cutover day:
   the opening balances and open items post on it. An organization that already has its own chart keeps it, and one that
   takes its settings from a parent organization shows the parent's chart and basis.
2. **Opening balances**: each account's balance on the opening day, entered with Add line, Edit and Remove, or with
   Import trial balance from a CSV of account code, debit and credit (which replaces every line). The totals show
   whether the trial balance is balanced. The receivable and payable accounts are compared with the open items: a
   difference shows in the Tie-out column, and those accounts' lines are carried by the open items.
3. **Open items**: the customer invoices and supplier bills still open on the opening day, imported from a CSV file or
   pasted rows (Download the template gives the columns). Check the rows only tests them without importing. Each row
   becomes a real invoice or bill with its own document and due dates, so the aging, dunning and payment runs work on it
   at once. A bill arrives approved, marked as self-approved by whoever imports it, whatever the self approval setting is;
   importing bills therefore needs the right to approve them (`INVOICE_APPROVE`). A refused row is listed with its reason and the others are kept; a row imported before is not made again.
4. **Readiness**: every check activation needs, each with its state and a Fix link to the screen that fixes it. Ready
   needs nothing; Check is worth a look but does not stop activation; Blocks activation must be fixed first.
5. **Activate**: the review of what activation posts. Activate accounting posts the opening balances once, on the
   opening day, against the migration clearing account, which then nets to zero. Once active, the step shows the opening
   entry and the setup is not changed again. Choosing Activate accounting twice posts once.

### Preferences

Preferences holds the organization's base currency, fiscal year start, default due term, the sales tax and invoice
payment gateways, the error journal (where an automatic posting that fails waits for review), the write-off tolerance,
the exchange rate provider, and the controls that are off until turned on, such as the posting guard, required
dimensions, invoice approval, inventory revaluation, receipt bills, return settlement and shipment invoices. Each
field's tooltip says what it does. Save preferences records the change with the Reason given.

Once entries are posted, a change to the base currency, fiscal year or costing basis is refused: these are the basis of
the posted history. Self approval lets the person who drafted a record approve it, with each such approval marked; only
an administrator given that right may turn it on, and everyone else sees who did. The same right is needed to raise or
remove the amount above which a payment needs another person's approval; several payments to one payee on a day are not
added up.

### Copy from another organization

Copy from another organization fills in only the configuration this organization is missing. Preview the copy lists the
entries already here that stay as they are, and Copy missing configuration applies it. A preview that is out of date is
refused; preview again. Without the self approval permission (`ACCOUNTING_SELF_APPROVAL`) the copy turns no self approval on,
and keeps the amount above which a payment needs a second person where the other organization's is higher or none; the
preview and the message say so.
