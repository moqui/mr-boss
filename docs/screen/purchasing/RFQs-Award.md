## RFQs, supplier quotes, comparison and award

An RFQ (request for quotation) asks several suppliers to quote for the same items. It goes **Draft**, **Sent**, then
**Closed**; a draft closed with nothing awarded is **Cancelled**. Each invited supplier's quote is its own record:
**Awaiting the supplier**, then **Quoted** once it is answered, and in the end **Awarded** (placed as a purchase order),
**Not awarded** (the RFQ closed without it) or **Declined** (the supplier would not quote). A quote past its validity
reads **Expired**.

### RFQs

The views are Open, Drafts, Responses due, Quotes to compare, Changed since sent, Closed and All; each row shows the response date, the
items, how many suppliers were invited and answered, and the revision. **New RFQ** takes the buying organization, a
name, **Deliver to**, **Respond by** (empty takes the buying policy's response days) and the specification. Request
quotes on Source requests makes one too, with an item for what is left of each request line.

On the RFQ, **Add item** takes a product, or a description for an item with no product, the quantity and **Required
by**. **Invite supplier** adds a supplier, once there is an item. **Send** publishes the RFQ as it is now, keeps its PDF
on the RFQ (As published) and mails it to each invited supplier not yet sent this revision, at its order address, else
its primary one. A supplier whose address fails is named and the others are sent. Where your organization has a
Supplier site, each supplier's mail carries a link to answer online.

Changing the items, the response date or the specification after a send makes a new revision: the RFQ says it changed
since it was last sent, and Send goes to every supplier again. **Print** shows the RFQ now, **Print as of** as it was at
a date and time, and the History lists each change with its reason.

### Supplier quotes

A supplier's answer through the Supplier app makes its quote Quoted and notifies the buyers; one after the response
date is accepted and marked late. A buyer enters an answer that came by phone or email with **Enter quote** on the
RFQ's supplier row, then **Record the answer**: the supplier's reference, validity, delivery date, payment term,
Incoterm, how it came and the supplier's file. **Edit price** on each line takes the unit price, quantity, promised
date and the supplier's item code. **Freight estimate** adds the quote's freight; without it the landed cost is
unknown. **Declined** records, with the supplier's reason, that it will not quote. A change to a recorded quote keeps
its reason in Amendments.

The **Quotes** tab lists every supplier quote: All, Awaiting the supplier, Quoted, Expiring (within the buying policy's
warning days) and Expired. **New supplier quote** enters one for an RFQ, or one the supplier sent unasked. An expired
quote cannot be awarded until the supplier gives a new validity. A user who may edit supplier prices can **Publish
price** on a line: the price, or a quantity tier from a given quantity, becomes the supplier's price until the end of
the quote's validity, or the date given.

### Comparing

**Compare quotes**, once a supplier has answered, picks a **Display currency**, the day of the exchange rates (**Rates
of**) and the **Compared quantity**. The items are listed with what is left to award and the lowest offer; the item
chosen shows each offer with its rank, the price as quoted beside the unit price in the item's unit and display
currency, the committed amount, the estimated landed cost, delivery, the supplier's on-time rate, validity and risk. An
offer without an exchange rate, in a unit that does not convert, for another product or expired is Not comparable, with
the reason, and is never ranked as cheapest. The ranking explains; it does not choose or approve a supplier. **Add
allocation** gives an offer a quantity of the item; a substitute product must be accepted. The award so far shows each
item's quantity left, selected and remaining. **Print** and **CSV** give the comparison with its basis.

### Award

**Review the award** groups the allocations by quote and checks each: the supplier, the budget, and what makes it fail
(an expired or changed quote, a supplier stopped, a product not usable, a substitute not accepted, more than the demand
left, a budget stop). **Place** places the ready quotes as purchase orders at the allocated quantities, each on its
own: one that fails is named and the others are placed. Each order then waits for its own approval and is sent like any
purchase order; nothing is approved or sent by the award. Where the approval policies have award steps, the award waits
for that approval first, and a refusal leaves the quotes as they were. **Retry the failed groups** starts a new award of
what failed. Demand left uncovered stays to source by a later award, RFQ or purchase order.

### Closing the RFQ

**Close RFQ** (after the award, or under More) cancels each quote not awarded as Not awarded and closes the RFQ. It
warns first of draft orders left for the same demand, of demand left uncovered and of an award still waiting for
approval. With **Send the regret notice** checked, it mails the reviewed **Regret notice** to each of those
suppliers, with a result per recipient. Their links to answer stop working; their quotes stay as history.

### Who does what

Buyers prepare, send, enter, compare, award and close. Readers see RFQs and quotes without the actions, and prices
show only to those who may see them.
