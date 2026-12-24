## Invoice Matching

Matching checks a supplier bill against what was ordered and what was received before the bill is paid. It is the Match
tab of a bill, with Payables > Legacy matches for bills from before matching, and Settings > Match policies for the
rules.

### The Match tab

The bill's lines are on the left: each with its quantity, price, what is matched and the result. On the right are the
sources the lines can match: the supplier's approved purchase order lines with the bill's products, and on the
accepted-receipts basis each receipt of them. Each source shows the quantity accepted, in quarantine, billed before and
left to bill, and the order price. Choose a Purchase order and Find sources to narrow the sources to one order.

Enter the quantity To match for each source and choose Apply match. Check shows each line's result against the policy:
Within the policy, or the exception it found (price outside tolerance, quantity not matched, no source, no receipt where
one is required). A match that passes the left-to-bill quantity plus the tolerance is refused.

A charge of the order, such as shipping or a fee, needs no receipt. All that is billed of it, on this and other bills, is
held against its amount on the order, whatever quantity the bill gives: more than the price tolerance allows is an
exception, also when it was billed in full before.

When an exception is outside the policy and the policy says Hold the bill, applying the match puts the bill on hold for
Match exception. A finance approver who did not apply the match releases it on the Holds tab; nothing releases it by
itself. With Warn only, the exception is recorded and the bill is not held.

Once applied, the tab shows who applied it and when, its result, and when it was last evaluated. When a receipt or the
bill changes later, the match is evaluated again in the background; if its source no longer allows it, the bill is put
on hold. Unapply match puts the billing links back as they were; a hold stays.

Quantity in quarantine is left out until it is released. Inspection results are not recorded yet, so no inspection is
checked.

Payables staff and the match role apply and unapply matches; others who may read the bill see the tab.

### Legacy matches

Legacy matches links bills that have no match to their orders and receipts from the billing links and receipts they
already have. Choose a supplier and the bills' dates, then Preview links: each bill line shows the link it would get,
or Ambiguous (its evidence points to more than one order line), No evidence, or Not explained (quantity the evidence
does not account for). Link bills records the links for each bill on its own and the ambiguous lines as exceptions; a
bill that fails is named. Nothing is matched without evidence. Next bills continues after the last bill read.

### Match policies

A policy row sets, for the organization, a product category or a product:

- **Bill basis**: Accepted receipts (three-way) or Ordered quantity (two-way).
- **Receipt required**: on the ordered basis, whether a line with no accepted receipt is an exception.
- **Quantity tolerance** and **Price tolerance**: a percent or a fixed quantity or amount; the larger one applies.
- **Outside tolerance**: Hold the bill or Warn only.
- **New suppliers self-billing**: the self-billing setting a new supplier starts with.

A product row wins over a category row, which wins over the organization's row. With no row, bills match accepted
receipts with no tolerance and a variance holds the bill.

Change policy starts a new row from the day given (now when empty) and ends the row it replaces; a bill line already
matched keeps the row it used. End ends a category or product row. Show ended rows too lists the history. Match policies
are kept by the finance administrator; Link legacy bills opens Legacy matches.
