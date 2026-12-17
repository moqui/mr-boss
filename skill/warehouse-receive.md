---
name: warehouse-receive
title: Receiving a purchase receipt
description: Use when the user receives goods against a purchase order, asks what is still due on a receipt, or records rejected units, lots or serials.
kind: procedure
aliases: [receive the shipment, receive goods, goods in, receive the purchase order, incoming delivery, what is still due, rejected units, short delivery, finish the receipt, backorder the rest]
screens: [/qapps/Warehouse/Receiving/Receipts, /qapps/Warehouse/Receiving/NewReceipt, /qapps/Warehouse/Receiving/Receive]
risk: confirm
---
A purchase receipt is received on Warehouse's Receive screen, as the signed-in user with the receive role: each line takes the
accepted and rejected quantities, and the stock goes where the facility's receipt step sends it. Receiving makes stock and
can bill a self-billing supplier: never press Receive, Receive all as expected or Finish receipt for the user, and never
enter a quantity, lot or serial number the user has not given.

## Steps
1. Open the receipt: `screen go=/qapps/Warehouse/Receiving/Receive?shipmentId=<the receipt>`, or find it on Receipts
   (filter by facility, supplier, source and Overdue only). New receipt opens the one receipt of an approved purchase order
   part, making it when there is none; an order not yet approved cannot be received.
2. Read the header: the facility, its receipt step (to each product's location, to receiving and the Putaway queue, or into
   quarantine with an inspection per line) and how much is due. Then each line: expected, received, rejected and still due.
3. Say what each line needs from the user: Accepted and Rejected (in the order line's unit or another unit of the product), a
   Rejection reason when anything is rejected, a Lot for a lot-tracked product, an Expires day (empty takes the shelf life),
   one serial number per accepted unit, and a To location only to override the receipt step. Receiving beyond the
   over-receipt tolerance of the stock policies is refused.
4. For a receipt that did not all arrive, explain Finish receipt's two choices, each with a reason: Backorder it on a new
   receipt, or Close it on the order (cancelled on the purchase order). Receive all as expected accepts every remaining unit
   and is refused when a line needs a lot or serial numbers.
5. Stock that came with no order is recorded with Receive without an order, with a reason; its unit cost needs financial
   access.

## After
Rejected units never become stock, and the facility's stock policy managers are told. A delivered receipt bills a
self-billing supplier for the accepted quantity only; otherwise Accounting enters the supplier's bill, which is approved
there, not here.
