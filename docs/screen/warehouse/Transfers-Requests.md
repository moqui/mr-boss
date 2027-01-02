## Transfers and Stock Requests

A transfer moves stock from one facility to another facility of the same owner, with a time in transit between. A
stock request asks for stock to be brought to a facility; once approved it is filled by a transfer or by a move. A move
within one facility is on **Transfers > Move**.

### Kinds of transfer

- **Transfer**: between two of the owner's facilities.
- **Subcontract dispatch**: material sent to a supplier's custody facility for work on a production run, under a
  service order.
- **Subcontract return**: material coming back from the supplier's custody facility.

### Transfers

The transfers from or to your facilities: a list, a board by status and a calendar by due date. Find by either facility,
origin, destination, status (Input, Picked, Shipped (in transit), Delivered, Cancelled), **Overdue only**, production
run or operation, and service order. Each row shows the kind, the two facilities, what was shipped and received, what
is in transit and the due date. **Custody at supplier** lists the stock that suppliers hold for you.

**New transfer** takes the origin and destination, the products and quantities, the ship and due dates and a reference.
With a **Subcontract service** (a service order item and its production work) it is a subcontract dispatch. A transfer
is refused between a facility and itself, between facilities of different owners, from or to a closed facility, and for
products that are not stock.

### Sending

On the transfer's screen, at the origin:

- **Pick** picks the stock for a line, as for an order but with no reservation.
- **Send stock** sends stock on a line: empty sends what was picked for the line, or else what is left. Only available
  or on-hold stock of the transfer's owner can be sent, never stock reserved for orders or held for inspection. Sent
  stock leaves the origin and is in transit, at its cost.
- **Ship** ships the transfer once every line is sent. **Ship short** lowers each line not sent in full to what was sent;
  a line with nothing sent is cancelled.

For a subcontract dispatch, **Move stock with no transit step** moves the stock straight to the supplier's custody
facility; a dispatch sent all this way is shipped and delivered at once.

**Transit** shows what is on the way. Its value shows only with financial read access.

### Receiving

At the destination, **Receive what arrived**: the quantity accepted, the quantity rejected with its reason, and the
location (empty follows the facility's receipt step). The stock arrives at the cost it left with, keeping its lot,
serial and expiry, and is inspected when a purchase receipt of it would be. The transfer is delivered when nothing is
left in transit. A transfer may be received in parts.

**Custody at supplier** on a subcontract dispatch shows the run's materials at the supplier. **Receive output** records
the finished output on the run, the service accepted on the service order, and the serials from a first serial.

**Transfer sheet** prints the transfer with its lines, the stock sent and lines for signatures.

### Stock requests

A request is **Draft**, **Submitted**, **Approved**, **Completed** or **Cancelled**. **New stock request** takes the
facility it is for, the date it is needed by and notes; **Add item** adds a product and quantity while it is a draft or
submitted.

- **Submit** sends it for approval.
- **Approve** turns each item into an approved requirement.
- **Allocate** fills an item: from another facility it makes a transfer, from the request's own facility it moves the
  stock there. An item cannot be allocated beyond what was approved.
- **Complete** and **Cancel** end the request.

**Items and progress** shows, for each item, what was requested, approved, allocated, transferred and received, and
what remains.

### Who may do what

Everyone in Warehouse sees the transfers and requests of their facilities and may make a stock request. New transfer,
dispatch moves and Allocate need the move role; Pick the pick role; Send stock the issue role; Ship the ship or issue
role; Receive the receive role; Receive output the issue role. Approving a stock request needs the stock planner role. Who raised a request, or a
stock planner, adds its items, submits and cancels it; the move role or a stock planner completes it.
