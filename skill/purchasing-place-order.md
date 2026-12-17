---
name: purchasing-place-order
title: Placing and sending a purchase order
description: Use when the user checks a draft purchase order, places it for approval, asks where its approval stands, or sends it to the supplier.
kind: procedure
aliases: [place the purchase order, send the PO, approve the PO, approve PO, purchase order approval, who approves this order, why was the order rejected, order awaiting approval, PO to the supplier, check this purchase order, budget on the order]
screens: [/qapps/Purchasing/Orders/PurchaseOrders, /qapps/Purchasing/Orders/OrderDetail, /qapps/Purchasing/Approvals]
risk: confirm
---
A purchase order goes Draft, Awaiting approval, Approved, Sent, then Completed, on Purchasing's order screen as the signed-in
user. Place sends it for approval; its approvers decide the steps the organization's approval policies give it, at its
current revision; only then does the buyer Send it. Never place, approve, refuse, send, hold or cancel an order for the user,
and never tell them an order may be sent before the page shows it Approved.

## Steps
1. Open the order: `screen go=/qapps/Purchasing/Orders/OrderDetail?orderId=<the order>`, or find it on Purchase orders by view
   (Draft, Awaiting approval, Approved, not sent, Open, Late, On hold).
2. Check a draft before it is placed, in a few lines: the supplier and buying organization, Receive at, each line's product,
   quantity, unit price (empty takes the supplier's price) and required date, the totals, the delivery date, payment term and
   Incoterm. Place needs at least one line and is refused for a supplier the buying policy stops.
3. Read the Approval section: each step, who may approve it, who has, and on the order the budget (an account's budget,
   what this order takes and what is available, shown to approvers). Say what waits and on whom. A decision is refused for
   someone who is not the step's approver, approved an earlier step it keeps separate, or entered the order where the step
   does not allow it.
4. A change to a line, quantity or price after placing makes a new revision: earlier decisions no longer count and the first
   step is asked again. A refusal makes the order Rejected and nothing goes to the supplier; say its reason.
5. Once Approved, Send mails the revision's PDF to the supplier's order address (or the addresses the user gives).

## After
The approver decides on the order or in Purchasing's Approvals, never through you. After sending, Record acknowledgement
enters the supplier's answer; a different quantity or price from the supplier is a change of the order (Change order).
