## Collections, Credit and Recurring Invoices

Receivables staff follow up overdue customers in Collections, send payment reminders from Dunning and keep repeating
invoices in Recurring invoices. A customer's credit limit and the orders held for credit are on the customer's Credit
tab.

### Collections

Collections lists the organization's overdue customers, most overdue first: the overdue amount, the oldest due day,
disputed invoices, the last contact, the next action, the collector and the promise. An invoice paid in instalments is
overdue by an instalment past due, for what is left of it, as the payment reminders count it, and an invoice with no
due date from the day after its invoice day. A customer another user keeps as a private contact is listed under its ID. Find by customer, collector,
how long overdue (1–30, 31–60, 61–90 or over 90 days), with disputed invoices, and promise state.

- **Record contact** records a call, email or other contact with its outcome: Reached the customer, No answer, Left a
  message, Promised to pay, Disputed invoices or Dispute resolved. Disputed invoices marks the invoices named as
  disputed, and Dispute resolved clears them. A next action with its day goes to the collector's Today; the collector
  is you unless you choose someone.
- **Promise to pay** records an amount the customer promised by a day, for the invoices named. A promise is Open
  until its day, Kept when the customer's payments received since it was made cover it by then, and Broken when the
  day passes first.

Each row opens the customer, whose Activities tab shows the contacts, next actions and promises.

### Dunning

Dunning sends payment reminders. A finance administrator sets the reminder levels in Settings > Collection policies:
the days overdue each level starts at, how long before the same customer gets it again, the email it sends and
whether disputed invoices are left out.

New reminder run previews the reminders overdue as of a day: one for each customer and currency, at the level of its
most overdue invoice that is not disputed. Left out lists the invoices not reminded and why: disputed, covered by a
payment, promised, or reminded recently.

Send reminders sends those not yet sent. A reminder that fails keeps its reason, and sending again sends only those. A
reminder whose email outcome is not known stays sending and is never sent again by itself: Settle marks it Sent or
Failed with a note on how it was found.

### Recurring invoices

An invoice schedule copies the lines of an invoice or bill into a new draft every period, for rent, retainers or a
recurring supplier bill. New schedule takes the invoice to copy, every so many weeks, months or years, the first
invoice day, the last invoice day and a payment term (the template's when none is chosen). The nightly job makes the
drafts; each is a draft to review, never sent by itself.

Each schedule shows its state (Active, Paused or Ended), its next day, the last draft made and the last failure. Choose
a schedule's name to preview its next draft. Make draft now makes the next period's draft (one per period however often
it is asked); More holds Pause, Resume and End. A period that fails is named and notifies the billers.

Recurring orders lists the sales orders that repeat, with their last copy and its invoice, and the last run of the job
that copies them. They are changed in Sales (Manage in Sales).

### Credit

A customer's Credit tab shows the credit limit in effect (the customer's own or the organization's default), the most
days overdue allowed and what happens when an order goes over: Hold the order or Warn. Exposure is the unpaid
invoices, overdue amounts and open orders not yet invoiced, less unapplied payments; Available is what is left of the
limit.

When a sales order is approved over the limit, or the customer has an invoice more days overdue than allowed, the
order is held for credit (or approved with a warning) and the credit managers are notified in Approvals. Release hold
releases it with a reason and the day the decision stands until; while it stands the order passes the credit check. The
decisions and the credit limit history are listed below.

Accounts receivable staff, finance readers, finance approvers and finance administrators see the Credit tab. Set
credit limit and Release hold are for a credit manager (a finance approver) or a finance administrator, each with a
reason. A user who may not see the customer's credit is told so.
