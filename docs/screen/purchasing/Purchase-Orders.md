## Purchase orders

A purchase order buys from one supplier for one of your organizations. It goes **Draft**, **Awaiting approval**,
**Approved**, **Sent**, then **Completed** once everything is received or closed. It may be **On hold** (or **In
revision** while a change is open), **Rejected** by its approver or **Cancelled**. Its revision number counts the
changes to what was ordered; an approval, a send and the supplier's acknowledgement each name the revision they cover.

### The list

The views are All, Draft, Awaiting approval, Approved, not sent, Open, Late (a line past its due date with something
still to come), On hold, Received, not billed, Drop-ship (delivery still to confirm) and Closed, each with how many of
what you look for it has. On a wide screen a row opens beside the list with **Peek**. Ordered, received,
billed and balance are kept apart. Find by order or reference, supplier, buying organization, receiving facility or
status.

- **New purchase order** takes the buying organization, supplier, a reference and **Receive at** (empty takes the
  buying policy's receiving facility) and opens the draft.
- **Release from agreement** makes a draft from an active agreement at its price; more than the agreement has left is
  refused.
- On the rows selected, **Approve** (for approvers) approves each at the revision shown, and **Close remainder** (for
  buyers, with a reason) closes what is left of each. Each order is done on its own: one that fails is named.

### The order's page

The top says the supplier, the total, how far the order is received and billed and when it is due, with its stages and the
next step beside **More**. Below it stands what needs attention: a hold and why, with **Release hold** for a purchase
approver, the approval it waits for, a line that is late, and a sent revision the supplier has not acknowledged. The lines
and what came of them are on the left, the details, approvals, payments, linked records (agreements, purchase requests,
returns) and files at the right, or below on a narrow window. A box that would be empty is not shown; what may be added
to it, such as **Upload supplier bill**, **Expected receipt (ASN)** or **Return to supplier**, stands below the boxes.
**Changes log**, under More, has who changed what and when, and the holds that were released.

### From draft to sent

A draft's lines are added with **Add line** (an empty unit price takes the supplier's price), changed with **Edit** and
removed with **Remove**. **Bought as** says whether the product is goods or a service, a fixed asset or supplies, and
**Unit** offers the units that convert to the product's own. A product not usable for buying is refused. **Edit order**
sets the reference, receiving facility, delivery date, payment term and Incoterm.

**Add charge** puts the supplier's shipping, a fee or another charge on the draft, with an amount and what it is for.
Nothing is received for it and it does not keep the order open; its bill is matched by the amount, also when the
supplier bills it in parts.

- **Place** needs at least one line, and is refused for a supplier the buying policy stops. The order waits for
  approval and its approvers are notified.
- **Approve** decides the step waiting, at the current revision; **Refuse**, in the Approvals box with a reason,
  rejects the order and nothing goes to the supplier. The approval help describes the steps and the budget.
- **Send**, once approved, mails the revision's PDF to the addresses given, or to the supplier's order address, else its
  primary one. The PDF is kept on the order with the revision, and an address that already has this revision is not
  mailed again. Where your organization has a Supplier site, the mail carries a link where the supplier acknowledges the
  order and uploads its bill.
- **Print** shows the order as it is; **Print as of** shows it as it was at a date and time.

### The supplier's acknowledgement

**Record acknowledgement** enters the supplier's answer to the current revision: its reference and date, the response
(Accepted, Accepted with changes or Rejected; the last two need the supplier's reason), a promised delivery for every
line and the supplier's document. **Promise** on a line records that line's own date and quantity. An acknowledgement
changes nothing ordered: a different quantity or price is a change of the order. **Send reminder** asks the supplier to
acknowledge. The **Acknowledgements** tab lists the sent orders as Unacknowledged, Changed promise, Overdue (past the
buying policy's reminder days since the revision was first mailed) and All sent, with Record and Send reminder.

### Hold, change, cancel and close

- **Hold** (a buyer, with a reason) stops the order; a sent order goes back to Approved first. A purchase approver
  lifts it with **Release hold**; the order returns to where it was (a sent one to Approved, and Send marks it sent).
- **Change order** starts a change of an order awaiting approval, approved or sent, with a reason; the order reads In
  revision. The change page takes each line's quantity, price, required date and substitute, and the supplier,
  receiving facility, delivery date, payment term and Incoterm. **Review the change** shows now and proposed and what
  blocks a change: a quantity below what was received, billed, returned or accepted; a new supplier or currency once
  anything was received or billed; a currency changed with a price or quantity in the same revision; a substitute the
  buying policy does not allow. **Apply revision** applies it with its reason; a receipt or bill posted since the
  review refuses it. The new revision then waits for approval, which lifts the hold, and is sent again. **Let the
  change go** ends it unchanged. A change adds no line: more is ordered on a new purchase order.
- **Cancel order** (with a reason) is for an order nothing was received or billed on.
- **Close remainder** (with a reason) cancels what is left to receive on an approved or sent order. Receipts and bills
  stay; the order is completed when nothing is left open, and its unused budget is released.
- **Clone** makes a new draft with the same lines, without the supplier's order number. A clone of a drop-ship order is not
  linked to the customer's order any more, and ships to the same address until you change it.

### Lines, receipts and bills

Each line shows what was ordered, cancelled, received and billed. A service line is accepted with **Record
acceptance**, by a buyer or receiver, with the evidence. The order also shows its receipts and inspections, its bills
and their match (with **Upload supplier bill**, and **Create draft bill** for accounts payable), its revisions, and the
documents and emails sent.

### Drop-ship

A customer's order line can be delivered by a supplier straight to the customer. Once the customer order is approved,
a purchase order is made for its lines at the supplier's drop-ship facility and goes to the supplier when approved; a
line with no supplier price leaves it a draft for the buyer. The order shows the customer, the ship-to and the
customer order. When the supplier has shipped, **Confirm delivery** (every line left, with the tracking code) or
**Confirm line** (a quantity) ships and invoices the customer's order. Nothing is received into your warehouse. A
delivery the supplier reports in the Supplier app comes as a notice; the buyer still confirms it.
