## Inspection

An inspection checks a quantity of stock against the characteristics of an inspection template, records the result,
and decides what happens to the stock. While an inspection is open its stock is held in quarantine: it cannot be
reserved, picked or shipped until a disposition releases it.

### Where inspections come from

- A receipt into quarantine: the facility receives in three steps, the product's tracking policy asks for inspection on
  receipt, or a published receipt template applies. Each line received gets its own inspection.
- A customer return received at the warehouse; each box accepted is inspected before its stock is released.
- The output of a production run, when its tracking policy or a production template asks for it.
- An inspection opened by hand for stock, or **Inspect again** for the stock a disposed inspection still holds.

The template is the one that applies to the product (then its category, then any product), at the facility first, for
that kind of inspection. The sample size follows the template's sample basis.

### Status and result

An inspection is **Draft** while readings are taken, **Submitted** when its result is in, **Verified** when a quality
manager has checked it, and **Disposed** when every unit has a decision. It may be **Cancelled** while Draft or
Submitted; the stock then stays where it is, and a quarantined receipt may be inspected again. The result is
**Accepted**, **Partly accepted** or **Rejected**.

### Readings

**Readings** lists each characteristic with its check: pass or fail, a measured value with its limits, or an
observation. **Record reading** takes the sample number, the value or pass or fail, and a comment; a measured value
passes when it is within the limits. A characteristic marked optional may be left unread. An inspection with no template
has no characteristics: submit its result.

### Submit, verify, dispose

- **Submit result**: **Accepted** and **Rejected** must add up to the quantity inspected, a rejection needs a
  **Reason**, and every required characteristic must be read. The quality managers are notified.
- **Verify**: **Verify the result**, or **Return it to the inspector** with a comment. The person who submitted cannot
  verify it.
- **Dispose**: choose the **Disposition**, the **Quantity** and, where it applies, **Move to** and a **Scrap reason**.
  The screen shows what is left to dispose, accepted and rejected.

| Disposition | Takes from | What happens to the stock |
| --- | --- | --- |
| Release | accepted | Available; reserved for the order it was held for; moved when a location is given |
| Use as is | accepted | As Release |
| Quarantine | rejected | Stays quarantined |
| Rework or repair | rejected | Stays quarantined |
| Return to customer | rejected | Stays quarantined until it goes back |
| Return to supplier | rejected | Stays quarantined; a supplier return sends it back |
| Scrap | rejected | Moved to a morgue location and scrapped |

Each disposition notifies the inspector. The inspection is Disposed when nothing is left. Bill matching counts only what
is accepted and no longer held.

### The inspection screen

**Header** links the stock and the receipt, order, return, work order or operation it came from. **History** lists
every change; **Evidence** holds files and photos; **Conversation** is the inspection's discussion. **More** has
**Assign** (inspector and due date), **Cancel inspection** and **Print certificate**.

### Inspection templates

A template names what is checked and for what: organization, context (incoming receipt, customer return, outgoing
shipment or production), product or category (empty applies to any), facility (empty applies at every facility), stage,
and sample basis: every unit, a fixed number of units, or a percentage. **Create draft** makes it, **Add
characteristic** adds a check with its limits and target, required or optional, and **Publish** puts it in use. A
**Draft** template is not applied; a **Retired** one no longer is.

Changing a published characteristic (**Change**, **End it**) needs a reason: it ends the old one and starts a new
revision. An inspection keeps the characteristics as they were when it was opened. **As of a date** shows a template's
characteristics on a past date; **Revision history** lists every change.

### Who may do what

Inspectors take readings and submit results. Quality managers verify, dispose, and add and change templates.
Assigning an inspection is open to both. Without one of these roles an inspection opens read only. In Warehouse the
Inspections list is for inspectors and quality managers, and an inspection itself opens for everyone in Warehouse.
