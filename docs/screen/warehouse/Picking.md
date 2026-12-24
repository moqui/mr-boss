## Picking

Picking takes reserved stock from its storage locations for outgoing shipments. Shipments are grouped on picklists, and
each picklist has a picker. Picking moves stock and its reservation; nothing is issued or valued until the shipment is
packed.

### Picklists

The picklists of your facilities: a list, a board by status and a calendar by start date. A picklist is **In planning**,
**In progress**, **Complete**, **Closed** or **Cancelled**. Each row shows who it is assigned to, its shipments, and
how much is picked and short. **Overdue only** shows the picklists past their start date. **New picklist** makes an
empty picklist for a facility with a name, start and picker.

### Create picklists

For many orders at once (pick supervisor):

1. **Choose the orders**: facility, orders, carrier and method, **Orders per picklist**, a picklist name, and **Only
   orders reserved at pick locations**.
2. **Preview** groups the orders into picklists with a bin for each order. An order that cannot go on a picklist is
   listed with why: it is on hold, not approved, a purchase order, ships from another facility, is already on a picklist or shipment, has
   nothing left to ship, or (with the option on) is not reserved at pick locations, with the shortfall.
3. **Create** with the **Picker**. Each order is checked again. Each picklist is made on its own: one whose orders are no
   longer eligible is named and the others are still made.

**Short of stock**, at the top of Create picklists and from the Backorder count of Picking on Home, lists the approved
orders of the facility whose reserved stock is not available: each order line and product reserved (each of a kit's
components has its own row) with its customer, the quantity still reserved (not yet issued) and how much of it is
short, in the product's stock unit. Anyone in Picking may open it. When there are more lines than the list reads
(2,000), it says so, and Home shows the count with a "+".

### A picklist

**Start picking** opens Pick. Under **Shipments**, **Add** an order or a shipment, **Set bin**, or **Take off** a shipment
before anything of it is picked. A bin set on a line wins over the shipment's bin. **People** assigns a picker or a
supervisor; **Equipment** assigns a piece of equipment, which can be on one open picklist at a time. **Print** gives the
pick sheet, or the pick and pack sheets.

**Complete** finishes the picklist. When some shipments are not picked, they are named and you confirm with **I
acknowledge the shipments not picked**.

### Pick

Scan the shipment. The lines come in pick-location order. For each line scan the **Location**, enter the **Quantity**
and scan the **Product**; a product other than the line's is refused. Only stock reserved for the line at that location is
picked, never held stock. When the shipment has a pick container, the stock moves into it.

**Short** records that less is there than the line needs: the **Missing quantity**, a **Reason** (fewer than expected,
not at the location, damaged, wrong item at the location), a **Resolution**, and whether to request a recount. A short
pick changes no stock and no reservation. It notifies the pick supervisors, and the recount is a count in Counts.

**Put back** shows the lines with more picked than they now need, after the order was reduced. **To location** empty
returns the stock where it was picked; confirm with **I put it back on the shelf**. Packed stock is not put back here:
reopen the package on Pack first.

**Finish** completes picking a shipment. What is not picked must be backordered (**Backorder what is not picked**): the
lines are lowered to what was picked and the rest ships later on a new shipment. The shipment is then Picked and goes to
the packing queue.

On a handheld, Pick scans the location and the product, and the product scan confirms the pick.

### Pick-face moves

**Pick-face moves** lists the pick locations below their minimum stock with the bulk stock to refill them from, and the
reserved stock outside pick locations, with a move for each.

### Who may do what

The Picking area is for pickers, pick supervisors and movers. Pickers pick, record short picks, put back and finish
shipments. Pick supervisors create and edit picklists, add and take off shipments, assign people and equipment, and
complete picklists. Pick-face moves need the move role.
