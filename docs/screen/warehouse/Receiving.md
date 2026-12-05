## Receiving

Receiving records what arrives at a facility against what was expected: purchase order receipts, the return shipments
of customer returns, and transfers from another facility. A purchase receipt is received on **Receive**; a customer
return is received on its return receipt, and a transfer on its own screen.

### Receipts

The list of incoming shipments to your facilities, open ones by default. Filter by facility, supplier, source (Purchase
order, Customer return, Transfer), status and **Overdue only**. Each row shows what was expected, received and rejected
and what is still due. The board groups receipts by status and the calendar shows them by expected day; both are read
only. The list shows at most the first 2,000 matching receipts.

**New receipt** (receive role) opens the receipt to work on:

- **Purchase order**: choose an approved order part. An order part has one open receipt: if it has one, that receipt
  opens; otherwise a new one is made for what is left to receive. The facility defaults to the order's.
- **Customer return**: opens the return shipment that the return's approval made. A second one is never made.

### Receive

Choose or scan the receipt. Its header names the facility, how that facility receives (its receipt step) and how much is
due:

- **Received to each product's location**: stock goes straight to its storage location.
- **Received to receiving**: stock goes to the receiving location and waits in the Putaway queue.
- **Received into quarantine**: stock goes to quarantine and an inspection is opened for each line received.

The receipt step comes from the facility's stock policies. A receipt is also received into quarantine when the product's
tracking policy asks for inspection on receipt or a published inspection template applies to it.

For each line, enter:

- **Accepted** and **Rejected**, in the order line's unit or another unit of the product (packs too); they are converted
  to the stock unit, and the unit you entered is kept on the receipt.
- **Rejection reason**, needed when anything is rejected. Rejected units never become stock; the people who manage the
  facility's stock policies are notified.
- **Lot** (required for a lot-tracked product), and **Expires**: empty takes the product's shelf life.
- **Serial numbers**, one per accepted unit, each unique and not already in stock.
- **To location**: empty follows the receipt step. When stock goes to its storage location, the message after Receive
  says which location was chosen and why.

Receiving more than was ordered is refused beyond the over-receipt tolerance of the stock policies, which is zero
unless it is set. Pressing Receive twice records one receipt; the second answers "Already received".

**Generate serials or lots** fills the serials or lots of many units from a first value, or from the product's tracking
pattern when the first value is empty. The preview marks each value that already exists or repeats; nothing is received
until you confirm.

### Finishing a receipt

- **Finish receipt**: for a receipt that did not all arrive. Choose what happens to what did not arrive: **Backorder it on
  a new receipt**, or **Close it on the order** (it is cancelled on the purchase order). A reason is required. Only what
  was received stays on this receipt, and it is then delivered.
- **Receive all as expected**: accepts every remaining unit as expected and delivers the receipt, after a confirmation.
  It is refused when a line needs a lot or serial numbers.

A delivered receipt may bill a supplier set up for self-billing, for the accepted quantity only; otherwise Accounting
enters the supplier's bill.

### Receive without an order

**Receive without an order** records stock that arrived with no order: facility, product, quantity and unit, lot,
expiry, serial numbers, location and a reason (required). The stock belongs to the organization that owns the
facility. **Unit cost** needs financial read access; empty takes the product's approved standard cost, or else its last
cost.

### On a handheld

Handheld Receive scans the receipt, then the product, and asks for a confirmation before it posts.

### Who may receive

Anyone in Warehouse sees the receipts of their facilities. Receiving, New receipt and finishing a receipt need the
receive role.
