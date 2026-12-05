## Procedure steps, time, parts and purchases on a work order

This covers the tabs of a work order where the work itself is recorded: Procedure, Time, Parts and Purchasing.
Steps and time are recorded while the work order is In progress: steps by a technician assigned to it or a
supervisor, time by the technicians assigned to it.

### Procedure

A work order made from a procedure has its own checklist, copied from the procedure when the work was created; a later
change to the procedure does not change it. Work created without a procedure has no checklist.

**Next** shows the next step you can work, with its instructions and what it needs. **Start this step** (or **Start**
on a row) marks a step begun. **Respond** records the result:

- a check-off step is marked done; a pass or fail step takes **Result**; a reading step takes the **Reading** and its
  **Unit**, checked against the step's minimum and maximum;
- **Notes**, a **Photo or file** and a **Voice note** go with the response; a step may require a comment or evidence;
- **Observed** is now when empty.

A failed check, a reading out of range or in another unit, or a missing file or comment is kept as an unresolved check
with its findings: the step stays open until a passing response, and its failures stay on the record. A step that waits
for another is refused until that one is done. **Correct** records a new response over a completed step, with the
reason; the earlier check stays, marked superseded.

- **Skip**: an optional step, with the reason. A required step is never skipped.
- **Waive**: a supervisor's, only on a step the procedure allows to be waived, with the reason. The step counts as
  done; a failed check stays on the record.
- **Amend**: a supervisor's, while the work is open. **Change a step** (required, response, limits, evidence, comment,
  whether it may be waived, what it waits for), **Add a step** under the work order or a group, or **Remove a step not
  started**. **Preview** first shows what the change reopens: a completed step whose requirement changes, and a group a
  step is added to. A step that has started or has a check cannot be removed.

**Checks** lists every response with who, when, notes and evidence; **Waivers and amendments** lists those decisions.
**Print checklist** prints it. Evidence attached to a check cannot be changed or removed. Complete is refused while a
required step is neither done nor waived; when the work closes, the completed checklist is stored with it.

### Time

**Start timer** and **Stop timer** record time as you work; a timer stopped within a minute records nothing.
**Record time** takes when it **Started**, when it **Ended** or the **Hours**, and **What was done**; time is recorded
once it is worked, never ahead. Only the technicians assigned to the work record time, while it is in progress. A
running timer stops Hold, Complete and Cancel until it is stopped. Technicians see their own entries; those who read
all work see everyone's and the total hours. The tab shows hours only, never rates.

### Parts

**Planned parts** lists the parts the work needs, each for the work order or one step, with the quantity, needed-by
date, facility to issue from, and what was issued, used and is left. Planners and supervisors use **Add part**,
**Edit** and **Remove** while the work is open, and **Add suggested parts** plans the equipment model's spare parts
not yet planned. **Stock** shows where a part is available.

**Issue and return** opens the issuing screen. Parts are issued to approved or started work by an assigned technician
or a supervisor who also has stock access for that facility. Only available stock is issued, and the equipment under
repair is never issued as a spare. A return never exceeds what is left of its issue: a larger one is refused with how
much is left to return. **Parts used** shows each part net of returns and every movement; values show only to cost
readers.

### Purchasing

**Request a purchase** asks Purchasing for parts or outside service: what is needed, a product or service, details for
the buyer, quantity and needed by (the work's due date when empty). It is a planner's or supervisor's while the work is
open, and goes to Purchasing's approvers; Purchasing approves, sources and places it. **Purchase order lines** lists
the order lines that fulfil the work, with prices only for buyers, price readers, accounting readers and cost readers.
**Link an order line** is for a planner or supervisor who is also a buyer, on equipment work.

**Accept outside service** records that a service line was done, with the quantity and a file of the work as evidence.
It is for an assigned technician or a supervisor who also has Purchasing's ordering or receiving access, while the
work is in progress, on hold or complete; Complete offers the same acceptance.
