/* This software is in the public domain under CC0 1.0 Universal plus a Grant of Patent License. */
// Whether the user is shown an order's amounts where any reader of the record meets it (the record card, a search result), as the
// app that keeps the order has it: a purchase's to Purchasing's readers of amounts (purchasing/Orders.js amountsVisible), a
// sale's to a reader of prices or of the books (customerservice/Orders.js amountRead) and to one Sales, or for a store's order
// Commerce, opens the order for.
const {find, one, access} = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const salePermissions = ["PRICE_VIEW", "ACCOUNTING_VIEW", "RECEIVABLE_VIEW"]
const purchasePermissions = [
    "PURCHASE_ORDER_EDIT",
    "PURCHASE_APPROVE",
    "PURCHASE_ORDER_APPROVE",
    "SUPPLIER_PRICE_VIEW",
    "ACCOUNTING_VIEW"
]
const internal = partyId => !!partyId && !!one("mantle.party.PartyRole", {partyId, roleTypeId: "OrgInternal"})

function amountsShown(orderId) {
    const order = one("mantle.order.OrderHeader", {orderId})
    if (!order) return false
    const parts = Array.from(find("mantle.order.OrderPart", {orderId}).list())
    if (parts.some(part => internal(part.customerPartyId)) && purchasePermissions.some(name => access.has(name))) return true
    if (!parts.some(part => internal(part.vendorPartyId))) return false
    if (salePermissions.some(name => access.has(name))) return true
    if (ec.resource.script("component://mr-boss/service/ironstone/sales/Sales.js").recordLink("orderDocument", orderId)) return true
    return (
        !!order.productStoreId &&
        !!ec.resource
            .script("component://mr-boss/service/ironstone/commerce/Commerce.js")
            .recordLink(order.statusId === "OrderOpen" ? "cart" : "order", orderId)
    )
}
// A search result's attributes (search#Universal) as the user is shown them: an order's without its total and currency for whom
// its amounts are not shown to.
function resultAttributes(result) {
    const attributes = result.attributes || {}
    if (result.entityType !== "MantleOrder" || attributes.grandTotal == null) return attributes
    const key = result.key || {}
    if (amountsShown(key[Object.keys(key)[0]] || result.id)) return attributes
    return Object.assign({}, attributes, {grandTotal: null, currencyUomId: null})
}
;({amountsShown, resultAttributes})
