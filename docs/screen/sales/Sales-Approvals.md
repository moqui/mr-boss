## Quote and order approvals

An organization's approval rules decide which quotes and sales orders need a sales approver's decision before they go
ahead. A decision always counts for the record as it was decided: when a quote's lines or terms change, its approvals
are asked for again.

### Approval rules

Settings › Approval rules is the Sales administrator's. **New rule** adds one; each rule has a **Purpose** and says when
approval is needed:

- **Quote exception (before it is proposed)**: decided before the quote can be proposed.
- **Sales order approval**: decided when the order is approved, and when a proposed change of an approved order meets it.

**Needs approval when** is one of:

- **Discount at or beyond a percent** of the calculated price.
- **Total at or above an amount**, in one currency. A rule in one currency does not apply to a quote in another.
- **Price under its floor (cost and margin)**: a price below the product's cost plus the margin given; a product whose
  cost is not known meets it too. The cost is never shown to the rep or the approver.
- **Free or zero-price line**.

**Approvers** names a group of sales approvers; empty means any sales approver of the organization. **The quote's author
may approve it** lets the person who owns, priced or changed the quote decide it too; otherwise someone else must.
**Edit** saves a dated next version of a rule and **End** ends it, each with a reason; decisions already made keep the
rule they were made under. With no quote rule in effect, a price entered by hand on a quote needs an approver other than
the person who entered it.

Opened from a quote's Approval box, the page also shows that quote's preview: each rule it meets, what meets it, the
approver it needs and its state.

### A quote's approval

On a quote that meets a rule, the Approval box shows each rule and its state: needed, waiting, approved or refused. The
rep presses **Ask for approval**, which notifies the approvers once. An approver who may decide sees **Approve** and
**Refuse** (a refusal needs its reason). After a refusal the rep may change the quote and ask again. The quote cannot be
proposed until every rule is approved at its current revision, and a rule is decided only while the quote is a draft
that has not expired.

### Approvals

Approvals, under Quotes, is the sales approver's list: quote exceptions and commercial order changes waiting for a
decision. A quote's row names the quote, the customer and the kinds of rules, never an amount. Approve and Refuse decide
from the list; opening a row opens the quote or the change, where the full picture is. A row whose record changed since
it was asked is refused with the current revision; open the record and decide there.

### Sales order approval

A placed sales order waits in Orders › Awaiting approval when it is not approved automatically, for example an accepted
quote on credit terms. An organization may also have every sales order wait for a sales approver, whatever placed it,
including store orders. **Approve** on the order shows each order rule it meets and its state, and the pre-approval
warnings. Those warnings are for the person approving: they stop an automatic approval but do not refuse a person's.
Approving runs the customer's credit check, which may put the order on hold instead. Selecting orders in Awaiting
approval approves each on its own, each with its credit check.

A **change of an approved order** is held to the same rules, by what it alters. A new line, a new price and a higher quantity
are checked for the discount, the floor and a free line; the amount rule sees the new total, when it is higher, with a
charge and with the shipping and tax. What the order was approved with is not asked about again, and cancelling or a date
asks nothing. A change that meets a rule waits for that rule's approver, in place of the usual one. Who wrote the change
decides it only where the rule lets people approve their own, on the change's page. The dialog names the rules before you
save, and the change's page shows each with what meets it, its approver and its state.

Applying checks the rules once more: a rule set meanwhile, or a new line's price that moved, has the change approved again.
Shipping and tax are worked out only then, also for a new address or a way of shipping. When the total they make meets a
rule nobody approved the change for, nothing is changed: the change waits for that rule, with the total it came to.

### Who may decide

Only a sales approver of the order's organization decides, and only in the rule's group when it names one. Unless a rule
allows it, an approver does not decide a quote they own, priced, changed or asked approval for, nor an order they own,
entered, placed or changed. An approver sees a quote once its approval is asked, and an order while it waits, to decide it, not
to change it. The Sales administrator keeps the rules and does not approve.

Where the organization has every sales order wait for an approver, the lines and terms of an order in processing change by an
order change too, as those of an approved order always do. An approval is not taken back.
