## Bills, Approval and Holds

A supplier bill comes in, is reviewed and approved for payment, and may be put on hold at any point before it is paid.
This covers Payables > Bills, a bill's own screen, Expense posting and Approvals.

### Bills

The tabs across the top of Bills are queues: Incoming (uploaded or created, not yet sent for approval), Awaiting
approval, Held, Approved, Due, Overdue, Credits and All. Due lists the approved bills still unpaid that fall due within
the next 7 days, and the overdue ones too; Overdue lists only the overdue ones: from the day after the due day in the
organization's time zone, or earlier when an instalment of the bill's due schedule is past due; a bill with no due date
is overdue from the day after its invoice day. Held lists each open hold with
its bill, supplier, reason, who placed it and whether a release was asked for.

Upload bill takes the supplier, the supplier's bill number, the bill date, the amount, an optional purchase order and
the bill's file, and makes an incoming bill to review and code. A second upload with the same supplier and bill number
is refused and names the first bill. New bill creates one by hand; a bill can also be made from its purchase order or
from the accepted receipts of a shipment.

Place hold on the bills selected in the list holds each one on its own: a bill that cannot be held is named with its
reason and the others are held.

### A bill

The header shows the supplier's reference, the bill and due dates, the payment terms and the status, with one primary
action that follows the status:

- **Send for approval** on an incoming bill: it becomes received and the finance approvers are notified.
  With no one else in the organization who may approve it, the page says that no one was told: the bill waits, so ask
  someone who may.
- **Approve bill** on a received bill, for a finance approver: the bill is approved for payment. It is dimmed, with the reason, for
  an approver who made or changed the bill, unless the organization allows approving one's own.

Place hold sits beside it. More holds Print, Download PDF, Edit bill, Cancel bill (with a reason), Allocate landed cost
and, for those allowed to pass a budget stop, Approve over budget with a reason.

The tabs are Overview, Holds, Items and taxes, Match, Payments and credits, Orders, Receipts, Budget details, General
ledger, Files and History. The Match tab is described in the invoice matching help.

### Holds

A hold stops payment: a bill on hold cannot be approved, paid, put in a payment run or settled on the workbench until
every hold is released. While a bill is on hold, a banner names its holds and Approve is not offered. The reasons are
Match exception, AP review, Supplier dispute and Bank detail change; a bill has at most one open hold for each reason. A
hold may give a Review on day and a note.

The Holds tab lists every hold of the bill, newest first, with who placed it, a release asked for and who released it
and why.

- **Release** is for a finance approver, never the person who placed the hold, and needs a reason. When the last hold of
  an approved bill is released, the payments waiting for it are applied.
- **Ask for release** is for payables staff: it notifies the approvers and releases nothing.

A hold placed by a match exception is released the same way.

### Expense posting

Expense posting lists the bills of employees and contractors (expense claims, worker time and payroll) awaiting finance.
An employee's expense claim is listed once its business approval is done. Approve takes a posting date and approves the
bill for payment; Hold places a hold with a reason. Approved for payment lists those approved. Employee advances lists
the advances People approved, each with its bill and what was delivered, applied and is outstanding; an advance is paid
as its bill, and Apply applies a paid advance to one of the employee's claims approved for payment.

### Approvals

Approvals lists what is waiting for your decision in Accounting: bills to approve, customer invoices and credits sent
for approval, holds whose release is asked for, payment runs to approve, spending a budget stop refused and orders held
for credit. Opening a row opens its record, where the decision is made; the decision marks the row read.

A customer invoice or credit that needs an approver has **Send for approval** on its page for an editor who may not
approve it: the finance approvers who may open it are notified and the draft stays as it is until one of them approves it.
When nobody who works for the organization may approve it, the page says that no one was told: ask someone who may.
