## Stores, readiness, staff and facilities

A store is what a site sells from: its organization, currency, language, the facilities that fulfill its orders, its
emails and its checkout. A new store sells nothing until a site sells from it and its readiness has nothing left to
fix. This covers Stores, a store's own screen and Store groups.

### Stores

**Stores** lists your stores with their organization, channel, locale and currency, and the sites that sell from each.
Find by name or ID, organization, channel or store group.

**New store**, for a store manager, takes the name, the organization, the sales channel, a fulfillment facility of that
organization (a store of digital items only needs none), the currency and the language and region; an empty currency or
language takes the organization's. **Start the store** creates it with no site and no payment or shipping setup, and
opens it. A store manager limited to some stores does not start stores.

### A store

The header shows the store's ID and name, its organization, channel, currency and locale, and a readiness chip:
**Ready to sell**, or how many things there are to fix. **View map** shows the store's inventory facility. **More**
holds **Clone store**, **Store groups**, **Print summary** and **Export summary (CSV)**; the summary lists the readiness
and configuration with credentials left out.

The tabs are General, Sites, Facilities, Staff, Emails, Order checks, Search and content, Settings and History.

### Readiness

The **Readiness** box heads the General tab. Each check is **Ready**, **To fix** (it blocks selling) or **Check** (a
warning), with the finding and a **Fix** link to the tab or to Checkout settings that fixes it. The checks are the
organization, currency, site and its address, fulfillment, tax, the order placed email, the sites' themes and scheduled
publications, payments, delivery and local rates, the Terms page, the support queue and Support pages, the hosted
payment page, payment reconciliation and, with subscription offers, subscriptions. Fulfillment, delivery, themes,
scheduled publications, payment reconciliation and subscriptions only warn; a digital store needs neither a facility nor
delivery. Readiness only reads; it changes nothing.

### General

The store's name, organization, currency, language and region, sales channel, **Approval delay (minutes)** (0 approves
a placed order at once), tax gateway, the order defaults and the email domain its emails link to. **Reason for the
change** is required for a change of organization, currency, locale, channel, approval delay or tax gateway, and shows
in History. A store with orders keeps its organization. A save is refused when someone else changed the store since you
opened it; reload and save again. **Reservation** shows how the store's orders reserve stock, read only, with
**Open in Warehouse**, where it is set.

### The other tabs

- **Sites** lists the sites that sell from the store, their address, where the shop is mounted and whether they are
  served. A site operator mounts the shop and gives the site its address; nothing is edited here.
- **Facilities**: **Add facility** with a priority and dates, from the organization's facilities.
- **Staff**: **Add staff member** names a person of the organization. A staff member then works only the stores they are
  assigned; with no one assigned, everyone of the organization with Commerce works the store. A staff member limited to
  stores does not change store staff.
- **Emails**: **Add email** chooses what it is sent for and a registered template, with a detail link, header image,
  copy addresses and dates. Start with the order placed email.
- **Order checks**: **Add check** adds a registered check that runs before the store's orders are approved, with its
  order and start date; the list shows each check's parameters. To change one, end it and add its replacement.
- **Search and content**: the search documents and the wiki spaces that give the store its pages; a private wiki space
  is refused.
- **Settings**: **Set a setting** for the typed store settings (true or false, a number, a percentage or one line of
  text) from a date; a setting set by the system is shown, not changed.
- **History**: each change of the store's fields, settings, ship options and gateways with who made it, when, and the
  reason.

Rows of the dated tabs are **Current**, **Starts later** or **Ended**; **End** ends one, and ended rows stay listed. A
row that starts later blocks a new one of the same kind: end or change that one first.

### Clone store

For a store manager not limited to stores. The dialog lists what each section copies and leaves out, and the facilities,
staff and gateways it carries, which you approve. Choose the name and organization and which of categories, facilities,
staff, emails and settings to copy. The clone starts unpublished, with no site, customers, promotions, gateways or
credentials.

### Store groups

A group gathers stores of one organization for reports and work done on several at once; it shares no settings,
carts, totals or promotions. **New group**, for a store manager not limited to stores, takes a name, organization and
kind. A group lists its **Stores** and **Staff**, each dated and ended with **End**. A group holds stores of its own
organization only.
