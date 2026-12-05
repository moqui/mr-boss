## Putaway

Putaway moves received stock from the receiving, staging and quarantine locations to where it is stored. The screen
suggests a storage location for each piece of stock and explains the choice; the person putting it away confirms the
move.

### The putaway queue

**Putaway** lists the stock on hand in the facility's receiving, staging and quarantine locations, oldest first. Find
by facility, source location and product. Each row shows the stock, its serial or lot, status, how long it has waited
and the suggested location. **Print putaway sheet** prints the queue with its suggestions (at most 100 rows).

Home's Putaway card counts the stock waiting, and as late what was received before today. Putaway is not assigned to
anyone.

### How a location is suggested

For the chosen stock, these are tried in order, and the first that fits is the suggestion:

1. The product's own locations at the facility, in pick sequence.
2. The putaway rules in effect, lowest priority number first.

A location does not fit when it is closed, is where the stock already is, is not a storage location (receiving,
staging, quarantine, morgue or a shipping dock), takes another storage type, holds another owner's stock, or has no
room for the quantity. **Locations tried** lists each location with its result and the reason.

Room is measured in the location's capacity unit: a count of units, or a weight or volume from the product's
dimensions. Stock that has no such measure is unmeasured, and a location holding it cannot claim spare room. Stock still
waiting in receiving that was received earlier claims its room first. A location with no capacity has no limit.

When nothing fits, the screen names the reason and the stock stays where it is.

### Confirm move

Choose or scan the stock, then **Confirm move**. **Quantity** empty puts all of it away. **To location** empty takes the
suggestion; another location needs a **Reason**, and must still pass the checks above. Stock received on hold becomes
available when it is put away into storage.

Quarantined stock moves only within quarantine. Only the disposition of its inspection releases it.

On a handheld, Putaway scans the stock, shows the suggestion and the quantity, and scans the bin before confirming.

### Putaway rules

**Locations > Putaway rules** lists a facility's rules in effect and to come; **Show ended rules** adds the ended
ones. A rule says:

- **Stock in**: stock at a location type (a receipt counts as receiving) or **Or at location** a given location.
- **Product**, **Product category** and **Storage type**: each optional; every one given must match.
- **Put at location**, or **Or any location of type**, optionally **In area**: then the open locations of that type
  are tried in pick sequence.
- **Priority**: lower is tried first.
- **Fill each location to**, with its unit: the most the rule fills a location to. Empty uses the location's own
  capacity only.
- **From**: empty starts now. A **Reason** is required.

**Change** ends the rule where the change starts and begins a new one; a rule still to come is changed in place. **End**
ends it now. A location named by a rule in effect or to come cannot be closed.

**Test the rules** shows, for a product, quantity, from location and date, which location would be chosen and why each
other one was not. A later date tries the rules still to come.

### Who may do what

Everyone in Warehouse sees the queue and the rules. Putting stock away needs the move role. Adding, changing and ending
putaway rules needs the facility administrator role.
