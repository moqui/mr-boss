## Approvals and budgets

Purchasing asks for an approval before money is committed or a supplier is trusted:

- a **purchase order** once it is placed, and an **agreement** when it is sent for approval (agreements take the
  purchase order steps). An agreement goes back to its approvers when its amounts, dates, terms, text or signers
  change after it was sent or approved, and takes no release until then; its description changes freely. Its amount is
  what its releases may reach, the release tolerance included; one with an item that has no quantity and no value cap
  takes the steps of the highest band;
- a **purchase request** once it is submitted;
- an **award** of supplier quotes, only where the approval policies have award steps;
- a **supplier**, when the buying policy says new suppliers need approval or a buyer submits one.

Purchase approvers and the purchasing administrator decide them.

### Approvals

Approvals is the common approvals list narrowed to Purchasing's four kinds. Each row names the record, its revision,
the supplier, the amount and the step waiting. **Approve** decides it at once; **Refuse** needs a reason. Opening a row
opens the record, whose approval section shows every step, who approved it and, on a purchase order, the budget.
The same decisions are on the records: Approve and Refuse on a purchase order, a purchase request or an agreement,
and the Approval menu of a supplier.

### Steps

With no approval step for a kind, one purchase approver decides it. With steps, the amount of the record picks its
band, and the band's steps are decided in order. A step names:

- the band: **From amount** (included) **Up to** (not included), and a **Currency**. A band with a currency applies
  only to records in it, and one without applies its amounts to every currency; nothing is converted, so a record no
  band covers cannot be approved;
- optionally a product category or facility; the most specific band that fits is used;
- who approves: an **Approver**, an **Approver group**, or, with neither, any purchase approver of the organization;
- **Approvers needed**: how many different people must approve the step;
- **Separate from earlier steps**: someone who approved an earlier step may not approve this one;
- **Self-approval**: whether someone who entered, submitted or changed the record since it was last approved may approve
  it. Empty takes the
  buying policy's "Buyers approve their own orders", which is No unless set;
- **Approval good for (days)**: how long an approval of the step counts while later steps wait; after that the step
  needs approving again.

### When a decision is refused

A decision is refused, and the reason shown, when you are not the step's approver, already approved this step, approved
an earlier step it keeps separate, or entered the record yourself and the step does not allow it. Changing a record
after it was sent for approval (a line, a quantity, a price) makes a new revision: the earlier decisions no longer
count, the first step is asked again, and a decision on the older revision is refused. An approved purchase order no longer
changes by hand: revise it, or take it back to Placed, change it and have it approved again. Who changes a placed order is one of
those who wrote it, so someone else approves it unless the step allows it.

The last approval of a placed purchase order also approves the order, so it is given by someone who may approve purchase
orders too; the earlier steps, a refusal and the approval of a changed revision need only the right to decide approvals.
The approval section says so when the last approval is not yours to give.

### What a decision does

- **Purchase order**: the last step approves it, and the buyer sends it; a refusal makes it Rejected, and nothing goes
  to the supplier.
- **Purchase request**: the last step approves it and its lines become demand for the buyers to source; a refusal
  leaves it Refused until the requester changes it, which sends it for approval again.
- **Award**: the approval places the quotes as purchase orders; a refusal leaves the quotes as they were.
- **Supplier**: Approved or Rejected.

Who asked for the approval gets a notification of a refusal, with its reason.

### Budgets

Where the lines are under an approved budget, the approval checks it. Approvers see each account's budget, what this
record takes and what is available; a buyer does not. A budget set to warn approves with the warning; one set to stop
refuses unless someone who may pass a budget stop gives a **Budget override reason**. An approved request holds its
amount (the lines' most to pay) against the budget; the purchase order made from it takes that over, and an order with
no request holds its own when approved. Cancelling or closing the rest of an order or request releases what is unused.

### Approval policies

Settings > Approval policies is the purchasing administrator's. **Show** lists the steps in effect and starting later,
or every step with the ended ones. **New step** adds one; **Change** saves its next version from a date; **End** ends
it. Each needs a reason, and the earlier versions stay in the history. A band that overlaps another of the same kind,
currency, category and facility, or a step too few eligible approvers can take, is refused. **Preview an approval**
takes a kind, an amount and a currency, and shows the steps it would take and who may approve each.

In the buying policy, **Purchase approval gate** makes purchase approval the only way an order is approved: with it
off, an order that is fully prepaid or totals zero may be approved as soon as it is placed.
