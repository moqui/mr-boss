---
name: accounting-payment-run
title: Preparing a supplier payment run
description: Use when the user prepares or checks a payment run of supplier bills, asks why a bill is not in it, or what its approval needs.
kind: procedure
aliases: [payment run, pay suppliers, supplier payments, check run, ACH batch, pay the due bills, why is this bill not in the run, approve the payment run, execute the run, bank file]
screens: [/qapps/Accounting/Payables/PaymentRuns, /qapps/Accounting/Payables/PaymentRunDetail]
risk: confirm
---
A payment run pays the organization's due, approved supplier bills together from one bank account. Payables staff propose it,
a finance approver approves it and treasury executes it, each on Accounting's Payment run screen as the signed-in user. It
moves money: never send it for approval, approve, execute, resume, import returns or cancel it for the user, and never
change a supplier's bank account to get a bill paid.

## Steps
1. Open the run: `screen go=/qapps/Accounting/Payables/PaymentRunDetail?paymentRunId=<the run>`, or find it on Payment runs.
2. Read the header: the bank account (masked), the pay date, the status (Proposed, Approved, Executed, Cancelled), who approved
   it, and a note it shows: "Approval voided" with the reason when a change sent it back to Proposed, or "Execution not
   finished" with the reason.
3. Check the bills in the run: each bill's supplier, the bank account it pays to, due date, open amount, discount and its
   date, and the amount to pay; and the totals To pay, Bills, Discounts taken, Left out and Failed. For each bill left out,
   say its Why: on hold, already in another open run, or for ACH a supplier with no current bank account.
4. Say what the run needs next and who does it: Send for approval (payables); Approve run (a finance approver, refused while a
   bill is on hold, and not the person who started it unless self approval is on); Execute run (treasury, refused for a pay
   date in the past). The approval covers the bills and amounts as they stand: Refresh selection, Leave out or Put back after
   it, or a change to a paid supplier's bank details, voids it and the run must be approved again.
5. A bill on hold is released on the bill by a finance approver who did not place the hold, never from the run.

## After
On execution each supplier is paid on its own; one that fails has its reason on its bills and the others keep their
payments. Resume execution never pays a supplier twice. Download bank file gives the same file each time.
