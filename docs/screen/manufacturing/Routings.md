## Routings

A routing is the operations a product goes through: what each one takes, at which work center, and what it waits for.
Operations are written as a draft and take effect with a release. A release is never changed; the next one replaces it from
its date. Routings are changed in Manufacturing. Products and Purchasing show them read only.

### Reading a routing

**Released operations** shows the release in effect as lanes: a column for each work center and one for operations with
none, the operations one below the other in their sequence. The buttons above change between the lanes and the table with
every value. On a phone and in the terminal the operations are one list, each with its work center.

- **A solid arrow** comes from an operation that goes first. The schedule does not take the next one before it ends, unless a
  supervisor overrides it. On the shop floor the next one can start once the first has started, and can be completed only
  after the first is complete.
- **A dotted arrow** is the sequence only. It is drawn when no operation of the routing names a predecessor. The schedule then
  holds none back for another, so give predecessors where the order matters.

A card shows the labor and machine time, the batch where it is more than one, the equipment and skills, and whether the
operation needs no work center. Times are left out for those who may not see standard costs.

### Changing operations

**Stage standards** on a released operation, or **Add operation**, makes a draft. The release stays as it is. **Draft
operations** then shows the routing as the next release would have it, with **Draft** or **As released** on each card, and
below it a table of the drafts.

To move operations on the lanes, give a **Change reason** and choose **Use this reason**. It is saved with each operation you
change there, until you give another. It stays when you save an operation, a requirement, copied operations or the routing
draft, and after **Validate routing**. After a release, a request for one or a work center's settings it is asked for again.
The forms ask for a reason of their own. Then:

- **Drag an operation** to another work center or place. It gets a sequence number between its neighbors. The work center
  changes neither its times nor its equipment and skills; costs use the rates of the new work center.
- **Drag from an operation's handle** to one that waits for it, and click an arrow to remove it. An operation that would wait
  for itself is refused. A dotted arrow cannot be removed: move the operation to change the order.
- **The operation's menu** does the same, for the keyboard and a phone. In the terminal, `m` moves an operation.

**Edit standards** opens the form with everything else: times, batch, instruction, predecessors, and **Removal proposal** to
leave the operation out of the next release.

Every operation needs a work center, or a tick at **Needs no work center**. Tick that for work a supplier does, or waiting: a
work order's operation then stays off the schedule. It is one or the other, so take the work center away before you tick it.
On the lanes, a work center takes the tick away. The lane **No work center** does not set it, since nobody has said yet that
the operation needs none. An operation template and an import from CSV (`workCenterNotNeeded`, `Y` or `N`) have the same.

An operation as released does not move until its standards are staged. While a release waits for approval nothing moves on
the lanes. A change in an operation's form is still taken: it ends the request, and you ask for the release again. If someone
else changed the routing after you opened it, your change is refused and the lanes show what is stored.

### Releasing

**Request release** checks the draft and tells the method approvers. **Approve routing** releases it from now or a later
date. The one who wrote or asked for it does not release it, unless the organization allows that.

A work order runs only where its release says: at the operation's work center or an alternate of it. A draft changes no
released order. A release is refused while an operation has neither a work center nor the tick at **Needs no work center**.
Both forms name these operations before, and **Validate routing** does too.

A released order takes a later release with an amendment, under its Changes. Where that release is the first to say that an
operation needs no work center, the amendment takes away the one it had, and the preview says so. A scheduler can still choose one
on a work order, with **Reschedule** on its Operations, when work that a supplier did is done in house; later amendments leave it.
