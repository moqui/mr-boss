## Custom fields

A custom field is a field of your own on the records people work with, such as the route day of a customer or the fire
rating of a product. **Settings › Custom fields** of an app has the fields of that app's records, for whoever changes the
app's settings. **Admin › Settings › Custom fields** has all of them, for general administrators.

### Making a field

**New field** asks for the **Record**, the **Type** and a **Label**. For a list, write its options, one on each line.

- **Where it shows**: a place is a record in an app, such as *Customers in Sales*. The field is then on the record's page,
  in the app's form for a new one and in its list. Only a general administrator makes a field with no place, which shows
  everywhere the record does.
- **A column in lists** and **In find options** put it in the list and its find options.
- **Required** is asked for when a new record is made in a form. Older records are not asked for it.
- **Seen by**: everyone who sees the record, or only the groups you choose. Of those, **Groups that change it** may change
  it. General administrators always see it.
- **More** has what a field seldom needs: some types of record alone, a default, limits, the key, the order and an index.

Where a field shows keeps nothing secret: who sees the record may find the field elsewhere. Choose who sees it instead.

### On the record

A work item has its fields among its own facts and in its Edit form ([Work items](../projects/Work-Items.md#custom-fields)). On
the other records **Other details** on the record's page has them. **Edit** is there for who may change the record on that page,
and a field changes only for who may change that field. The **History** of a product or an invoice and the **Changes log** of an
order say who changed a field and when, for the fields its reader sees.

- A custom field is a note of your own and no agreed term. It can be changed on an approved order or an issued invoice
  too, asks for no approval, and leaves the order's revision and approval as they are.
- In Accounting, who edits receivables changes the fields of the customers of their organizations, without the right to change
  a customer's name and contact information.
- Nobody changes the fields of their own record as a customer or contact: someone else does.
- The fields of an employee belong to the employment, so each employer has its own. The employer's HR reads and changes
  them, and employees do not see them on their own page.
- They are on no document for a customer or supplier, and a project's client contacts see none of them, nor their names.
- A product's variants, the next one of a recurring task, a case split from another, and an agreement renewed or made from
  a template take the values with them, those too that who makes it does not see. Who may see them stays the same.

### Ending a field

**End** takes the field off every page and list. The records keep their values, and **Bring back** shows them again.
