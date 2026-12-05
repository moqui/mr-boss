## Orders and commercial changes

A sales order is the customer's commitment: an accepted quote, an order entered directly, or one from a store or another
app. Once placed, its commercial terms change only through a change proposal that a sales approver decides and a change
operator applies.

### Orders

Orders lists the sales orders you may see, with the saved lists Recent, Awaiting approval, On hold, To fulfill, Part
fulfilled, To invoice, Drafts and Cancelled. Each row shows the state, open holds, the total, how much has shipped (per
unit) and been billed (per currency), when it was placed and its owner. Quotes not yet accepted, quote templates and
open carts are not listed. **Mine** shows only yours.

**New order** takes the selling organization, the customer and contact (who gets the confirmation), an opportunity, the
currency, a store (empty for an order with no store, taxed through the seller's tax gateway), the required date and the
customer's reference (PO). Selecting rows offers **Approve** and **Close remainders**; each order goes on its own and
one refused is named.

### An order

The header shows the customer and their PO, the seller, the store or none and, for an accepted quote, when it was
accepted; the Holds box lists each open hold. The main action follows the state:

- **Add line** on an empty direct draft, then **Place**. An order with no store mails its confirmation to the contact,
  else the customer, once when placed.
- **Approve** while it awaits approval (see the approvals help); the credit check may hold it instead.
- **Hold** (under More) places a hold with a reason: a Manual hold for a sales approver, a Change hold for a change
  operator. **Release** on the Holds box ends one with a comment. Sales releases Manual and Change holds only; a credit
  or payment hold is Accounting's.
- **Cancel remainder** cancels what is left to ship; what was shipped and billed stays.
- **Change ships from** sets another warehouse, store or plant of the seller while nothing is reserved or shipped.
- **Copy as a new order** starts a new draft; **Make recurring** starts a recurring order from an approved one.

Below are Overview, Items (with shipped and billed), Fulfillment (each shipment), Invoices and payments (for those who
read receivables), Changes, History, Conversation and Files. There is no print of the order in Sales: the confirmation
as placed is kept by Customer Service.

### Commercial changes

A change proposal changes a placed, approved or held order: a new unit price, a higher quantity or a new line, a new
ship date, ship-to address, ship method or carrier. Customer Service may file it from a case; Sales files it with **New
change** on the order or on Changes. A proposal records the customer's agreement and the reason.

Changes lists them: To decide, Approved (to apply), Applied, Stale and All. A proposal reads Requested, Needs
information, Approved, Applied, Rejected, Cancelled or **Stale** (the order changed since it was filed; file it again).

On a proposal:

- **Impact** shows each line before and after, with what is reserved, picked, packed, shipped and billed. **Effects**
  shows the order total before and after, a tax estimate, freight and the customer's credit standing.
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
approves orders and decides changes. A commercial change operator files and applies changes and sees the organization's
open orders to do so. Customer Service files
changes and handles cancellations and substitutes on its side.
