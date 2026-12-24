## Customers' orders

An order opens on one page: where it stands, what holds it up, its lines, its delivery, its payments and everything
that came of it. You see the orders of customers you serve; any other reads "not available" whether or not it exists.

### Finding an order

Orders opens on the **Open** orders of the customers you serve. **Held**, **To approve**, **To ship**, **Late** and **All** are
beside it, each with how many there are; on a phone the ones without a button are under **Show** in **Find Options**.

- Type an order number, the customer's own number (PO) or a tracking code for that order, or a name, an email or a phone
  number for the customer's orders. A search looks at all orders, whatever list you were in.
- **Find Options** narrows a list by customer, product, status, store, sales channel and when it was ordered.
- The **Status** says what holds an order and, when it is late, the day it was due. **Columns** adds the next delivery, the day
  it was placed, the store and the channel.
- **Peek** shows an order beside the list. A row's menu starts a case or a return for it.
- The order desk selects several orders to **Hold** or **Release** them, from the menu at the top of the selection. Each order
  goes on its own, and one that is refused is named.

### Reading an order

- The **header** has the customer, the main facts and the order's stages. **Payment** says how far it is paid,
  **Fulfillment** how far it is shipped; once shipped it opens the carrier's tracking.
- The box under it lists **what needs attention**, each with who can do something about it, or the button if that is
  you: a hold, an order that is late and why, a missing or corrected address, a payment that was declined, comes to less
  than the total or has had no answer yet, and a change somebody asked for that is not decided.
- **Items** shows each line with what is reserved, short, packed, shipped, returned or cancelled. A long order shows its
  first lines; **Show all** shows the rest, and the filter only the open or the short ones. A line's name opens the
  line.
- **Linked records** are the cases, returns, invoices, changes and related orders. A box that would be empty is not
  shown.
- An order in several parts, each with its own delivery, shows its lines and its deliveries by part.

An order is late from the day after its **Ship by** date, in your time zone.

Amounts are for who may read them; to others they read "Withheld".

### Taking an order

The order desk has **New order** above the list. It asks for the selling organization, the customer (found by name, email or
phone), the contact who gets the confirmation, the currency, the store if there is one, the date it is needed by and the
customer's own number (PO), and opens the draft, where you add the lines, the address and the payment and then **Place** it.

**Copy as a new order**, in a row's menu and under **More** on the order, starts a draft with the same lines, without the
payments, files, notes and the customer's own number (PO). Look at its prices and dates before you place it. A line whose
product is not sold any more is copied and says so; remove it, or the order cannot be placed.

### Changing an order

An order that is not approved yet is edited by the order desk:

- **Edit** changes the name, the customer's reference (PO) and the payment terms.
- **Items**: a line's name changes its quantity, price, description and required-by date. A new price needs its reason;
  **The customer's price** goes back to the calculated one. **Add lines** takes several products at once, or a pasted
  list with a product and a quantity on each line, and has the shipping charge. A line's menu has **Remove**, or
  **Cancel what is left** once some of it is on a shipment.
- **Delivery** changes the address, phone, ship method, dates, instructions, signature and gift message. The address is
  one of the customer's, or a new one, which is saved for the customer too. **Check address** asks the carrier; the
  order keeps its address until someone confirms a correction.
- **Send lines to another address**, in the menu of the Delivery box, makes a part of the lines you choose, with its own
  address, method and dates. In an order of several parts, **Move lines to another part** puts lines together again, and a
  part without a line is gone. Shipping, tax and promotions are worked out again for each part, so the total may change;
  the message says so. A payment not authorized yet is divided with the lines; one that is authorized stays as it is, and
  the message says what a part still needs. Instructions and a gift message stay with the part they were written for. A
  line a supplier ships, and stock reserved in another warehouse, do not move.
- **Promo code**, on an order of a store, adds a code; **Remove** beside it takes it off.

A field you empty is cleared. If someone else changed the order while your dialog was open, nothing is saved and what
you entered stays: close it, look at the order and enter it again.

