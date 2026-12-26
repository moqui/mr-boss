## Payment Runs

A payment run pays the organization's due supplier bills together, from one bank account, by ACH bank transfer or by
check. It is proposed by payables staff, approved by a finance approver and executed by treasury. Payables > Payment
runs lists the runs with their bank account, pay date, total, progress and status.

### Statuses

- **Proposed**: the run is being prepared; its bills can be changed.
- **Approved**: a finance approver approved the bills and amounts as they stand. Changing the selection, or a change
  of the bank account an ACH run pays a supplier into (it was changed or removed, it ends by the pay date, or a newer one
  was added), sends the run back to Proposed, and the header says why. A change of a card or of another account does not.
- **Executed**: every payment of the run is made and applied.
- **Cancelled**: cancelled before it was executed.

### Starting a run

New run takes the bank account to pay from, ACH bank transfer or Check, Bills due through, the pay date and a note. The
run selects the organization's approved bills open in its base currency and due through that date, and bills whose
early-payment discount is still open on the pay date. Some bills are left out and listed with Why: a bill on hold, a
bill already in another open run, and for ACH a supplier with no current bank account. A bill that is in a run cannot
be put in another until that run's payment is applied or the run is cancelled.

### The run

The header shows the bank account (masked), the pay date and status, who approved it, and the one action the status
calls for:

- **Send for approval**: notifies the finance approvers of the organization, or says that there is no one else to
  tell: ask someone who may approve.
- **Approve run**: for a finance approver, refused while a bill in the run is on hold. The person who started the run
  cannot approve it unless self approval is turned on, and then the approval is marked self-approved.
- **Execute run**: for treasury, pays each supplier in the approved run. A pay date in the past is refused.
- **Resume execution**: shown when an execution did not finish, with the reason in the header. Suppliers already paid
  are not paid again.
- **Release the payments left out**: shown to treasury when the bank file leaves a payment out (see Execution and returns).

Approve run, Execute run, Resume execution, Write a new bank file and the first download of the bank file ask for your password when you signed in
more than five minutes ago.

The totals are To pay, Bills, Discounts taken, Left out and Failed. Bills in the run lists each bill with its supplier,
the bank account it pays to, due date, open amount, discount and the date the discount is open through, the amount to
pay and, once executed, its payment (with the check number) and result. Leave out takes a bill out of the run with a
reason; Put back returns one you left out.

Until an ACH run is executed, the header counts the suppliers whose bank account changed since they were last paid, and
each of their bills says so under Pays to, with the date of that payment. Check such an account with the supplier before you
approve the run.

More holds Refresh selection (selects the due bills again), Download bank file (the same file each time it is
downloaded), Import bank returns and Cancel run with a reason.

### Execution and returns

Each supplier is paid on its own: holds, approval, open amounts, discounts and bank account are read again first. A
supplier that fails has the reason on its bills and the others keep their payments. A discount taken is applied to the
bill as a prompt-payment credit before the payment. A check is numbered; an ACH run's bank file holds only the run's
payments, each to the bank account the run was approved with. When a supplier's account changed after the payment was made and
before the file, the payment is left out and its bills say so: choose **Release the payments left out**, which cancels those
payments, then Resume execution, and propose another run for the bills. The same goes for a payment the file cannot carry, such as one
to an account whose routing number is not nine digits, or that waits for another person's approval: its bills say why, and a payment that
waits loses its request when it is released.

When a finance approver cancels the run's bank file on the bank account's page, its payments are open again and keep their posting,
and nothing pays them until a new file is written. The run says who cancelled the file and when and which payments are in no bank file,
Download bank file gives none, and the execution is not resumed. **Write a new bank file** names the number and total of the payments and
writes it. It takes someone who may both execute and approve payment runs, such as an accounting administrator, and a sign-in of the last
five minutes. Then resume an execution that did not finish. A payment whose supplier changed the account meanwhile is not in that file:
give it the current account, and make a file from the bank account's page. One given a date after the run's pay date meanwhile goes in
a file from that page too, once its date has come. An approver of payment runs makes that file: a scheduled job sends no payment of a run
whose file was cancelled. A file made from that page, also a Positive Pay file, leaves out the payments that wait for the run's new file
and names the run.

Cancel a bank file only when the bank does not have it. Its payments go in the next file, so a file that was uploaded would be paid twice.
One that the bank has answered is not cancelled.

Import bank returns takes the bank's NACHA return file, or its pasted contents. A returned payment is declined, its
posting reversed, its bills marked Returned with the bank's reason and the discount credits on them cancelled.

### Payment terms and discounts

A bill's due dates and discounts come from its payment terms, set when it is approved. In Settings > Payment terms a
term can have up to three portions, each a share of the total due some days after the bill date, with an optional
early-payment discount within a number of days. New bills take the lines in effect; issued ones keep their own.

### Payables workbench and settlement review

The Payables workbench shows one supplier's open bills, with due dates, discounts and holds, beside its credits and
payments. Add allocation applies a credit or payment to a bill, and Add discount or write-off adjusts what remains.
Preview settlement opens the settlement review: the allocations, adjustments and each document's balance before and
after. Confirm settlement applies it; if the selection changed after the review was prepared, go back and preview
again. A review expires and is seen only by the person who prepared it.
