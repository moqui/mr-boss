## Marketing overview

Marketing plans campaigns, builds the audiences they reach with each person's consent, writes and delivers sends, and
runs automations, content, events, surveys and lead capture around them. Everything in it belongs to an organization:
you see and change only the records of the organizations you work for.

### Who does what

Each area of the menu shows to those whose work it is. An action you may not use is not offered, or is greyed out with
the access it needs.

- **Authors** plan campaigns, write sends, content and automations, prepare them and send tests to the test list.
- **Audience managers** keep the lists, segments, imports, consent and suppressions, and see whole names and addresses.
- **Approvers** approve or refuse campaigns, sends, automations and page reviews. Approval sends nothing.
- **Dispatchers** release approved sends, choose and release the winner of an A/B test, pause, resume and cancel
  delivery, retry failures and reconcile an uncertain delivery.
- **Events managers** set up registration, capacity and check-in for events.
- **Analysts** read the reports; **readers** see Marketing without changing it.
- The **administrator** keeps Settings (campaign defaults, vocabularies, sending profiles) and may end a suppression,
  but approves and releases nothing by being administrator.

The person who wrote or changed something does not approve or release it. The one exception is an organization whose
campaign defaults say it is a one-person team: there an author may approve and release their own send to fewer than
500 recipients, and their own campaign, and the decision is recorded as a self-approval.

### Home

**Organization** narrows Home to one of your organizations; empty shows them all. **New campaign** is the authors'
primary action and **Calendar** opens the campaign calendar.

- **Marketing at a glance** counts running campaigns, pending approvals, sends due (released and due within a day, or
  sending), failed or uncertain deliveries, registrations against capacity, audience changes of the last seven days
  and, for report readers, visits and orders from campaigns in the last 30 days. Each card opens its list. A count
  that is not set up yet says "Not available", never zero.
- **Upcoming** lists the campaign windows of the next 60 days, scheduled sends, events and publication dates, an event open for
  registration with its places taken of its seats.
- **Attention** lists what waits on you: approvals awaiting a decision, sends with a failed or uncertain delivery for a
  dispatcher, a cancelled event with open registrations for an events manager, and, for the administrator, existing
  records awaiting adoption into an organization.

When one source cannot be read, Home names it and shows the rest.

### An event that does not take place

Cancelling an event, or a date of a recurring one, in the calendar changes none of its registrations and refunds
nothing. From then on nobody can register, complete or pay a registration, nobody comes off its waitlist and no ticket
or reminder is sent. Its events managers find it on Home and in Today, and its **Registrations** say how many are still
open and what was paid.

**Cancel its registrations** there cancels every open one: held, paid, confirmed, on the waitlist or under review. It
asks for the reason, which stays with each registration, and for the part to refund: 100% of each paid place unless you
enter less, whatever the terms give someone who cancels. A payment that was only authorized is released whole. The step
runs in the background, each registration on its own, and the page shows what it did. The buyer gets one message for each
registration, which says that the event does not take place. It does not give your reason, and the calendar sends no
second one.

- **One that fails** is named and stays open, and the others go on. Run the step again for what is left: it refunds
  nothing twice.
- **Who cancels by themselves meanwhile** gets a full refund too. The buyer's page says so and lets them cancel at any
  time, whatever the terms say. The same goes for registrations that you cancel in the list or on their page with the
  refund left empty; a percentage you enter counts, also 0. This holds for a date that the calendar says was cancelled
  before it began. For one that had begun, one after the end of a series that was not cancelled there (see **A recurring
  event** below), and an event that was restored, the terms count. The **Cancel registration** dialog says so: enter 100
  there to refund all of it.
- **A full refund** is what was paid less what was refunded before.
- **A refund that is not confirmed** leaves its registration cancelled. See below.
- **A date that had begun when it was cancelled** may have been held, as when you cancel a whole series in the middle of
  it, or an event of several days on its second. Home and Today do not ask for it, and the step takes it only when you
  choose it under **Date**. When nothing else is left, the step asks you to choose. It goes by when the event was
  cancelled, not by when you run the step.
- **Who was checked in** to such a date keeps their registration, also when you choose the date. The page says how many,
  and the list shows when. To cancel one, select it in the list and use **Cancel** there. Of a date cancelled before it
  began, who was checked in early is cancelled, refunded and told like the others.
- **A payment that arrives later**: one that was under way when the event was cancelled still confirms its place, as does
  an order that Sales approves later. The place then counts as open, and the step refunds it. When its place was
  cancelled by the step while the payment was out, it is refunded by itself. When its hold had ended before, the place is
  under review and the event shows an open registration again: run the step again to refund it.
- **A recurring event**: only the registrations of the cancelled dates count, and each date has its own link to its open
  registrations. Dates cancelled in the calendar with **This and following events** count too. A date after the end of
  the series for another reason is different: it was moved to a series of its own, or the end of the repeat was changed.
  The same goes for a series that was ended before the upgrade of December 2026, or changed again after it was ended. The
  calendar does not say whether such a date takes place. Look there first; the step takes it only when you choose it.
- **An event restored** later gets no registration back, and no refund is undone; the restore says so. Its registration
  is open again if it was published.

### A refund that was not confirmed

A registration whose refund did not go through, or may not have, says so on its page, and the event's **Registrations**
count them under **Refunds not confirmed**. Events managers can send them again, one by one with **Send the refund again**
or together with **Send these refunds again** (**Record these refunds** when none of them is left to send).

- **Only a refund that was certainly not made is sent again**: the payment provider declined it, also when it only
  turned out later, or it was never sent. The registration's history says which, and why. A common reason is a part of
  a payment that the provider has not settled yet: try again the next day.
- **One whose outcome is not known**, for example because the provider did not answer, is not sent again. Accounting looks
  the payment up, or refunds it by hand. When the refund was made one way or the other, the button records it and sends
  nothing.
- **While another refund of the payment is not finished**, one that Accounting made or one of another place, nothing is sent
  for a place whose own refund hangs on it. Its page says so. Once Accounting has finished that one, send what is left from
  here.
- **Never more than is left.** What was refunded of the payment besides, also by Accounting, is taken off, and the page says
  how much is sent now. When several places were paid together, a refund that Accounting made counts first for the one
  whose refund had failed, then for what the terms did not give of the cancelled ones, and only then for the others.
- **Pressed twice, or by two people**, it is sent once. The history says who sent it again and what came of it. If it is
  declined again, you can send it again.
- **A payment that was only authorized**, also one whose capture was declined, is released, not refunded, once all of its
  places are cancelled. Until then the page says **Refund requested**, also after the approval expires. If the payment is
  captured after all, the cancelled places are refunded. Capture it whole: what is captured goes back to those places first.
  When its release fails, Accounting finishes it. If the order was paid another way after the declined capture, the history
  names that payment, and Accounting refunds it.

### The campaign calendar

The calendar shows the campaign schedule of your organizations: campaign windows (all day), scheduled sends,
automation start and end dates, approved publication dates of blog posts and landing pages, and the events Marketing
offers. Each item opens its own record.

Only an event can be dragged to a new time, and only by someone who may change that event. A send never moves on the
calendar: its time changes on the send itself, which ends its approval until it is approved again. Nothing is created
here; a new event is made from Events or the quick create menu.

In the terminal the calendar is an agenda of the next four weeks. On a phone or calendar app the same schedule can be
subscribed to, read only, as the "Campaign calendar".