Once an order is approved, and until it is completed, **Propose change** files the change instead. It says before you save whether it is applied at
once or waits for another approver, names the approval rules the change may meet, and needs the reason and, where it asks for it, how the customer agreed. An agent
may propose; all proposals are under Orders, **Changes**. Where the organization has its sales orders approved, an order
in processing changes that way too, and so does an approved part of an order whose other parts you still edit.

A line that is on a shipment, picked, shipped, billed or returned does not change; the message says which, and what to
do instead.

### Payments

**Add** in the Payments box, or **Payment** when there is none, takes a payment by one of the customer's cards or
accounts on file, or another way such as a check. **Save and authorize** also asks the gateway for the amount:

- Declined: the payment stays, with the gateway's reason. Take another card, or change it.
- No answer yet: nothing more is sent. The page says it, and someone in Accounting asks the gateway or records the
  outcome. When the gateway approved another amount than the payment has by then, the payment becomes that amount, and the
  order says what is still to be paid. When the gateway approves a payment that was recorded as not done and sent again
  since, the order asks to have the first released at the gateway.

The payments of an order never come to more than its total. Capturing, voiding and refunding are Accounting's.

**New card**, under the form, adds a card the customer gives you, for example on the phone:

1. Choose what the customer agreed to: to keep the card for later orders, or to use it for this order only. A card for one
   order pays for no other, also when someone changes its name or expiry. It is removed when the order is paid in full or
   cancelled, after a day if no payment uses it, after 30 days if the order is not placed, and at the latest 60 days after the
   order is completed. A deposit does not remove it, and neither do the 30 days while a payment is authorized with it. A payment
   you planned with a removed card stays on the order: when you place the order or authorize the payment, BOSS says to add a card
   again. Ask the customer, add it, and choose it in the payment.
2. **Enter the card** opens a small window of the payment gateway. Type the card there and save it. On a phone it opens as a tab.
3. The window closes and the card is chosen in the payment, with its last four digits. What you typed in the form is still
   there. Save the payment.

If the browser blocks the window, allow pop-ups for the site and press the button again. If you close the window before you
save, no card is added, and you can press the button again, also with the other choice. Others may add a card for the same
customer at the same time.

If the gateway does not answer, do not type the card again: it is added to the customer's cards as soon
as the gateway says it has it. A card the customer has on file already is added a second time; the form then says that one with
the same last digits and expiry is on file, and you can choose that one.

Where no card can be added, the form says why: the store's gateway keeps no cards or is not set up, or BOSS is not open at its
https address. In the desktop and phone apps, open the order in the browser for this.

What to know about card numbers:

- The number goes from your browser to the payment gateway. BOSS never has it, and shows the last four digits only.
- Type it only in that window: never in a comment, a note, a message or a file, and do not write it down.
- Do not let the browser save the card when it offers to.
- The computer or phone you type it on, and its network, handle the number, and so does a recording of the call. The card
  companies' security rules apply to them. Whoever answers for your payments asks the payment processor which rules those
  are, before staff take cards this way.

### Shipping and invoicing

The menu of an approved part has **Create shipment** for who makes shipments in Warehouse and **Create invoice** for who
invoices in Accounting. Each takes what is left of the part, once: Warehouse picks and packs the shipment, and the invoice
is a draft until Accounting finalizes it.

### Holding and cancelling

**Hold**, under More, keeps an order from going on, with a reason all can read. **Release**, beside the hold, ends it
with a comment. The order desk places and releases a Change hold, and releases a Manual one of an order that was not
approved before; other holds say who releases them.

**Cancel order** cancels all of it, with the reason; **Cancel what is left** only what has not shipped. The window
says what becomes of a card's authorization: it is released right after the whole order is cancelled, or once what
was shipped is billed and paid another way. Money already taken stays, for Accounting to refund. The page says so
while there is a payment left.

### Confirmation, print and cases

Under More, **Resend confirmation** sends the confirmation of the order as it is to an address of the customer, from a mail
account you may send from, and lists when it was sent before and to whom. **Stored confirmation (PDF)** is what the customer got; **Print as it is now (PDF)**
is the order today, neither stored nor sent. **Link to case** puts the order on one of the customer's open cases; **New case** starts one with the order on it,
and **Return** a return of what was shipped. **Changes log** says who changed what, when and why.
