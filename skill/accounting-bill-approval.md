---
name: accounting-bill-approval
title: Reviewing, approving and holding supplier bills
description: Use when the user reviews a supplier bill, asks what it needs before approval or payment, sends it for approval, or asks why it is on hold.
kind: procedure
aliases: [approve the bill, supplier bill, vendor invoice, bill on hold, release the hold, ask for release, send the bill for approval, why is this bill held, match exception, over budget bill]
screens: [/qapps/Accounting/Payables/Bills, /qapps/Accounting/Payables/BillDetail, /qapps/Accounting/Payables/BillDetail/Holds, /qapps/Accounting/Approvals]
risk: confirm
---
A supplier bill comes in, is sent for approval, approved for payment by a finance approver, and may be held at any point
before it is paid. Read it on Accounting's bill screen as the signed-in user. The approval and a hold's release are decisions
of people who may make them, on the bill or in Accounting's Approvals: never press Send for approval, Approve bill, Approve
over budget, Place hold, Release or Ask for release for the user, and never present a bill as approved until the page says so.

## Steps
1. Open the bill: `screen go=/qapps/Accounting/Payables/BillDetail?invoiceId=<the bill>`, or find it on Bills, whose tabs are
   queues (Incoming, Awaiting approval, Held, Approved, Due, Overdue, Credits, All).
2. Read the header: the supplier's reference, bill and due dates, payment terms, status, and the one primary action the status
   offers (Send for approval on an incoming bill, Approve bill on a received one, shown only to someone the organization's
   approval rules for bills let decide it). A banner names every
   open hold; while one is open the bill is not approved, paid, put in a payment run or settled.
3. Check what the approval will meet: the Match tab (quantities and prices against the order and receipts, where a match
   exception places a hold), Budget details (a budget Stop refuses the approval unless someone who may pass it gives a reason
   with Approve over budget), Items and taxes and Files. Name only what the page shows.
4. For a hold, read the Holds tab: its reason (Match exception, AP review, Supplier dispute, Bank detail change), who placed
   it, a review day, and whether a release was asked for. Release is a finance approver's, with a reason, never the one who
   placed the hold; payables staff use Ask for release, which notifies the approvers and releases nothing.
5. Say in a few lines what stands between the bill and payment, and who acts: payables sends it, a finance approver
   approves it or releases its hold, a payment run pays it.

## After
An approved bill takes its due dates and discounts from its payment terms and can then go in a payment run. When the last
hold of an approved bill is released, the payments waiting for it are applied. Accounting's Approvals lists the bills and
releases waiting on the user; opening a row opens the bill, where it is decided.
