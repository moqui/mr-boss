## Warehouse Overview

Warehouse is where stock is received, inspected, put away, counted, moved, picked, packed and shipped, and where
customer and supplier returns are handled physically. Every list and action works in the facilities of the
organizations you belong to, for a Warehouse administrator too; only a system administrator works in the facilities of
every organization.

### The facility you work in

The facility picker at the top of Home chooses the facility you work in. It is kept as your preference and most
screens start from it, but it never widens what you may see: you choose only among your own facilities. If you belong to
no organization that owns a facility, Home says so and an administrator has to add you to one.

### Home

**Operation queues.** A card and a table row for each kind of work at the selected facility. Receiving, Shipping,
Returns and Transfers show to everyone; Putaway, Inspection, Picking, Packing and Counts only to people with a role that
works them. Each card opens the queue's list.

| Queue | Ready | Waiting | Late |
| --- | --- | --- | --- |
| Receiving | | Open purchase receipts expected | Receipts past their expected date |
| Putaway | Stock waiting in receiving and staging | | Waiting since before today |
| Inspection | Draft inspections | Submitted or verified, not yet disposed | Past their due date |
| Picking | Open picklists | Shipments to pick that are on no picklist | Picklists from an earlier day |
| Packing | Picked shipments | Scheduled shipments | Picked and past the ship date |
| Shipping | Packed shipments | Shipped, in transit | Packed and past the ship date |
| Returns | Authorized returns | Returns created or waiting for authorization | |
| Transfers | Transfers to send from here | Transfers in transit to here | Either one past its date |
| Counts | Counts planned or being counted | Counts submitted for review | Overdue counts and past-dated plans |

**Backorder** is counted for Picking only: the approved order parts to ship from the facility whose reserved stock is
not available. It opens **Short of stock** in Create picklists, which lists each of them with what is short. A count
with a "+" has more than the 2,000 lines counted. A blank cell, and the Backorder of the other queues, show
**Unavailable**: that queue is not counted that way, or its count could not be read.

**Your work.** The documents assigned to you: the counts you are the assignee of, the inspections you are the
inspector of, and picklists you are on that are still open from an earlier day. Each shows its step, due date and any
exception. Putaway has no assignment; its queue is on Home.

**Scan or look up.** Scan or type a code to find an asset, container, location, product, shipment, return, count or
lot in your facilities. It only finds and shows the record; it changes nothing.

**Stock at the facility.** The number of products in stock and of stock lines on hold and in quarantine, each opening
the matching asset list. These are counts of lines, never quantities added across units. Quantities and values are in
Reports.

### The areas

| Area | What is there |
| --- | --- |
| Receiving | Receipts, receiving against a receipt or without an order, Putaway |
| Inspection | Inspections and inspection templates, for inspectors and quality managers |
| Inventory | Assets, movements, lots, containers, traceability, adjustments and scrap |
| Counts | Planned and due counts, count entry and review, for counters, count reviewers and adjusters |
| Transfers | Move, Transfers between facilities, Repack, Stock requests |
| Picking | Picklists, Create picklists, Pick, Pick-face moves, for pickers, pick supervisors and movers |
| Shipping | Shipments, Pack, Ship, Package tracking |
| Returns | Customer and supplier returns |
| Locations | Facilities and their locations, Putaway rules, Box types, Carriers, Printers |
| Handheld | Phone-sized tasks: receive, put away, move, count, pick, pack and scan anything |
| Reports | Stock at a date, count variance, operations history, inventory valuation |
| Settings | Stock policies, reservation policies, asset pools |

### Who may do what

Everyone with Warehouse may open its screens and read the stock of their facilities. Each action needs its role:
receive, inspect, issue, move, count, count reviewer, adjust, pick, pick supervisor, pack, ship, quality manager, facility
administrator, stock planner or warehouse manager. A person may hold several. Without the role a screen still shows the
record and says what access the action needs.

Costs, values and invoice amounts show only to people with Accounting's financial read access; without it those columns
are left out.
