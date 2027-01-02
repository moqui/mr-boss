## Store orders, carts and recovery

A cart is an order a shopper has not submitted yet. When the shopper checks out and pays, the cart is placed as an
order and shows under Orders; until then it shows under Carts. Orders and Carts are for store managers, store operators,
subscription operators and the Commerce administrator. No one changes an order here: **Order again** starts a new cart
from it, for operators and the administrator. A store manager reads the orders of their stores, with the amounts.

### Orders

**Orders** lists the submitted orders of your stores, never open carts. Find by store, order, name or reference,
**Status**, **Attention** (payment hold, any hold, cancellation requested, placement waiting, notice not delivered) and
**Payment** (unpaid, promised, authorized, paid, payment hold, no charge, not due). The payment and fulfillment columns are
worked out from the order's payments, invoices and shipments; a cancelled or rejected order's payment is **Not due**.
The buttons at the top show what needs attention, with how many orders of what you look for it has; on a wide screen a
row opens beside the list with **Peek**. A payment hold is Accounting's to release; a cancellation request is Customer Service's. A row whose placement is waiting
opens its cart, the others the order.

### An order

An order's page is to read: its facts and stages, what needs attention (a hold and who releases it, a change or
cancellation the customer asked for, a late or unpaid order), the items and how far each is shipped, the delivery, the
payments, and the linked cases, returns, invoices and notices with whether each notice was delivered. Under **More**,
**Open in Customer Service** and **Open in Accounting** open the same order there, if you may.

**Order again** makes a new open order for the customer with the items the store still sells, at today's prices. No
payment is copied and nothing is placed or charged. A store manager does not have it.

### Checkout states

A cart's checkout goes through these states, shown as **Checkout** on the list and the cart:

- **Editing**: the shopper is filling in checkout. **Ready**: everything needed is given.
- **Review required**: something changed (a price, the delivery quote, a promotion limit or a promotion that ended) and the
  shopper must accept it before paying; the usual reason a checkout stops.
- **Payment pending**: submitted, waiting for the payment. A payment that does not go through returns it to Ready.
- **Placement pending**: paid, or nothing to pay, and being placed as an order.
- **Completed**: placed as an order. **Expired**: not submitted within two days of starting checkout, or a
  guest's who signed in and goes on with a checkout of the account.
- **Cancelled**: given up, or its kept payment was refunded by staff.

### Carts

**Carts** lists the open carts of your stores, latest shopper activity first, with the customer ("Guest" for a shopper
not signed in), lines, value, last activity, the checkout state and the cart's state. The **State** filter words map to
the checkout like this:

- **Active**: no payment or placement in progress, not idle past the delay and not closed; a cart made by staff is
  active too.
- **Abandoned**: no shopper activity for longer than the store's inactivity delay (60 minutes unless the store sets its
  own) and no payment or placement in progress; its checkout may be Editing, Ready or Review required.
- **Checking out**: Payment pending or Placement pending.
- **Placement waiting**: Placement pending and stuck: the order changed after it was paid, a refund was started and not
  finished, or placement failed five times. The payment is kept.
- **Closed**: the shopper's access to the cart was closed.
- **Made by staff**: a cart made by Order again on an order; it has no shopper.

### A cart

The cart's page is read only: staff never change a shopper's cart or sign in as the shopper. It shows the value, lines,
last activity and checkout state, the lines with their prices, and the checkout: totals frozen, when it is due and the
payment's state.

### Placement waiting

A placement waiting for staff shows what was paid and why the order was not placed. **Resolve placement** is for the
Commerce administrator; others are told the payment is kept. Choose:

- **Place the order again**: placement is tried once more as it was paid; an order changed after the payment is refused
  again.
- **Refund the payment and cancel the cart**: the payment is released, or refunded when it was captured, and the cart is
  cancelled. Nothing changes unless the provider confirms; when its answer is not known the placement stays waiting and
  the outcome is looked up in Accounting.

A reason of 3 to 255 characters is required.

### Recovery

**Recovery history** says whether a reminder may go to the cart and why not, the customer's consent, the store's policy
and each reminder sent with its outcome and whether its link was used. A cart is reminded only when the store's recovery
is on with built-in recovery as its sender and a current Cart Recovery email, the cart is a signed-in customer's (never
a guest's or staff's), it is open, not checking out and not empty, the customer turned on this store's cart reminders
and verified their email, it has been idle past the delay and within the recovery window, and it is under the most
sends. The store sends reminders on its own
once recovery is on.

**Send recovery**, for a store operator or the administrator when the cart is eligible, shows the exact message, asks a
reason for the send and sends one. Its link works once, for the customer's own signed-in account, and restores the cart
repriced. A cart that changed since the page was opened is refused; reload. Nothing in the cart changes.

### Cart recovery report

Reports > **Cart recovery** counts, for the Shop carts opened in the period, by store and currency: carts opened,
abandoned, signed in, recovery sends, delivered, recovered orders and their value, and placed. Choose the store, period,
day and currency; **Export CSV** holds the same rows.
