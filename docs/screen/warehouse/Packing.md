## Packing

**Shipping > Pack** puts the picked stock of an outgoing shipment into packages and completes the pack. Packing issues
the stock to the shipment: from then on it is no longer on hand, and its cost is posted.

### Choosing the shipment

Scan the shipment, or choose it from the shipments waiting to be packed at your facility. The header shows where it goes,
its scheduled date and its status. Each line shows its source, and how much is picked, packed and left.

### Packing

**Pack into a package**: scan or type a product, asset, serial number or code, and the quantity. **Package** empty packs
into the newest package, or starts the first one. **Pack** on a line packs that line.

A pack is refused for stock of another facility, held or quarantined stock, a product not on the shipment, more than is
left on the line, a shipment already packed or shipped, and when the fiscal period of the day is closed.

**Kit components** lists the components of each kit on the shipment, with what is needed, packed and left. **Pack
component** packs one; once all components of a kit are in, the kit is made and packed into the same package.

### Packages

- **Add package** with its **Box type**. Only the box types the facility uses are offered.
- **Edit** the box type, weight and unit.
- **Weigh** fills the weight from the box's empty weight and the contents' shipping weight. Above the box's maximum
  weight the screen warns.
- **Move** a product's quantity to another package or a new one.
- **Remove** an empty package.

### How to pack

With IronStone THREE installed, **How to pack** shows one way to arrange the pieces in the open package, or in the smallest box of the
facility that holds everything left. Set the open box with a long side toward you, press **Start**, and go on with **Next**: each step
says what goes in, where, and how it lies, and the list below has all steps. **Pack in** shows the plan for another package or
box; it changes nothing. An empty package shows what is left to pack in it, and one with contents that is not the last shows those
alone. **Full screen** shows the step and its picture large enough for a packing table.

*No arrangement found* does not mean that it cannot fit: try by hand, or take a larger box. The plan needs the shipping size of each
product (Product › **Dimensions & units**), and it does not know what must stay upright or what a carton can bear.

### Complete pack

**Complete pack** finishes packing. It is refused while nothing is packed, something packed is in no package, a package
is empty or has no weight, or stock is picked and not packed (put it back in Pick first). When lines are not fully
packed, they are named; **Ship only what is packed** lowers them to what was packed.

The shipment becomes Packed and goes to the shipping queue. Its sales invoice is made, and it stays in process until the
shipment ships. No carrier label is bought here; labels are bought on Ship.

### Reopen a package

A packed shipment that has not shipped can be changed only by reopening a package. **Reopen** takes the package's
contents, or the stock you choose under **Stock that comes out**, back off the shipment, with a **Reason** and the
confirmation **Take the contents out of this package**. When a product was packed from several assets, name the one
that comes out.

Reopening returns the shipment to Picked and its order to Approved, takes the shipment's lines off the in-process
invoice, and restores the reservations on the same stock. The stock stays where it was packed: pack it again, or put it
back with **Put back in Pick**. A package whose invoice is already final cannot be reopened; a change after that is a
return or a credit.

### Prints and links

**More** has the **Packing slip** (ordered, shipped and to follow), **Package contents**, **Package inserts** (one per
package, "package n of m"), **Kit components** and **Put back in Pick**.

On a handheld, Pack scans the shipment, then each product.

### Who may pack

Everyone in Warehouse sees the shipments of their facilities. Packing, the package changes, Complete pack and Reopen
need the pack role. The box types themselves are kept under **Locations > Box types** by the facility administrator or
the Warehouse administrator.
