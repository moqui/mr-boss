## Fixed Assets

A fixed asset is equipment on the organization's books: its cost, its depreciation by month and its net book value.
Equipment received or recorded in other apps shows in Fixed assets > Assets, to be capitalized. The general ledger role
and the finance administrator capitalize, depreciate and dispose of assets; a finance administrator keeps the asset
classes; finance readers see the books.

### Assets

Assets lists each fixed asset with its class, in-service day, cost, depreciation, net book, location and whether it is
in use or disposed. An asset opens its equipment screen with its book. Run depreciation opens the depreciation screen.

### An asset's book

The equipment screen shows the asset's identity, its book with its accounts, the depreciation posted by month, the book
events and the receipts it came from, each with its posting. The one primary action is:

- **Capitalize**, for the general ledger role or the finance administrator, before the asset is on the books: puts it
  in service and starts its depreciation. Its class's defaults are filled in (useful life, residual value, method and
  accounts); change them before it goes on the books. The acquire cost is empty when its receipt set the cost.
- **Adjust book**, for the general ledger role or the finance administrator, once it is on the books: a change in
  cost, useful life or residual value from a day, with a reason. Later depreciation uses it.

Under More:

- **Dispose**, for the general ledger role or the finance administrator: an asset on the books and not yet disposed
  is scrapped or sold on a day. Every month before that day must be depreciated first, and the day's period must be
  open. Proceeds above the net book value post a gain, below it a loss. The asset is kept, ended on the day.
- **Repair acquire cost**: for the finance administrator only, on an asset not yet capitalized, and only while every
  posting of the asset is in an open period. It is a data repair that rewrites the posted receipt, issuance and count
  transactions of the asset at a new cost; once the asset is on the books, Adjust book changes its cost.

**Reverse**, for the general ledger role or the finance administrator, is offered on the latest book event in force:
a dated reversal of its posting, which returns the book to what it was before. A capitalization or adjustment that
depreciation has since used is not reversed; adjust the book instead.

Every one of these actions is offered only while today's period is open, and the day each one is dated must be in an
open period.

In Maintenance, the equipment's Book tab shows the same book, read only, to those who may read Accounting's books;
capitalizing, adjusting and disposing are done in Accounting.

### Asset classes

An asset class gives its assets book defaults: useful life in years, residual as a percent of the acquire cost, book and
tax methods, and the asset, accumulated depreciation, depreciation expense, gain and loss accounts (each the asset
type's when empty). Classes are dated versions: capitalization takes the version in effect on the asset's in-service
day. New version starts a version from a day and ends the one it replaces; End ends a class, after which newly
capitalized assets get no defaults from it. Assets already capitalized keep what they took. Each change needs a reason.

### Depreciation

Depreciation is calculated by fiscal month, today's by default, for every asset, one class or chosen assets, with a book
day within the month (its last day when empty). Calculate posts nothing: it shows each asset's cost, residual,
depreciation before the month, this month's amount and the net book after, or why it failed. An asset already
depreciated for the month, fully depreciated or not in service has nothing to post.

Post depreciation posts the ready assets of the version shown; each asset-month posts once. If anything changed since
the calculation, Recalculate first. Recent depreciation runs lists the earlier runs, and Period runs opens a
depreciation run here. Print gives the run as a record.
