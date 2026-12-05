## Return authorization and policy

Customer Service takes a customer's request to send goods back, checks it against the organization's return policy and
authorizes it. The goods are then received and inspected by the warehouse and settled by finance. The return's own
statuses, items and receiving are described in the Returns help; this covers Customer Service's part.

### Requesting a return

Agents, managers and return authorizers enter returns. **New return** (also **Request RMA** on a case, **Create
return** on an order and **Request return** on Home) has three steps:

1. **The customer and the sale**: one of the customer's approved, sent or completed orders.
2. **What comes back**: each line with what was shipped, invoiced and is on other returns already, and what is left to
   return. Enter the quantity returning, the reason, and what the customer asks for: credit, refund or replacement.
3. **The request and its policy**: the policy that applies, when its window ends, until when an authorization would
   be valid, any restocking fee and the customer instructions. Add the customer's own reference and the carrier for the
   return label (empty uses the order's).

**Request the return** submits it for authorization; with **Save as draft** checked it is kept to finish later. A return
that needs an exception asks for it as it is requested, with the reason given in **Why an exception**. More than is left
to return is refused. What the customer asks for is not yet an approved credit or refund.

### What the policy says

- **Eligible**: a return authorizer may authorize it.
- **Needs a manager's exception**: outside the return window, a reason or remedy the policy does not allow, or goods
  with no order line. A manager decides before it can be authorized.
- **No return policy applies**: a person reviews it; authorizing it needs a reason.

An open return is checked against the policies in effect each time it is shown and when it is authorized; the
authorization records the policy it was given under, and a later change does not touch it.

### Authorizing

On the return, **Authorize** (return authorizers) shows until when the authorization is valid and the fee. It makes
the return shipment and credits nothing. Where the policy allows instant credit or advance replacement, an authorizer
who also has finance rights may credit or replace at once. Where the organization does not settle returns separately,
authorizing places a replacement at once, so a replacement is refused unless the policy allows advance replacement.
**Request exception** sends the return to the exception approvers (the service managers), who decide in Approvals or
with **Decide exception** on the return; refusing needs a reason, and whoever asked for the exception or entered the
return does not approve it. A decision holds only for the return as it was: a return changed since must be decided
again.

The Returns list starts on **Awaiting authorization**; its other views are Requested, Authorized, awaiting goods,
Received, awaiting disposition, Manual response, Settlement pending, Expiring, Cancelled, Closed and All. A return
authorizer can authorize or cancel selected returns together, each on its own, with a result for each.

### After authorization

- **Issue return label** (return authorizers) requests the carrier's label for the return shipment, with the package
  weight.
- **Send RMA** mails the authorization to the customer; **Print RMA** prints it. It says what to send back, why, by
  when and where to, with the label's tracking and the instructions, and no amounts.
- **Assign** names who follows the return.
- **Close remainder** (return authorizers) closes what will not come back, with a reason: each waiting item then
  authorizes only what was received.
- **Cancel return** is possible only while nothing is received, credited, refunded or replaced: an open return by an
  agent, manager or return authorizer, an authorized one by a return authorizer with a reason. Its return shipment is
  cancelled too.

Receiving needs the warehouse's receive rights, and appears only when the organization settles returns separately;
otherwise the return is received when its shipment is delivered, and the page says so. Inspections show here; one who
also has the warehouse's inspection rights records and disposes them from the inspection. **Settle** needs finance
rights: it credits, refunds or replaces what was received, as previewed; a credit without receipt needs a reason. Credit
and refund amounts are withheld from anyone without finance rights. A case resolved with the customer leaves its return
open until the goods and money are done.

### Return policies

Settings › Return policies, for the administrator: each policy applies to a store, customer group or product category
(empty: all), the most specific first. It sets the window in days from shipment or delivery, how long an authorization
is valid, the reasons and remedies allowed, where the goods go, whether customers may request returns themselves,
whether proof is required, whether a credit without receipt, instant credit or advance replacement may be given, the
restocking fee and its cap, and the customer instructions. A policy is saved from a date or as a draft; **End** ends it.
With no policy every return is reviewed by a person. **Return reasons** give each reason a customer label and say
whether customers may choose it, evidence is required, it is inspected on receipt, and which remedy to suggest.
**Policy preview** checks an order's lines against the policies now.

Warranty, beside Returns, lists warranty claims; a claim's assessment may lead to a repair or a replacement return.
