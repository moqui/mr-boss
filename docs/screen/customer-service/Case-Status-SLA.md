## Case statuses and service clocks

A case's status says where it stands; its category says what that means for the service clocks and the reports. The
words below are the default workflow's; an administrator may change them, and the same words show in every app.

### Statuses

| Agents see | The customer sees | Category | What it means |
| --- | --- | --- | --- |
| Draft | Draft | Open | Being prepared, not yet filed |
| New | Received | Open | Filed and waiting for someone to take it |
| Accepted | Received | Open | Taken on, work not yet begun |
| In progress | In progress | Open | Being worked |
| Waiting for customer | Waiting for your reply | Paused | Asked the customer something; the resolution clock stops |
| On hold | In progress | Open | Stopped for an internal reason, which is required; the clock stops only if the policy says so |
| Resolved | Resolved | Resolved | Answered, with a resolution |
| Cancelled | Closed | Cancelled | Withdrawn, with a resolution and a reason |

A resolved case is **Closed** once the organization's auto-close days have passed since it was resolved: its status
stays Resolved, the case page says when it closed, and it is no longer reopened.

### Moves

From New, Accepted or In progress a case moves forward to Accepted or In progress, or to Waiting for customer, On hold,
Resolved or Cancelled. A waiting or held case goes back to In progress, or is resolved or cancelled. Resolving and
cancelling need a resolution (unless the service defaults waive it); cancelling and holding need a reason. **Reopen**
brings a resolved case back to In progress with a reason, within the reopen window (14 days unless the organization sets
another); it is refused for a closed case. A cancelled case is never reopened.

### When the customer replies

- On a case waiting for them, the case goes back to In progress (or to the open status it waited from, where the
  workflow allows that move) and its clock runs again.
- On a resolved case within the reopen window, the case reopens.
- On a closed or cancelled case, or after the window, a follow-up case is made and linked to it, or the reply joins the
  open follow-up it already has. **Open a follow-up case** on a closed or cancelled case does the same by hand.

### Service clocks

A case has two clocks, shown beside its header and on its **Service level** tab:

- **First response**: met by the first reply its channel accepted. A note, an automatic acknowledgement, an internal
  call, a call that did not reach the customer or a send that failed is no response. It never restarts.
- **Resolution**: runs until the case is resolved and pauses while it waits for the customer. A reopen starts a new
  resolution clock with the full target, or none, as the policy says; the earlier clock keeps its figures.

Each clock counts business time on the policy's calendar, or the queue's team's working hours, less holidays. A clock
reads Running, Paused, Met, Missed, Closed without it, Cancelled, or Merged into another case. Near its due time the
assignee, else the team's managers, is told once, and again once if it is missed. A manager may **Correct** a clock's
due time with a reason; the earlier figure stays in its history. **Case analytics** explains one case's clocks.

### Service level policies

Settings › Service levels holds the organization's policies; the administrator changes them. A new case takes the
most specific policy whose conditions hold: a service agreement, then the customer, the queue, the case type, then the
default. A policy has targets for each priority band (Urgent is priority 1-2, High 3-4, Normal 5-6, Low 7-9): first
response, resolution and how long before the due time to warn, in business minutes. It also says whether an internal
hold pauses resolution, how long a pause may last before a warning, and what a reopen does.

A change is published from a date or kept as a draft; **End** ends a policy. An open case keeps the policy and due times
it began with, so a later change or a new holiday rewrites nothing. **When would a case be due?** shows the due times
of a case received at a given time. With no policy, cases have no clocks and Home's figures read "Not configured".

### Status categories

Settings › Status categories lists each status with what agents and customers see and its category (its **Edit** also
sets whether it needs a reason and its order on the board), and the moves allowed between statuses, each needing a
resolution, a reason or a manager. **Flow** draws them: the statuses in order, with an arrow for each move and what it needs beside
it. Drag from the handle at a status's corner to another status to add a move: it is made when you save what it needs. Click an arrow
and choose **Edit** to change what the move needs or to remove it. On a phone, or with the keyboard, choose **Arrows** in the menu of a
status. Only a move that the Default flow has for requests can be added: for another the dialog says so. All organizations share them, so where there are several an administrator of all of
them changes them, from now and with all organizations chosen; other administrators and managers read them.

### Reports

**Service level compliance** counts the clocks started in a period: the rate is the met over the met, missed, closed
without it and open past due. Cancelled cases are shown apart and never in the rate; a merged case's clock is counted
once, on the kept case. **Response times** gives the median, p90 and mean of first response or of each resolution
clock, in business and elapsed time, with the clocks still open. **Satisfaction results** lists the
customers' answers. These reports, and the service clocks in Insights, leave out the cases of a restricted queue for
everybody but its team.
