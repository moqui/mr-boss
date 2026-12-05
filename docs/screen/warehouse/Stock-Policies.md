## Stock and Reservation Policies

**Settings > Stock policies** and **Settings > Reservation policies** set how a facility receives, ships, tracks, counts
and reserves stock. Choose a facility, or none for the organization's default.

### How policies apply

A setting may be set for the organization, a facility, a store, a product, a product at a facility or a location type.
The narrowest one set applies; a setting left empty inherits. Each value shows its **Source**, where it was set. Every
change starts a dated policy, now or on its **Effective from** date, and ends the one before it; earlier policies stay
as they were. A change needs a **Reason**.

**Preview** shows the policy in effect for a store and product on a date, each setting with its source, and any
warnings. A store's own settings apply to its orders only.

### Operations

- **Receipt steps**: 1 step, receive to the putaway location; 2 steps, receive to a receiving location then put away; 3
  steps, receive to quarantine, inspect, then put away.
- **Delivery steps**: 1 step, ship from stock; 2 steps, pick to a staging location then ship; 3 steps, pick, pack, then
  ship.
- **Receiving location**, **Quarantine location** and **Staging location** for those steps.
- **Over-receipt tolerance %** and **Over-shipment tolerance %**, 0 to 100; zero unless set.
- **Short quantity**, **Blind counts**, and **Print documents automatically**.

The receipt and delivery steps choose the default locations and which work queues show; they do not route stock by
themselves.

### Tracking

**Tracking** holds the defaults; **Product exceptions** holds a product's own settings, for every facility or one.

- **Lot required** and **Serial required** at receipt.
- **Block expired stock**: off unless set. When on, reservations skip expired stock and name the shortfall, and sales and
  production issue refuse an expired unit, naming its date. Moves warn; quarantine, scrap and return to supplier stay
  possible.
- **Inspect on receipt**: receipts go to quarantine with an inspection.
- **Serial pattern** and **Lot pattern**: the values Receive generates. A pattern may use a sequence, the date and the
  product.
- **Shelf life days** (the expiry of a lot received without one), **Near-expiry warning days** and **Minimum remaining
  shelf life days**.

### Count schedule

A schedule makes locations or products come due for counting: **Every few days**, **Once a year** on a month and day,
or **When stock reaches zero**. Its scope is a location type, area, location, product category (products, not
locations) or ABC class, with the count mode, blind, assignee and start date. **End** ends a schedule.

### Reservation policies

- **Facility default**: the reservation order and whether to reserve automatically, for orders whose store leaves these
  unset.
- **Store settings**: a store's inventory facility, reservation order, automatic reservation and whether stock is
  required to order. They win for that store's orders only.

Changing a setting moves no reservation. **Reservation check** reads a facility's reservations and lists each one that
is not where the policy would put it, with why. It changes nothing. **Repair reservations** re-reserves the ones listed,
and is refused when they changed since the check.

### What keeps a location from closing

On a facility's **Locations** tab, **Close** needs a reason and is refused while the location has stock on hand or
promised, equipment that has not left, a container, a reservation not yet issued on stock there, a line of a count still
open, a product location policy, an operation policy naming it, or a putaway rule in effect or to come naming it. The
refusal names each. A closed location takes no stock; **Reopen** opens it again, also with a reason.

### Who may do what

Everyone in Warehouse reads the policies. Warehouse managers change operation, tracking, reservation and count
schedule policies and repair reservations; stock planners add product exceptions. Closing and reopening locations needs
the facility administrator role.
