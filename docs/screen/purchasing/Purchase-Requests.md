## Purchase requests and sourcing

A purchase request asks the buyers for something your organization needs. It goes **Draft**, **Submitted** (waiting
for approval), **Approved** (its lines are demand to source), then **Completed**; it may be **Refused** at its
approval, and **Cancelled**. Requesters see the requests they filed or are assigned to; the others in Purchasing see
their organizations' requests. A request for a project is seen by its buyers and approvers, and by others only when they
see the project or are on the request.

### The list

The views are My requests, My open requests (those not completed or cancelled), Awaiting sourcing (approved with
something left to source), Due and, for everyone but a requester, All. Each row shows the requester, organization,
facility, due date, status, approval, the number of lines, what is sourced of what was approved, and what is left to
source. Buyers select rows and choose **Source** to source them together.

### Filing a request

**New purchase request** takes the buying organization, **What is it for**, **Deliver to**, **Wanted by** and the
details, and opens the draft. **Add line** takes a product, or a description for a line with no product, the quantity,
**Required by**, a supplier and cost centre where known, and **Most to pay**: the most the line may cost, in the
request's currency. The approval and the budget count the lines' most to pay; a line without it is named as having no
amount. **Submit for approval** needs at least one line.

### Approval

The request's approvers are notified. A purchase approver chooses **Approve**, which decides the step waiting (with a
**Budget override reason** only where a budget stops the request and they may pass it), or **Refuse** under More, with
a reason. The request shows its approval state: waiting for a step, refused at this revision, or approved, with each
decision.

A submitted request may still be changed: a changed line is a new revision, and is sent to the approvers again; who
changed it does not approve it, unless the buying policy allows self-approval. Lines
are removed only from a draft. Once approved, a line keeps its product, quantity, unit, date and most to pay; what must
differ is cancelled and requested again. A buyer may still **Choose supplier** on an approved line, which sets its
supplier and cost centre.

### Sourcing

**Create purchase order** on an approved request, or Source on the list, opens **Source requests**. Each request line
shows what is left to source, its supplier and whether it is ready, or why not. **Choose supplier** sets a line's
supplier; a line for a customer's order may be drop-shipped from a supplier with **Drop-ship**.

**Supplier groups** shows the draft purchase order each supplier will get. **Create purchase orders** makes one draft
per group, each on its own: a group that fails (no supplier, a supplier stopped or not approved, no price from the
supplier, a product not usable for buying) is named and the others are made. **Retry the failed groups** repeats only
those, once corrected. A line is priced at the supplier's price, and a quantity already sourced is never sourced again.
Nothing is placed or approved: each draft is placed and approved on its own.

**Request quotes** instead makes an RFQ with an item for what is left of each line, responding by the date given (empty
takes the buying policy's response days). Nothing counts as sourced until an award places a quote.

### Progress and closing

Each line shows what was approved, sourced and received, what is left to source and its purchase orders. A request
raised from maintenance work shows its work order under the header.

- **Complete request** closes an approved request with something sourced. A reason is needed unless every line was
  received in full; whatever was never sourced is released.
- **Cancel request** (with a reason) releases the demand not yet sourced and its budget. Orders already made stay.

Receiving the goods, or completing work linked to the request, does not complete it: Complete request does.

### Who does what

Requesters, buyers and the purchasing administrator file requests. A requester changes, cancels and completes their
own; buyers may do so for any of their organizations' requests, and alone source them and choose suppliers. Purchase
approvers decide them.
