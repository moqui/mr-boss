## Inventory Valuation and Landed Costs

Inventory > Valuation compares the value of the organization's stock with its inventory and work in process (WIP)
accounts. Payables > Landed costs adds a bill's freight, fees and charges to the cost of the receipts they belong to.
The general ledger role posts revaluations and landed costs; finance readers see the valuation.

### The valuation

Choose the organization, and optionally a facility, a product and an As of day (today when empty), then Show
valuation. The summary shows the stock value (each asset's quantity at its current cost), the inventory accounts, the
WIP accounts and the difference, with a sentence saying whether they agree.

- **Products** lists each product's stock on hand, unit cost and stock value beside its inventory account, and the
  difference. A product opens its record with its costs and history.
- **Inventory and WIP accounts** lists the accounts and their balances.
- **Valuation exceptions** lists the movements that explain a difference: receipts, issues and count variances that
  posted nothing or posted without a cost. Stock with no cost is valued at none and is in neither total.
- **Open WIP by run** lists the production runs still holding work in process.

For one facility, the inventory accounts count only the postings of that facility's stock. For an earlier day, each
asset is valued at its cost then, before later revaluations and landed costs. When the organization holds more stock
than one valuation reads, or some stock is costed in another currency, the screen says so; narrow it by facility or
product.

### Revalue

A product with an approved standard cost has Revalue. Preview revaluation shows the stock it changes: each asset's
quantity, current and new unit cost and the adjustment, with the inventory and offset accounts. Post reviewed
revaluation posts it with a reason, as balanced ledger entries from the effective date.

### Repair product cost

Repair product cost, under More, is for a finance administrator. It is a data repair: it rewrites the acquire cost of
the product's stock and reposts its receipts, issues and count variances. It is refused when any of those postings is
in a closed period. To change the cost going forward, revalue instead.

### Landed costs

Landed costs start from a posted bill with freight, fee or charge lines: open the bill and choose Allocate landed cost
under More. Charge lines lists each line with its state: To allocate, Allocated, Not a charge or Not posted.

To allocate a charge, choose the charge line, how to spread it (by quantity, value, weight or volume), the accounting
date (today when empty) and the receipts it costs, then Preview allocation. The preview shows each receipt's share,
split into the stock still on hand, which takes its share in a new unit cost, and the part already issued, which goes
to cost of goods sold. Anything to resolve before posting is listed.

Post landed cost posts the reviewed allocation once, with a reason. Allocated lists the allocations made. A landed cost
dated back raises the cost of the stock on hand when it is posted.
