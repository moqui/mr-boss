## Orders and commercial changes

A sales order is the customer's commitment: an accepted quote, an order entered directly, or one from a store or another
app. Once placed, its commercial terms change only through a change proposal that a sales approver decides and a change
operator applies.

### Orders

Orders lists the sales orders you may see, with the saved lists Recent, Awaiting approval, On hold, To ship, Part
fulfilled, To invoice, Drafts and Cancelled, each with how many of what you look for it has. To ship has the orders with
something left to ship, those shipped in part too; To invoice those of which more has shipped than is billed. Each row shows the state, open holds, the total, how much has shipped (per
unit) and been billed (per currency), when it was placed and its owner. Quotes not yet accepted, quote templates and
open carts are not listed. **Mine** shows only yours.

**New order** takes the selling organization, the customer and contact (who gets the confirmation), an opportunity, the
currency, a store (empty for an order with no store, taxed through the seller's tax gateway), the required date and the
customer's reference (PO). Selecting rows offers, to who may use them, **Approve**, **Hold** and **Release** with a reason (of the
holds people placed), and **Close remainders**; each order goes on its own and one refused is named. On a wide screen a row opens
beside the list with **Peek**.

### An order

The page has the customer, the main facts and the stages at the top, then what needs attention with who can do something
about it, the items and shipments, and beside them the delivery, the payments and the linked records: the opportunity,
agreements, changes, invoices, cases and returns. A box that would be empty is not shown. The one main button follows
the state:

- **Place order** on your own draft with a line. An order with no store mails its confirmation to the contact, else the
  customer, once when placed.
- **Approve** for an approver while it awaits approval, with the rules it meets, the warnings and the total as it is now
  (see the approvals help); the credit check may put it on hold instead.
- **Edit** while it is not approved, for the order's representative: name, customer reference and terms there; a line by
  its name (quantity, price with a reason, description, required-by date); **Add lines** for several products, a pasted
  list or the shipping charge; the delivery box for the address, method and dates; **Payment**, and **Promo code** on an order
  of a store. A customer's new card is added in the payment's **New card** (see Customer Service's orders help). A field you
  empty is cleared. If someone else changed the order meanwhile nothing is saved, and the message
  says so.
- **Propose change** once it is approved (below), and until it is completed. Where an organization has its sales orders
  approved, an order in processing changes by a proposal too. Of an order with one part approved, that part changes by a
  proposal and the others by **Edit**: both are there.
- **Send lines to another address**, in the menu of the delivery box while the order is not approved, makes a part of the
  lines you choose, with its own address, method and dates. In an order of several parts, **Move lines to another part**
  puts lines together again, and a part without a line is gone. Shipping, tax and promotions are worked out again for each
  part, so the total may change; the message says so. A payment not authorized yet is divided with the lines; one that is
  authorized stays as it is, and the message says what a part still needs. Instructions and a gift message stay with the
  part they were written for.

Under **More**, what you may do with this order:

- **Hold**, with a reason, which ends with the order: a Manual hold by a sales approver, a Change hold by a change operator. **Release** beside the
  hold ends one with a comment. Sales releases Manual and Change holds only; a credit or payment
  hold is Accounting's.
- **Cancel order** cancels all of it, with a reason; **Cancel what is left** what has not shipped, and what
  was shipped and billed stays. Nothing is charged or refunded by it, and the window says what becomes of a
  card's authorization. **Cancel order** releases it at its gateway right after. After **Cancel what is left**
  it is released once everything shipped is billed and paid another way: a card payment captured or a check
  received counts, one only promised or authorized does not. Until then it stays, with an alert when nothing
  on the order needs it. The gateway is asked first, and a card charged there by hand is recorded, not
  released; charged for another amount, it is not recorded, and an alert says what the gateway took. One the gateway does not release is tried again each day a few times and is then Accounting's; so
  is one whose gateway has no release here. Money already taken that is left over pays the order's unpaid
  invoices that are not disputed, and the page says what no invoice has. Money that waits, as its posting is
  in the error journal, a person took it off an invoice or it is in another currency, pays nothing yet, and no
  other card is charged for what it covers. A payment authorized for a cancelled part is never charged. An
  approved order nothing has shipped of is cancelled by a proposed change.
- **Change ships from** sets another warehouse, store or plant of the seller until the order is approved or its stock is
  reserved. Afterwards Warehouse moves it.
- **Copy as a new order** starts a new draft, which is placed once a line of a product not sold any more, named on the copy,
  is removed; **Make recurring** starts a recurring order from an approved one.
- **Print as it is now (PDF)** is neither stored nor sent. **Confirmation** says when the confirmation was sent and to
  whom; who approves orders has **Resend confirmation**. **Changes log** says who changed what, when and why.

The menu of an approved part has **Create shipment** for who makes shipments in Warehouse and **Create invoice** for who
invoices in Accounting. Each takes what is left of the part, once: Warehouse picks and packs the shipment, and the invoice
is a draft until Accounting finalizes it.

### Commercial changes

A change proposal changes a placed, approved or held order: a new unit price, a higher quantity or a new line, a new
ship date, ship-to address, ship method or carrier, or a charge added to it: shipping, a fee or another, with its amount and
what it is for. A store's order takes no shipping charge while the store works that out. Customer Service may file it from a case or an order; Sales files it
with **Propose change** on the order or **New change** on Changes. A proposal records the customer's agreement and the
reason. Before it is saved it says whether it is applied at once, which an organization may allow to who may approve and
apply it, or waits for another approver. A change that meets one of the organization's approval
rules for sales orders always waits, for that rule's approver (see the approvals help). A line the order works out itself
(a promotion's, a store's shipping, tax) takes no change, and the quantity of a discount or a charge is not raised: change
its amount.

Changes lists them: To decide, Approved (to apply), Applied, Stale and All. A proposal reads Requested, Needs
information, Approved, Applied, Rejected, Cancelled or **Stale** (the order changed since it was filed; file it again).

On a proposal:

- **Impact** shows each line before and after, with what is reserved, picked, packed, shipped and billed. **Effects**
  shows the order total before and after, a tax estimate, freight and the customer's credit standing.
- **Approval rules**, when the change meets any, shows each with its approver and its state. A cancel meets none, unless
  the order's total rises by it, as when it loses free shipping. A change whose shipping and tax take the total over an
  amount rule waits for that rule with the total it came to; once that is approved, a little more shipping or tax (up to
  1 % or 1.00) is approved with it.
- **Decide** approves or refuses (a refusal needs its reason). The person who proposed or changed it does not decide it.
  An approval holds until the date shown.
- **Apply** changes the order. The order is held while it changes, and the hold is released when done. Apply is refused
  if the order or proposal changed, the approval expired, a line is being picked, the quantity has shipped, a finalized
  invoice covers it, a new line's product has no price, or what is reserved, picked or billed changed since the impact
  was shown. A shipped or invoiced quantity needs a return or credit.
- **Send confirmation** mails the applied change to the customer; **Applied change (PDF)** is the stored document.
- **Withdraw** (under More) ends a proposal; it stays in the history.

### Who does what

Representatives and managers enter and place orders, and file changes of the orders they may edit. A sales approver
approves orders and decides changes; one that meets an approval rule is decided by who that rule names. A commercial change operator files and applies changes and sees the organization's
open orders to do so. Customer Service files changes and handles cancellations and substitutes on its side.
