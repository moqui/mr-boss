## Work order statuses

A work order makes a quantity of a product from its bill of materials and routing. Its status says where it is, from
planning to its cost close. The same words show on the work order, in the list's filter, on the board and in the
history.

### Statuses

| Status | What it means |
| --- | --- |
| Draft | Being planned: its lines and dates can change; nothing is issued or reported. |
| Released | Its lines are frozen and its operations made from the routing; stock may be picked and issued. |
| Running | Started: operations may start on the shop floor, output is received. |
| On hold | Stopped for a reason. Held before it started, it resumes as Released; held while running, as Running. |
| Completed | Its quantities are reconciled; nothing more is produced. |
| Closed | Accounting's cost close is posted. |
| Cancelled | Withdrawn with nothing posted, or reversed by a reviewed plan on its Changes tab. |

The header says **Released** with the release time, or **Not released** for a draft, with the work order's revision.
Every action is made at the revision you saw: a work order changed since asks you to reload it.

### Actions

The main button follows the status (Release a draft, Start a released work order, Resume a held one). **Lifecycle**
lists every action open from the status, with what it would do or why it is refused now.

| Action | From | Who | What it does |
| --- | --- | --- | --- |
| Release | Draft | Planner | Checks the product, the method and the stock, then freezes the lines and makes the operations |
| Unrelease | Released | Planner | Back to Draft, its operations cancelled; only with nothing issued, received, reported, inspected or timed |
| Start | Released | Supervisor | Running; its operations may start |
| Hold | Released, Running | Supervisor | On hold with a reason; people's timers keep running |
| Resume | On hold | Supervisor | Back to Released or Running |
| Complete | Running | Supervisor | Completed, once its quantities are reconciled |
| Cancel | Draft, Released, On hold | Supervisor | Cancelled with a reason; only before it starts and with nothing posted |

**Release** is refused when the product cannot be produced, the method is not valid, an operation's quality template is
not published, or the method was released again after the work order's method date; for the last it offers to re-explode
the lines as of now, and the work order stays a draft to review. When components are short, the planner may **Request
staged release** and a supervisor **Approve staged release**; the short lines then stay blocked for issue until stock
covers them. A production policy may allow staged release without approval.

**Complete** is refused while output is held awaiting disposition, a loss waits for approval, an inspection is pending
or failed, or an operation is running or paused. Output still to produce is received, recorded as a loss, or finished
as an approved loss with a reason; material not issued is issued or accepted as a variance; operations not reported
are closed with it only when the supervisor accepts that. These three choices are on **Complete** on the **Quantities**
tab. Under a production policy that says so, the final output receipt completes the work order itself.

**Close** is not an action here: Accounting's cost close closes a completed work order. A work order that has started
or has postings is ended on its **Changes** tab by a reviewed plan: a reversal returns its issues and cancels it, or a
close-out writes off what is left and completes it.

On the list, selected work orders can be released, held or cancelled together, each on its own with a result for each.
Moving a card on the board runs the same action and checks; a refused move goes back with its reason. The **Ready**
view lists released work orders with no short component; **Blocked** lists those on hold or released short;
**Short** lists the open ones whose material the free stock does not cover, of the hundred due first.

### Operations

An operation has its own words, on the work order's **Operations** tab and on the shop floor:

| Operation | What it means |
| --- | --- |
| Not started | The work order is still a draft; on the operation's own page, its work order is not running |
| Ready | Nothing waits: its predecessors, material and quality gates allow it to start |
| Blocked | Something waits; the readiness column names it |
| Running | An operator started it |
| Paused | Paused by its operator with a reason |
| Done | Completed with its quantities, or closed with its work order |
| Cancelled | Cancelled with its work order, or by unrelease |

An operator can start an operation only while its work order is Running. On the shop floor's Station an operation of a
released work order that has not started shows as Blocked until a supervisor starts the work order; on the Operations
tab it already reads Ready. While the work order is on hold its operations that have not started read Blocked.
Starting or completing an operation does not start or complete the work order: the supervisor does.
