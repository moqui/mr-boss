## Currencies and Exchange Rates

Every posting is in the organization's base currency. An invoice, bill or payment in another currency is converted at
the exchange rate of its day, and a difference when it is paid is booked as an exchange gain or loss. Settings >
Currencies is the one place currencies and exchange rates are kept, for finance administrators. The rates are shared by
every organization, so a finance administrator of only some organizations sees them but cannot change them.

### Exchange rates

A rate converts one currency to another from an effective day, optionally through a day, and names its source. It must
be a positive number. There are three ways to add rates:

- **Add exchange rate**: one dated rate, with a reason.
- **Import rates**: CSV rows with the columns uomId, toUomId, fromDate, thruDate, conversionFactor and rateSource. Each
  row is stored or refused on its own, and the result lists each row with why it was refused.
- **Fetch rates**: proposes the day's rates from the organization's exchange rate provider, chosen in Preferences
  (Exchange rate provider). Leave Currencies empty for the currencies of the organization's invoices and payments. When
  the server cannot reach the provider, paste the provider's daily file into Provider's file. The source of a pasted rate
  says who pasted it, on the accepted rate too; compare it with the provider's own before you accept it. A fetched rate
  takes the place of a pasted one still proposed; one you accepted stays, and a message names it when the provider's rate
  is another: if yours was wrong, enter the right rate with **Add exchange rate**, effective from a later time on that day
  (a second rate with the same start is refused).

Fetched rates are proposals until accepted. Proposed rates lists them; select rows and choose Accept selected (with a
reason) to make them active, or Reject selected. A proposal that is refused is named in a message. An accepted rate
joins the exchange rates.

New currency adds a currency unit with its code, name and number of decimals.

### How rates are used

A document keeps the rate it was first posted at, with its date and source, so its adjustments and payments use the same
rate; a later rate change affects later documents only. When a document in another currency is paid in full, it clears
exactly what it posted, and the difference from the payment's rate is the realized exchange gain or loss.

A payment in another currency posts unapplied, and each application posts on its own.

When a rate is missing, a posting in another currency does not go through: it is refused, or waits in the error journal,
until a rate is added. The setup Readiness check and the period close checklist both name missing rates, and Readiness
links to this screen.
