## Working a case

A case is a customer's question or problem, kept in a service queue until it is resolved. Cases come from New case, from
mail and chat routed to a queue, from the Support pages customers use, and from other apps' requests that name a
customer. What a status means and how the service clocks run is in "Case statuses and service clocks".

### Cases

The buttons across the top are views: **Assigned to me** (the default), **New/unassigned**, **Waiting for customer**,
**Needs response** (no reply sent yet), **Overdue** (open past its due date), **SLA risk** (a clock
warned, due or breached), **SLA missed** (due or breached), **Recently resolved** (the last 7 days) and **All permitted**. The filters narrow by text, customer, queue, status category, priority, assignee
and tag. Each row shows the customer, queue, status, priority, assignee, due time and the clock due first.

The board shows the same cases by status, in the workflow's order. Moving a card is the same as the row's **Change
status**: a move the workflow does not allow, or one missing its resolution or reason, is refused and the card goes
back. Select cases to **Assign**, **Set status**, **Tag** or **Reply** to all of them; each case is done on its own,
and the result names any case that was refused while the others go ahead.

### Held for review

Mail and forms from people who are not known as customers, and from staff, do not become cases by themselves: they wait on
**Held for review**, a tab beside Cases for whoever may change cases. The number that waits shows beside the views. The
list has the messages of your queues, newest first, each with its sender, why it was held and its queue.

- **Read** shows what was sent, as text. Pictures and files of the message do not open here, since anyone may have sent it.
- **Accept** makes it a case in its queue. The sender becomes the customer, unless you choose the customer it is from. One from
  staff, or with a sender that could not be confirmed, asks for the customer.
- **Dismiss** cancels it, with a reason if you give one. The sender is told nothing.

What is held in a restricted queue is for its team alone. Under Settings, **Channel routing** has the same list for all queues of
the organization; there a service manager who is not on the team sees only that a message waits, since when and for which
team. When nobody on the team can sign in, or the queue has ended, that line says what to do first: add someone in **Agent
teams**, or start the queue again in **Queues**: its **Edit** offers who saw its cases and its team as they were.

### New case

1. **Customer and type**: the customer (by name, account, email or phone), the type and what the case is about. A
   template may be chosen; empty takes the queue's.
2. If the customer has open cases they are listed, so you can add to one instead. Articles that may answer the
   question are suggested too. Neither stops you from going on.
3. **The case**: subject, description, queue, priority, channel, the customer's contact and an assignee (empty leaves
   it to the queue's assignment rules), with the template's fields. A field marked internal is never shown to the
   customer. A type that none of your queues takes is refused.

### The case page

The header shows the customer, queue, type and channel, the status and what the customer sees for it, the priority,
assignee and due time, and the service clocks. **Resolve** (or **Reopen** on a resolved case) is the main action;
**Assign** sits beside it. **More** holds the other status moves, **Change priority**, **Move to queue**, **Tags**,
**Request order change** for a linked order, **Case summary**, **Merge cases**, **Split into a new case**, **Request
RMA** and **Warranty assessment**.

The tabs: **Conversation** (mail, chat, calls and notes), **Saved reply**, **Overview** (description, people, linked
records, lineage), **Work**, **Files**, **Service level** and **Knowledge**. **Recent cases** beside them lists the
customer's other open or recent cases.

### Replying, notes and calls

On Conversation, a message goes to the customer; a note stays internal: only people who may open the case, the
members of its queue's service team and its assignee read it, also where the request shows outside Customer Service, as
in Commons (in a restricted queue the team, not an assignee outside it). **Log a call** records a call's direction,
person, time, minutes, outcome and summary, either with the customer or internal; an internal call is never shown to
the customer and is no response. A case from a public forum topic has **Reply publicly in forum**, previewed first;
nothing else of the case is copied to the forum.

### Saved replies

On **Saved reply**, choose one of your replies, your team's or every agent's, and **Preview**: its text, filled in for
this case, can be changed. **Apply** sends it and applies its actions (a status, a tag, an assignee), or applies only
the actions. A problem, such as a move the case cannot make, is named and nothing is applied. A bulk reply previews each
case's recipient and actions, sends each case its own message on its own thread, and a retry sends again only the
replies that were not delivered. A reply's owner changes it; a team's manager shares it with the team.

### Work and linked records

**Add task** on Work makes a task for the case. When work is done the case's assignee is told; work never resolves the
case.
Linked orders, returns, shipments and invoices open in Customer Service. On Knowledge, link an article, **Send to
customer** (published articles only), **Suggest edit** or rate it with **Helpful?**.

### Merge and split

**Merge cases** is for service managers. It takes the same customer's other open cases into the one kept: the preview
shows each case side by side and what stops the merge. Each merged case's messages, records and work are added to the
kept case, each keeping who could see it; its open clocks are carried, due as they were, with any breach kept. The
merged cases are closed, say where they went, and their customer replies go to the kept case.

**Split into a new case** takes chosen messages, records, work and files into a new case of the same customer. The new
case's clock starts when the earliest chosen message came in; a manager may set another start with a reason. Nothing
is copied, and the original case stays open.

The new case's queue, and that of **Open a follow-up case**, may be any queue of the organization, also one whose team you
are not in. You may then not see the new case: the page stays on the first one and says to which queue the part went, and
its lineage names the new case and its queue without a link. Give the team what it needs in the description: it may see the
names of the files you chose and not be able to open them. Such a queue assigns the case itself. A queue that does not take
the case's type asks you for one of its own types.

The lineage names the queue a related case is in now, to everybody who may open the first case. A team whose queue's name
would say too much, such as one for complaints about staff, gives the queue a neutral name.

### Case summary

**Case summary** shows the **Customer copy** or the **Internal summary** to print. The customer copy has only the
outward messages, shared files and the customer's status words, and **Send to the customer** mails it; the internal
summary has everything.

### Who may do what

You see the cases assigned to you and those of the queues you may see: each queue is seen by the organization's service
users, by its team and the service managers, or by its team only. Agents, the order desk and managers change the cases
they see from the Cases list; on the case page an agent or the order desk works the cases assigned to them or
unassigned, a manager every case they see. Merging and correcting a clock are a manager's. Request RMA and Warranty
assessment show to agents and managers. A reader, return authorizers and knowledge authors see cases without changing
them.
