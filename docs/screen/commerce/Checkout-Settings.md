## Checkout, shipping, payment and tax settings

Settings > Checkout holds what a store's shoppers meet at checkout: who may buy and where to, how orders ship and what
delivery costs, which payments are taken, how tax is shown, cart recovery and subscription offers. Choose the **Store**
at the top. Settings is for store managers and the Commerce administrator, who change these settings; to anyone else
given Settings each change is disabled with "Needs store settings access, which an administrator can grant."

### Readiness for purchase

The strip at the top lists what a purchase needs, not ready first: payments, delivery, local rates, tax, the Terms page,
the support queue and the sites' Support pages. Each is **Ready**, **Check** (a warning) or **To fix** (it blocks
checkout), and the chip says **Ready for checkout** or how many things there are to fix. The same findings show in the
store's readiness.

### Checkout policy

**Change policy** sets:

- **Checkout as**: Guest or account, Account only or Guest only.
- **Destinations**: the countries or zones the store sells to; empty sells anywhere the rates deliver.
- **Stock disclosure**: availability bands, availability with backorder disclosed, or hidden.
- **Terms page**: whether buyers accept the site's published Terms page.
- **Purchase contact phone**: optional, required or not asked.
- **Support queue**: where customers' requests go, one of the queues the organization offers its customers.

**From** dates the change (empty starts now; a past date is refused) and **Reason for the change** is required. A change
dated later is noted under the policy and applies from its date; until then checkout keeps the current values.

### Shipping

- **Ship options** are the carrier and method pairs offered, in order, with an optional markup percent or amount. With
  none of its own, the store offers every method of each carrier it has a gateway for. **Remove** asks for a reason.
- **Shipping gateways** bind a carrier to a gateway approved for it, with billing, the carrier account and insurance.
  A gateway is shown as **Carrier rates** or **Local rates**. Replacing or removing a carrier's gateway needs a reason.
  With no gateway the store delivers nothing; a store of digital items only needs none.
- **Carriers in Warehouse** opens the carriers, which Warehouse keeps.

### Local rates

A local rate charges an amount for a zone (a country, state or group of them), optionally for one method, within a
weight band and a value band, in a currency, from a date. A band includes its lower bound and stops below its upper
one. Where several rates match, the lowest **Priority** wins; two rates that could match the same sale at the same
priority are refused. **Change** saves a rate from a date (a rate in effect ends there) and **End** ends it, each with a
reason; an ended rate is not changed, add a new one.

A carrier on the local gateway with no local rate would ship free, so readiness blocks checkout until rates are added.
A destination no rate matches gets no delivery, never free delivery.

The **Simulator** quotes a sample cart (country, state or province, cart value, weight) and shows each option's quote,
or **No delivery**, with the rule that gave it.

### Payment gateways

**Set gateway** chooses, for a payment instrument, one of the gateways enabled for the store's organization; others are
refused. Each row shows the gateway's capabilities (hosted checkout, saved methods, off-session, or card payment only).
Shop takes payment on a hosted payment page, so a store with no gateway that has one takes no payment. Replacing or
removing a gateway needs a reason. **Payment methods in Accounting** opens the gateways, which Accounting keeps;
credentials are never shown here.

### Tax

**Change tax** sets the tax gateway, at once, and from a date whether prices are shown **Excluding tax** or
**Including tax** and the origin (one of the store's fulfillment facilities), with a reason. **Preview tax** calculates
a sample sale and shipping to a destination, line by line with each authority and rate. **Tax authorities in
Accounting** opens them.

### Cart recovery

**Change recovery** sets recovery on or off (nothing is sent while off), the inactivity delay (15 minutes to 30 days
after the shopper's last change), the sender, the most sends a cart (1 to 5), the recovery window in days, the
checkout's optional emails and the news and offers list. The sender is built-in recovery, or a Marketing automation
while an active one of the organization has this store's abandoned cart trigger; only the chosen sender sends. The
recovery email itself is the store's Cart Recovery email, set on the store's Emails tab.

Only a signed-in customer who turned on this store's cart reminders, with a verified email, is reminded; a guest's
cart never is. One reminder per visit to the cart, and none once it checks out.

### Subscription offers

**New offer** sells a paid-access product of the assortment on a fixed plan at its catalog price, renewing
automatically (which needs the buyer's consent and a gateway that charges a kept card) or as a prepaid term bought
again, with retry days after a failed renewal charge and a terms version. **Change** ends the offer and starts the
next, so current subscriptions keep the terms they accepted; **End** stops new subscriptions while current ones renew.

A renewal is not charged while the organization may not use the card's gateway (Admin, Connections), or when the
customer has agreed to no card: it waits, and the customer is told that the subscription needs a card. When the gateway
may be used again nothing is charged by itself. Admin says then how many renewals with a card kept at that gateway wait.
Find them under **Customers**, **Subscriptions** with the **State** Renewal payment due, open each and use **Retry
renewal**, which charges it once; one with no card agreed to waits for the customer to choose a card in Shop.

A refund of the latest paid term ends the renewal. A renewal payment already sent by then stands if it is approved, with
the access it pays for, and nothing renews after it. Who looks after the store's subscriptions is notified once, the subscription's page says so
until the charge is refunded or its term ends, and the store's Subscription Renewal email tells the customer
(`note` in the email's parameters, for a template of your own; empty for any other renewal). Decide whether to refund it in
Accounting.
