## Campaigns, budget and approval

A campaign is the plan its sends, automations, content, tracking links, promotions and events belong to. It belongs to
one organization and has dates, a budget, a manager and its people.

### Statuses

A campaign is **Planned**, then **Approved**, **In progress** and **Completed**; it may be **Cancelled** while it is
open (planned, approved or in progress).

"Awaiting approval" is not a status of its own: it is a planned campaign with an approval request no one has decided
yet. The header shows it under the name, and the status stays Planned.

A material change of an approved campaign ends its approval and returns it to Planned, to be approved again. Material
changes are the organization, the parent campaign, the dates, the currency, the budget and the managers. The name,
summary, expected response and expected revenue are not. A campaign in progress takes no material change, and a
completed or cancelled one takes no change at all. Each material change raises the campaign's revision, shown in the
header; a decision is always about one revision.

### Campaigns

The list shows the open campaigns of your organizations, as a list, a board by status or a calendar by start date.
The filters are name or id, organization, status (Open, one status, or Any), part of (a parent campaign), the dates it
runs and **Mine** (campaigns you manage or contribute to). **New campaign** takes the name, organization, manager,
parent, dates, currency, budget and summary; it needs campaign editing access.

### A campaign

The header shows the organization, parent, dates, revision, budget, actual cost and manager, and one primary action by
status:

- **Request approval** on a planned campaign, with a note for the approver. It is offered only when nothing is
  missing; otherwise "Before approval" lists what is: an organization, both dates (the end not before the start), a
  currency for the budget, and a manager unless the organization's campaign defaults make one optional.
- **Approve** for an approver while a request waits: approve or refuse, a refusal with its reason. A refused campaign
  stays Planned and may be asked again.
- **Start** on an approved campaign whose current revision is approved.
- **Complete** on a campaign in progress. It is refused, with the count, while a related campaign is still open.

**More** holds **Duplicate** (a new planned campaign with the name, summary, organization, parent, currency, budget,
managers and links, and new dates if given; approvals, costs, files and notes stay with the original), **Print the
plan** and **Cancel campaign** with a reason. A cancelled campaign keeps what was sent or registered.

The boxes are Summary, People (managers and contributors with their dates; **Change organization** moves the campaign,
ending the people of the old one, and is refused once it has costs, links or related campaigns), Budget and costs,
Links (the lists and segments it plans with, and the promotions and events linked to it), Sends, Automations,
Results, Content (blog posts, landing pages, wiki pages and files), Tracking links, Promotions, Events, Decisions
(each request and decision with its revision, a self-approval marked, and those a later change ended), Activity and
Files.

### Budget and costs

**Edit budget** sets the budget, expected spend and currency; a budget change returns an approved plan to review. The
budget is a target, not a reservation, and posts nothing to accounting. **Record a cost** adds a manual cost, a
purchase invoice item or a ledger entry of the organization, in the campaign's currency; a cost in another currency is
refused. An accounting line counts once in a campaign and never beyond its amount over all campaigns, and only
someone who reads that line in Accounting may choose it; to others it shows as an accounting line without its details.
A cost is never edited: **Reverse** corrects it. The actual cost is the sum of the costs, and "Over budget" shows when
it passes the budget.

### Approvals

Approvals, for approvers, lists the requests waiting for your decision: campaigns, sends, automations and landing page
reviews. Each names what it is and its revision, and may be approved or refused there, a refusal with its reason, or
opened to decide on the record. A landing page is not approved in the list: **See the change** opens it with what the
version changes against the one on the site, and **Approve** and **Refuse** under it. When its text is saved again, the
request ends and leaves the list; its author asks for a new review. A decision is taken at the revision the request
names: if the record changed since, it is refused and names the current revision. The author of a revision never
decides it, except under the one-person team rule.
