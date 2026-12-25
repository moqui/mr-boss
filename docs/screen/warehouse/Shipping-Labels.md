## Shipping, Labels and Printers

**Shipping > Ship** rates a packed shipment, buys or records its labels and ships it. **Package tracking** follows the
packages after they ship. Carriers and printers are set up under **Locations**.

### Ship

Choose a packed shipment waiting to ship at your facility. Transfers and supplier returns ship from their own screens.

**Addresses** shows where the shipment goes from and to. **Check address** asks the shipment's carrier to validate its
own address.

**Rates** lists what each carrier service would charge, with the days in transit and what rated it: a carrier's
gateway, or the local shipping rules for a method that has no gateway. **Buy labels** on a rate buys a label for each
package with that carrier and method. When nothing rates the shipment, weigh its packages, or record the tracking by
hand.

**Labels** lists each package with its box, weight, contents, label, tracking code, last request and last print:

- **Buy labels** and **Return labels** buy the shipment's labels, or the return labels of its packages.
- **Print labels** sends the labels to the printer the facility binds for package labels. A print that fails says why
  and offers **Reprint**; printing never changes the shipment. **View** opens the label in the browser.
- **Refund** voids a label before the shipment ships. The shipment, its packages, stock and invoice stay as they are.
- **Send again** sends a label request again after the carrier did not answer, for a carrier that cannot be asked
  whether it made the label.

Buying a label never ships the shipment. A label request is recorded before the carrier is called. When a carrier does
not answer, the next request asks it first whether the label was made, so a label is never bought twice. A request less
than two minutes old is still under way and is not sent again.

**Record tracking** is for a method with no gateway: the carrier and method, the package (empty records it on every
package), the **Tracking code** and the **Cost** the carrier charges. A package that already has a bought label needs a
refund first.

### Shipping it

**Ship** ships the shipment, after a confirmation. It is refused, with each reason named under "Not ready to ship",
when the shipment has no package, a package is empty, a package has no label or tracking code (a pick-up needs none),
the packages do not hold what was issued, stock on it is held for inspection, or stock on it has expired where the stock
policy blocks expired stock. Shipping finalizes the sales invoice made at pack.

### Package tracking

Show **In transit**, **Exceptions** or **Every shipped package**, by carrier, tracking code and shipment. Each package
shows its tracking status, latest event, expected delivery and who received it.

- **Refresh tracking** asks the carriers for the chosen shipments. Tracking never ships or reships; a shipment is
  delivered when the carrier reports every package delivered.
- **Record delivery** records a package delivered by hand: **Delivered** (empty is now), **Received by**, and
  **Evidence** when no one signed. The shipment is delivered once every package is.
- **Today's manifest** prints the day's shipments by carrier.

### Carriers

**Locations > Carriers** lists each carrier's methods and what rates and labels them. **Add method**, **Edit** and
**Remove** the carrier methods. The shipping gateways show their mode (Test or Live), what they do and whether their
credentials are set; credentials show only masked. **Bind a carrier** lets a gateway rate and label a carrier, with the
carrier account. A method with no gateway uses the local shipping rules and Record tracking. **Carrier test** gets the
rates of a packed shipment from one gateway.

### Printers

**Locations > Printers** lists the printer bound for each purpose at each of your facilities: package labels, packing,
picking and shipment documents, and lot, location, container and count labels and documents. It shows the copies, the
dates in effect and what the printer takes. **Print a test page** prints a marked sample. A facility's bindings are
edited on its **Printers** tab (**Bind printer**, **End**). A printer is shared by every organization unless an integration
administrator gives it to one, on its page under **Admin > Integrations > Connections**; then only that organization's
facilities bind it and only its people choose it for labels. A facility prints on its own organization's printers and the
shared ones: a printer that a parent organization has for itself is not offered at a subsidiary's facility, so share it, or
give the subsidiary one of its own. A shared printer is changed, tested and given to an organization by an administrator of
all organizations; a printer that an administrator of one organization adds is that organization's. A facility that binds no
printer prints its labels and documents from the browser.

### Who may do what

Everyone in Warehouse sees the shipments of their facilities. Rating, labels, Record tracking, Ship, Refresh tracking
and Record delivery need the ship role. Carrier setup is shared by every organization and is for the Warehouse
administrator. Box types and printer bindings need the facility administrator or the Warehouse administrator.
