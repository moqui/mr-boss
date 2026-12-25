## Budgets

A budget sets an amount for each account over a fiscal year or quarter. Once approved, it can control spending: a
purchase order or bill that would pass the budget is warned about or stopped. Budget editors (the general ledger role)
draft and revise budgets, a finance approver approves them, a finance administrator sets the controls, and finance
readers see them.

### States

- **Draft**: amounts change in place.
- **Approved**: amounts change only by a revision with a reason; the earlier numbers stay readable. A revision that raises
  the approved total needs a second person's approval.
- **Closed**: an approved budget that is no longer revised.
- **Cancelled**: a draft that was cancelled.

### Budgets

Budgets lists the organization's budgets with their period, type (Operating or Capital), state, total and latest
revision. New budget takes a name, a fiscal year or quarter of the organization, the type, and whether amounts are
kept by month, by quarter or for the whole period only. It starts a draft and opens it. Budget variance opens the
report of budget, committed and actual by account.

### A budget

The budget shows each account's amount for the period and by sub period.

- **Add account** adds an account with its amount for the period, spread over the sub periods; Change on the account's
  row sets the sub periods. A budget has one line of an account for a period. Each account's sub periods must add up to its total before approval.
- **Approve budget** is for a finance approver other than the person who drafted it (unless self approval is turned on).
  Approval is the first revision, and its PDF is stored.
- **Revise** changes an approved budget's amounts with a reason, as the next revision. Each revision is listed with
  when, by whom, why and its stored PDF, and a link to read the budget as it was then; Show the current amounts goes
  back. A budget editor moves amounts between accounts and periods within the total last approved: lower one first, then
  raise the other. Moving an amount from an income account to an expense raises what may be spent, so it counts as a raise.
- **Revision waiting for approval** shows a revision that raises the approved total. Finance approvers are notified in
  Approvals, and one who wrote none of it chooses Approve revision, or Refuse with a reason. The budget keeps its amounts
  until then. A further raise joins the revision that waits, and it is asked again with everyone's reasons. A change that
  stays within the approved total takes effect at once and ends the waiting revision; who asked for it is told and may ask
  again on the new amounts. A change that takes back so much of the waiting revision that the rest is within the approved total
  takes effect with that rest and everyone's reasons, and who asked is told so. A budget editor can Withdraw it. Where
  self approval is turned on, a person who may both edit and approve budgets revises at once.

More holds the approved PDF, the budget variance, Add party, Close budget and Cancel budget, each closing or cancelling
with a reason. Commitments lists the spending held against the budget.

### Controls

A control policy says what happens when spending would pass a threshold (a percent of the budget): Ignore, Warn or
Stop. A policy can be for every budget or one, every account or one, and every stage or one: Request, Purchase order or
Expense. A policy for an account wins over one for a budget, which wins over the organization's. With no policy,
spending is not checked. New version starts a version from a day and ends the one it replaces; End ends a policy, and
spending after it follows the next policy that covers it.

Spending counts against the approved budget's amount for the sub period holding its day, else for the whole period.
It is compared with what is already spent (posted actuals) and committed (open purchase orders and requests).

- **Warn** lets the spending through with a warning.
- **Stop** refuses it. The refusal is listed under Exceptions, and those allowed to override (finance approvers and
  administrators) are notified in Approvals.
  An override is given on the source document with a reason, such as Approve over budget on a bill; never on this
  screen.

### Commitments

A purchase order holds its amount against the budget as a commitment; when its bill is approved the commitment becomes
actual spending, so the same spending is never counted twice. A bill's Budget details tab shows its commitments. When a
bill's approval is undone or the bill is cancelled, its actuals are reversed and the order's commitment opens again.
