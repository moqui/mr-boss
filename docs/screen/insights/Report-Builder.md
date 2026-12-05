## Explore, analysis and datasets

Report builder works over business datasets. A dataset is one kind of business record (sales orders, order items,
inventory, checkouts, service clocks and others) as the apps index it for reporting, with its fields and the field
that says which organization a record belongs to. Every query runs as you: you read a dataset only once it is admitted
and you are given it, and then only the rows of your own organizations.

### Which datasets you may use

A dataset is offered when it is admitted and your access includes it; the others are not listed. People's datasets
(headcount, leave balances and qualifications) need People's data in Insights, which People gives. Sales items come
in two datasets: **Sales items**, each order line's quantity, prices and sale total, for every Insights user, and
**Sales items with costs**, which adds each line's cost and margin, only for someone who may see product costs. The
dataset steward keeps Sales items; Sales items with costs is admitted from the start and kept by the system
administrator. A drill shows cost and margin fields, and Assist answers from them, only for someone who may see
product costs. Someone who reads no dataset is told so, and Explore and Analysis then query nothing. The Insights
administrator role alone reads no dataset.

### Explore

**Explore**, open to every Insights user, searches the records of one dataset: **Choose dataset**, a **Query**
(field:value terms with AND, OR and NOT), **From** and **Through** (30 days by default). Filter buttons on a value
(**Filter for**, **Filter out**) add filter pills, which can be pinned, negated, disabled or removed; **Remember query
and pinned filters** keeps them for you. **Top field values** shows the commonest values of a field, a chart shows the
records over time and the table lists them, a page at a time.

**Compare ranges or versions** puts two ranges or filters side by side. Authors and stewards also have **Save search
/ add to dashboard**: **Save search** keeps the query, and **Add to dashboard** adds it as a panel to a dashboard of
yours.

### Analysis

**Analysis**, for authors and dataset stewards, builds one aggregate from choices, with no query language: the
**Dataset**, the **Measure** (count, sum, average, least, greatest or distinct values) **Of** a number field, **Group
by** and **Then by**, **Over time** (day to year, by the organization's calendar), one filter (**Only where** a field
**Is** a value) and the range. **Run** shows each group with its measures and units, and the number of records behind
the result that you may read.

Some aggregates mean nothing, and the result shows **Not a meaningful result** with the reason instead of a number:

- amounts in several currencies added or averaged together: group by the currency, or filter to one;
- a stored rate added or averaged: the rate of a group is computed from its parts;
- a balance or snapshot added across its dates.

**Save analysis** keeps the choices as a library panel of yours: a **Name**, **Show as**, **Share with** one of your
groups (empty keeps it private) and optionally **Add to dashboard** for one of your own dashboards. It then opens in
the library panel editor, where calculations, pivots, totals and time comparisons are added.

### Datasets

**Datasets**, for authors and stewards, lists the business datasets you read, and a steward's own waiting for review,
with **State** (**Admitted**, **Needs review**, **Unavailable**, **Retired**), source, scope, index and last build.
**Preview** shows a dataset's rows as you read them, scoped to your organizations, and **Export** downloads them as
CSV or JSON, at most the number of rows you choose up to the limit shown; every export is recorded.

The rest is the dataset steward's:

- **New dataset** names a dataset over the document of a registered feed (a **Name**, a **Short name**, the **Source**,
  the **Time field**, **Rows scoped by** and the field that carries the organization). It waits for review.
- A dataset's page shows **Identity and scope**, its **Admission checks** and what uses it (**Used in**). **Admit** is
  allowed only when its source is in a registered feed, its index is built and current, and its rows are scoped by a
  registered policy; readers then read the rows that policy gives each of them. **Rebuild index** rebuilds its index;
  **Retire** takes it from its readers and keeps the definitions over it.
- **Fields and conditions** adds a field (a plain path of the source) or a condition that narrows the dataset, and
  removes one. A field that a dashboard, panel or alert uses cannot be removed or renamed. A change needs the index
  rebuilt before the dataset can be admitted again. New fields go only to documents Insights alone reads.

A changed dataset returns to review. Data readiness, under Settings, shows how far each dataset's index is behind.
