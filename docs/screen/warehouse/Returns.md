## Returns

A return is goods coming back from a customer, or going back to a supplier. The same return screen opens in Customer
Service, Purchasing, Warehouse, Accounting and Commerce; each shows the part of the work that app does.

### Who does what

| App | Customer returns | Supplier returns |
| --- | --- | --- |
| Customer Service | Authorizes, issues the return label, sends the RMA, closes what will not come back, cancels | |
| Purchasing | | Authorizes with the supplier's RMA, orders replacements, cancels |
| Warehouse | Receives the goods into quarantine and inspects them | Sends the stock back and ships it |
| Accounting | Settles: credit, refund or replacement | Settles the supplier's credit |
| Commerce | Reads the returns of its stores' orders | |

Warehouse never authorizes or settles. Customer Service may settle a customer return for a user with finance rights;
otherwise, and for supplier credits, Accounting settles. Credit and refund amounts show only to people with financial
read access.

### The usual flow

A return is **Created** with its items, **Requested** when submitted for authorization, and **Approved** when
authorized. Approving a customer return makes its return shipment; a supplier return's shipment is made from the
return. The goods are then received (customer) or sent back (**Shipped**, supplier), inspected, and settled; the return
is **Completed** when nothing is left to do. A return may be **Cancelled** while nothing of it is received, sent or
credited.

### Statuses

A return and each of its items have one of these statuses.

| Status | What it means |
| --- | --- |
| Created | Being prepared: items can be added and changed. |
| Requested | Submitted and waiting for authorization. |
| Approved | Authorized; the goods may come back or be sent back. Some lists call it "Authorized". |
| Shipped | A supplier return sent back to the supplier. |
| Received | The goods are handled at the warehouse: received, or the rest closed as not coming back. Settlement may still be open. |
| Completed | Every item's credit, refund or replacement is done; nothing is left to do. |
| Manual Response Required | Someone must decide how to settle it; it waits on the settlement list. Warehouse's filter calls it "Waiting for settlement". |
| Cancelled | Withdrawn before anything was received, sent or credited. |

### Items

**Eligible items** lists what may still be added: for a customer return, the invoiced lines of the order less what was
returned already; for a supplier return, accepted purchase receipts by receipt and lot, less what was sent back, at most
what is on hand. **Add** takes the quantity, the reason and what is asked for (credit, refund or replacement).

**Items** shows each item's authorized, received or sent, accepted, rejected and settled quantity.

### Receiving a customer return

The return's receipt has **Receive** for each item: the quantity accepted, **Rejected at the dock** with its **Rejection
reason**, the **Lot**, **Serial numbers** (one per accepted unit) and the **Quarantine location** (empty uses the
facility's). Accepted stock goes into quarantine with an inspection for each box. Nothing returned is sellable until
the inspection's disposition releases it, scraps it, or sends it back to the customer.

When the organization does not settle returns separately, its returns are received when the return shipment is
delivered, so there is no Receive; the screen says so.

### Sending back a supplier return

**Send back** issues, for each item, the stock that holds its receipt; a quarantined unit goes only as far as its
inspection's Return to supplier disposition covers. **Ship** ships the supplier return with the carrier's tracking code,
and its items become Shipped. Expired stock may be sent back.

### Panes

**Shipments and receipts**, **Inspection and disposition**, **Settlement** (read only outside Accounting), **Files** and
**Conversation**. The Warehouse view prints the RMA receiving slip or the supplier-return slip.

### Who may do what in Warehouse

Everyone in Warehouse sees the returns of their facilities. **New return** for a customer return, and receiving it,
need the receive role. A supplier return is created by a quality manager; sending stock back needs the issue role, or
the quality manager role for held or quarantined stock; shipping it needs the ship role.
