## Adjustments, Scrap and Repack

**Inventory > Adjustments** corrects what the stock records say is on hand, and scraps stock. **Transfers > Repack**
turns packs into units or units into packs. Each posts a record of its own with a reason; none edits a quantity in
place.

### Adjust stock

Choose the stock: one asset (opened from its asset screen), or a product at a facility, narrowed by:

- **Location**: a location, **With no location** (stock not in any location) or **Any location**.
- **Lot**: a lot, **With no lot** (stock without a lot) or **Any lot**.
- **Status**.

Then **Enter** either **What is there (a count)** or **The change**, the quantity (zero is a count; empty is no entry),
the **Effective** date (empty is now; an earlier date reads the stock as it was then) and a **Reason**.

**Preview** shows **Before and after**: each asset reached with its quantity on hand then, and the change. The value of
the change shows only with financial read access. A reduction takes from the oldest received stock first; a positive
count where nothing is there adds a new asset.

**Post adjustment** posts what the preview showed, after a confirmation. It changes stock and posts its variance. It is
refused when the stock changed since the preview (preview again), for a future date, a negative count, a change of zero,
a reduction beyond what was on hand, more than 500 assets, a scrap reason, or a date in a closed fiscal period.

### Scrap

**Scrap**, on an asset, a lot's stock or a move, takes stock out with a **Quantity**, a scrap **Reason** and a
**Comment**. **Move to morgue first** moves it to a morgue location before it is scrapped; empty scraps it where it is.
Only free stock can be scrapped: not reserved, and not quarantined. Quarantined stock is scrapped by its inspection's
disposition. The loss posts by the reason.

**Your recent adjustments** lists your adjustments, scraps and lot corrections.

### Lot corrections

On **Inventory > Lots**, **Correct** changes a lot's manufacturer, manufactured date or expiry, or removes its expiry,
with a **Reason**. Each change is kept under **Corrections**. Stock whose expiry came from the lot follows the new
expiry. Correcting a lot does not release quarantined stock. A lot that also holds another organization's stock cannot
be corrected here.

### Repack

Scan an asset, or a product or pack barcode, or choose a facility and product to see its stock (free and on hand).
Choose the stock and **Into**:

- **Unpack**: a pack into the units it contains.
- **Repack**: units into whole packs; a quantity that does not make whole packs is refused.

**Preview** shows before and after and, with financial read access, the unit costs. **Put the result at** is where the
result goes (empty: where the stock is). The result keeps the lot, expiry and owner, and carries the source's whole cost.

Only available or on-hold stock that is not reserved can be repacked, and the product needs packaging defined in
Products. **Your recent repacks** lists what you repacked.

### Who may do what

Everyone in Warehouse sees the stock of their facilities. Adjust, Scrap and lot corrections need the adjust role, and
extending a lot's expiry needs the quality manager role. Repack needs the move role.
