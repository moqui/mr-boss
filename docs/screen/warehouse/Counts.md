## Counts

A count records what is physically on hand, compares it with the stock records and, after review, posts the
differences. A count goes **In Planning** (planned), **In Progress** (being counted), **In Validation** (submitted for
review), then **Complete**; it may be **Cancelled** before anything of it is posted.

### Counts and Due

**Counts** lists the counts of your facilities, open ones by default. **Due** lists what the count schedule makes due:
each location, or product at a facility, with why it is due, when it was last counted and its assignee. **Count now**
plans a count of one; **Plan counts of the selected** plans several. **Count variance** opens the variance report.

A location or product is due by the count schedule of the stock policies (every few days, once a year, or a zero
confirmation when a location reaches no stock). A count may also be asked for with **Request a count** on the stock
lists, and a short pick asks for a recount of the place it happened. The assignees and counters of a facility are told
once a day of the counts due.

### Planning a count

**New count** (also on Home's quick create) takes the facility, the **Mode** and the scope:

- **Full**: the whole facility; it needs no scope. A full count holds at most 5,000 assets.
- **Cycle** and **Spot**: a location type, area, location, product, category or ABC class.
- **Blind**: counters see no expected quantity. Empty takes the facility's operation policy.
- **Assignee** and **Planned for**.

**Start count** fixes the scope and takes a snapshot of the stock in it: a line per asset. A count's lines exist only
from the start.

### Entering counts

**Enter counts** shows one line at a time: scan a bin or item, enter **Quantity counted** and **Save and next**. Zero is
a count; blank is no entry. The desk view lists the lines **Not yet counted** with a **Skip because** reason for a line
that cannot be counted.

- **Found stock** adds stock the count does not list (product, location, lot, quantity). A reviewer checks it before it
  posts.
- **Import counts** reads a CSV file or pasted CSV. **Only check the rows** reports each row's result without saving.

**Submit for review** ends entry.

### Line states

**To count**, **Counted**, **Skipped**, **Stock moved** (the stock moved after the snapshot), **Approved**, **Posted**
and **Failed** (the post of that line did not go through; the reason is shown).

### Review

**Review variances** compares each counted line with its snapshot and with the stock movements since. Lines with no
movement are approved; lines whose stock moved are marked **Stock moved**; lines not counted are skipped. The
**Variance reason** applies to the approved lines; empty records found or lost by the sign of the difference.

For a line with stock moved, **Resolve** by **Count it again**, or **Carry the counted variance forward** (a reason is
required): it posts the counted difference against the stock as it was when counted, never the counted quantity over
what is there now. **Recount conflicts** sends every such line back to be counted again.

### Posting

**Post approved lines** posts each stock difference once, on the **Effective date**. Lines not counted or with stock
moved change nothing. Each piece of stock posts on its own: a line that fails is named and the others go on, and posting
again retries only what failed. A closed fiscal period refuses the post. The count is Complete when every line is posted
or skipped. Its locations then show it as their last count, if it was of the whole location: a count of one product, of a lot or
of chosen stock, or one with a line not counted there, leaves the location's date and when its next count is due.
**Posted adjustments** lists what was posted.

### Who may do what

The Counts area is for counters, count reviewers and adjusters. Counters plan, start, enter, submit and cancel counts;
count reviewers review and resolve; adjusters post. Expected quantities of a blind count show only to reviewers and
adjusters, after it is submitted. Values show only with financial read access.

One person who holds the permissions of all three may review and post a count they entered themselves. Where a second person
is wanted, give them to different people.
