## Work order lifecycle

A work order is one job on one piece of equipment, or on a facility or room. It goes **In planning**, **Approved**,
**In progress**, **Complete** and **Closed**; it may be **On hold** on the way, or **Cancelled** before it completes.

### Work orders

The list shows open work orders by default. A technician who does not read all work sees their own and the work they may
take, and of the saved finds across the top My work and Unassigned; the others are My team, High priority (3 or more
urgent), Overdue, Blocked (work on hold) and Preventive. The filters take the work order, organization, facility (with those inside it), status, technician and
team; the Status filter takes each status, **Done or cancelled** for complete, closed and cancelled work together, and
**Any status** for everything.

The list shows each order's equipment or facility, priority (1 is the most urgent), who it is assigned to, the planned
window, due date (red when overdue), what it is held for, and the status. The board has a column for each open status
and Complete; the calendar places each order on its planned window.

Moving a card to Approved or In progress approves, starts or resumes it, with the same checks as the order's own page.
A move that needs input, a hold or a completion, is refused with "Open work order ... to ...".

### Taking work

**Take**, in the list and on the work order's page, makes work that has no technician your own. It is for technicians:
any of the organization's for work without a team, the team's own members for work of a team. Someone who took it before
you is not displaced; you are told that it has a technician. A missing or expired qualification is named, or refused
where the work policy blocks it. You can read such work and leave a note on it before you take it. To give work back, ask
a planner.

### Creating work

**New work order** is for planners and supervisors. It takes the equipment, or a facility or room, an approved
procedure (its steps become the checklist), what needs doing, the kind (corrective or preventive), type, severity,
priority, estimated hours, the planned start and due, the team and whether starting takes the target out of service.
Corrective work without a procedure, work a supervisor creates and planned work within the organization's approval
threshold are approved when created; other work waits for a supervisor. Work also comes from a triaged request and
from preventive plans.

### Actions on a work order

The header shows the one action that comes next for you; **Lifecycle** lists every action open from the status, each
with its input or the reason it cannot be done now.

- **Approve**: in planning. A supervisor, or a planner for corrective work without a procedure or work within the
  threshold; otherwise "Planned work over the approval threshold needs a supervisor's approval".
- **Assign and schedule** (Overview tab): the team, the technicians and the planned window, for a planner or
  supervisor while the work is open. The technicians are ranked by free hours, skills, qualifications and team; a
  missing or expired qualification is named, or refused where the work policy blocks it.
- **Start**: approved work, by an assigned technician or a supervisor. It asks whether the equipment or facility is
  taken out of service while the work is done; if so, an outage is recorded.
- **Hold** needs a reason (waiting for parts, a vendor, access, or other) and no running timer. A planner or supervisor
  holds planned work, only a supervisor approved work, and the assigned technician may also hold work in progress.
  **Resume** returns it to where it was.
- **Complete**: work in progress, by an assigned technician or a supervisor, with no running timer and every required
  step done or waived. It asks the **Outcome** (Repaired, Done as planned, No fault found, Not repaired), for equipment
  **Equipment after the work** (Available for use, Usable with restrictions, Still unavailable), the failure mode and
  when it **Finished** (now when empty, never later than now or before the start). Still unavailable keeps or records
  the outage, and **Follow-up work** makes a new work order on the same target for what is left. Completing does not
  put the equipment back in service: a supervisor or resource administrator restores it.
- **Close**: complete work, by a supervisor. Where the work policy says so, completion closes the work at once.
- **Cancel** needs a reason (Duplicate, Equipment replaced, No longer needed, Other) and keeps the time, files and
  history. A planner or supervisor cancels work not yet started; only a supervisor cancels started work.

If someone changed the work order since you opened it, the action is refused and asks you to reload.

### Bulk actions

Planners and supervisors select work orders in the list to **Approve**, **Assign** (a team and technicians that
replace each order's own), **Schedule** (a planned start and due) or **Cancel** them with a reason. Each order is done
on its own: the result counts those done and names each one refused, with why.

### Also on the page

More holds Print work order, Add to calendar (.ics) once the work is scheduled, and links to the equipment, facility
and all work orders. **Add video call** puts a call in your calendar and invites a vendor's expert and the technicians.
The tabs are Overview, Procedure, Time, Parts, Purchasing, Downtime, Files, Conversation and History, and Costs for
cost readers.

### Requirements

A requirement records what a piece of equipment must have done, such as a periodic test to a standard, with the
standard and the date it is required by. The equipment's **Maintenance** tab lists its requirements with the work
orders that meet each; planners and supervisors **Add requirement** and **Withdraw** one. A work order's Overview has
**Fulfills**: the requirements it meets and how (a preventive order tests, a corrective one fixes, by default), with
**Link requirement** (the equipment's first, then the organization's), **Add requirement** and **Unlink**. A
requirement is **Fulfilled** when all of its work orders are complete or closed (a cancelled one counts as neither),
and open again when one is reopened. History lists changes of status, priority, estimate, organization, target, kind, cost centre and project.
