## Reporting a problem and triage

A maintenance request is a problem someone reported on one piece of equipment or one facility. A planner or supervisor
triages it: makes a work order of it, adds it to one already open, or rejects it. A report is not a work order and
does not take anything out of service by itself; something unsafe is also said to a person at once.

### Reporting a problem

**Report a problem** is in the + menu for every Maintenance role and for requesters, who do not open Maintenance
itself; Requests has the same button. It takes:

- **Equipment or facility**: filled in when opened from an equipment's or facility's page, chosen from the equipment
  and facilities of your organizations, or found by **Or scan its tag** with the asset tag on the equipment;
- **What is wrong** (one short line), **Details** and **Seen at** (now when empty, never in the future);
- **Urgency**: Urgent (it stops work or is unsafe), Normal or Low (it can wait);
- a **Photo**.

**Report problem** files the request for the organization the equipment or facility belongs to, with you as the
reporter; sending it twice files it once. Report a problem is also offered on a chat message, a voicemail or an email,
where it fills in What is wrong and Details from the message; a chat message or email is filed with the request, and a
voicemail's transcript becomes its Details while the recording stays in Comms. A team's intake address (the
maintenance mailbox with the team's tag, set in Settings, Teams) files an email as a request too; the equipment is the
one whose ID the subject names, or none, left for triage.

The reporter follows the request in Commons' Requests: its state, who handles it and the work order it was linked to,
with that order's status, but not its time or cost.

### Requests

Requests is for planners and supervisors. It lists the open requests of your organizations by default, each with the
problem, its equipment or facility ("Not named" when the report named none), who reported it, priority, when, the
work order it was linked to and its status. **Not triaged** lists the requests not yet triaged, as the Status filter's
**Not triaged** does, beside Reviewed, Rejected or cancelled, and Any status.

**Maintenance records with no work order** lists open maintenance records of your organizations that no work order
covers, such as Manufacturing's requests for a stop. **Make a work order** triages the record's request, or makes a
work order of a record with none.

### Triage

Opening a request shows its **Maintenance** box with the equipment or facility, reporter, request state and work
order. A request is triaged once; triaging marks it Reviewed.

- **Create work order** makes a corrective work order, approved at once, from the request's name
  and details, with the priority, severity and team you choose. A request that names no equipment or facility takes
  one here, of the request's organization.
- **Add to a work order** links it to an open work order of the request's organization, so several reports can share
  one job.
- **Reject** needs the reason (Rejected, Duplicate, Won't Fix, Insufficient Information, Can't Reproduce) and may send
  a note to the reporter. The request is cancelled and kept with its reason.
- **Assign** names who handles the request, a person of its organization; it may be changed while the request is open.

Triaging a request already linked to a work order, or one rejected, is refused and names its work order or state.
Completing the work order does not change the request or notify the reporter; the reporter sees the work order's
status in Commons.
