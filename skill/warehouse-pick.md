---
name: warehouse-pick
title: Picking a picklist
description: Use when the user picks a picklist, records a short pick, asks what is left to pick or why orders are short, or completes a picklist.
kind: procedure
aliases: [pick the order, picklist, pick list, pick ticket, start picking, short pick, what is left to pick, finish picking, complete the picklist, short of stock, put back]
screens: [/qapps/Warehouse/Picking/Picklists, /qapps/Warehouse/Picking/PicklistDetail, /qapps/Warehouse/Picking/Pick, /qapps/Warehouse/Picking/CreatePicklists]
risk: confirm
---
Picking takes reserved stock from its locations for outgoing shipments, grouped on picklists, on Warehouse's Pick screen as
the signed-in user. It moves stock and its reservation; nothing is issued or valued until the shipment is packed. Pickers
pick, record shorts, put back and finish shipments; pick supervisors create and complete picklists. Never record a pick, a
short, a put back, Finish or Complete for the user.

## Steps
1. Open the picklist: `screen go=/qapps/Warehouse/Picking/PicklistDetail?workEffortId=<the picklist>`, or find it on
   Picklists (In planning, In progress, Complete, Closed, Cancelled; Overdue only). Start picking opens Pick.
2. Read what is left: the shipments with each one's bin, and per line the product, location, quantity needed, picked and
   short, in pick-location order. Say it in a few lines.
3. On Pick, a line is picked by scanning the Location, entering the Quantity and scanning the Product; only stock reserved
   for the line at that location is picked, never held stock. Say which line comes next.
4. When less is there than the line needs, Short records the missing quantity, a reason (fewer than expected, not at the
   location, damaged, wrong item), a resolution and whether to request a recount. A short changes no stock; the pick
   supervisors are told.
5. Finish completes a shipment: what is not picked must be backordered (Backorder what is not picked), and the shipment goes
   to the packing queue. Complete finishes the picklist; shipments not picked are named and need the user's acknowledgement.
6. For orders that cannot be picked, Short of stock (on Create picklists) lists each reserved line not available with its
   shortfall; an order on hold or not approved is not put on a picklist.

## After
Packed stock is not put back here: the package is reopened on Pack first. A recount asked for by a short is a count in
Counts.
