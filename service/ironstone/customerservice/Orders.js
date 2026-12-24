// Customer Service's order, shipment and invoice reads (impl-customer-service P3; design-customer-service §4 Orders,
// OrderDetail, ShipmentDetail, InvoiceDetail; crosscut §3.6, §3.8, §3.16; CaseServices.xml find#ServiceOrders,
// OrderServices.xml): every read is limited by CustomerService.js's scope (the selling organizations the user works in and
// the customers they serve) in the query, and each record is checked again by recordOf, so a missing record and another
// organization's give the same answer (F30). The audience rule of §2 holds in each answer: a payment's details are never in
// it; an order's line prices and totals (and its stored confirmation) only for a holder of PRICE_VIEW, ACCOUNTING_VIEW or
// RECEIVABLE_VIEW, and invoice amounts, balances and payments only for a holder of ACCOUNTING_VIEW or RECEIVABLE_VIEW
// (withheld, never zero); a credit hold, its type and reason, only for a holder of CUSTOMER_CREDIT_VIEW. The writes are Mantle's: the confirmation resend
// (mantle.order.OrderConfirmationServices), a case link (link#RequestRecord), an invoice copy (send#Invoice), called by the
// screens after check#Record.
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const cs = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CustomerService.js")
// a sales order's status in the words Sales uses (mr-mantle StatusLabels.js salesOrder): Awaiting approval, On hold or In revision
const statusLabels = ec.resource.script("component://mr-mantle/service/mantle/other/StatusLabels.js")
const orderText = (statusId, context) => statusLabels.statusLabel(statusId, "salesOrder", context)
// what one order's reads share in every app: its facts, and the record of its page (OrderRecords.js)
const orderFacts = ec.resource.script("component://mr-mantle/service/mantle/order/OrderFacts.js")
const lineUnits = ec.resource.script("component://mr-mantle/service/mantle/order/LineUnits.js")
const orderRecords = ec.resource.script("component://mr-mantle/service/mantle/order/OrderRecords.js")
const orderFinds = ec.resource.script("component://mr-mantle/service/mantle/order/OrderFinds.js")
const {recipientOptions, senderOptions} = orderRecords
const {find, one, rows, ms} = lib

const ORDER_PART = "mantle.order.OrderHeaderAndPart"
const openOrderStatuses = ["OrderPlaced", "OrderProcessing", "OrderApproved", "OrderSent", "OrderHold"]
const caseOpenStatuses = ["ReqSubmitted", "ReqReviewed", "ReqInProgress", "ReqWaitingCustomer", "ReqOnHold"]
// how many customers find#ServiceCustomers answers at most
const customerCap = 30
const factory = () => ec.entity.conditionFactory
const {blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const L = text => ec.l10n.localize(text)
const textOf = value => (value == null || value === "" ? "" : ec.l10n.format(new Date(ms(value)), "d MMM yyyy HH:mm"))
const dayText = value => (value == null || value === "" ? "" : ec.l10n.format(new Date(ms(value)), "d MMM yyyy"))
const quantityText = value => (value == null ? "" : ec.l10n.format(toDecimal(value), "#,##0.###"))
const money = (value, currencyUomId) =>
    value == null ? "" : ec.l10n.formatCurrency(ec.l10n.roundCurrency(toDecimal(value), currencyUomId), currencyUomId)
const withheld = () => L("Withheld")
const productName = productId => {
    const product = productId ? one("mantle.product.Product", {productId}) : null
    return product ? product.productName || product.pseudoId || productId : ""
}
// the §2 audience: who reads invoice amounts and payments, who reads an order's prices and totals (a price reader or a
// finance reader; the service reader is neither), and credit facts
const moneyRead = () => lib.access.has("ACCOUNTING_VIEW") || lib.access.has("RECEIVABLE_VIEW")
const amountRead = () => lib.access.has("PRICE_VIEW") || moneyRead()
const creditRead = userScope => !!userScope.capabilities.creditRead
// a record's Customer Service link for the user, or null
function linkOf(userScope, kind, recordId) {
    try {
        cs.recordOf(userScope, kind, recordId)
        return cs.recordUrl(kind, recordId)
    } catch (error) {
        return null
    }
}

// ===== find#ServiceOrders (F30) =====
// Exact first: an order id, the order's external id, the customer's reference (otherPartyOrderId) or a tracking code of a
// shipment of the order; then the order name and the customers the user serves by name, id, email or phone; narrowed by
// customer, product, store, sales channel, status and the entry date, from fromDate up to (not including) thruDate.
// A missing id and another organization's both find nothing ("No order matches").
function exactIds(userScope, term) {
    const vendors = cs.vendorIds(userScope)
    const ids = new Set()
    const tracked = trackedOrderIds(term)
    const conditions = ["orderId", "externalId", "otherPartyOrderId"].map(field => factory().makeCondition(field, "equals", term))
    if (tracked.length) conditions.push(factory().makeCondition("orderId", "in", tracked))
    for (const condition of conditions)
        for (const row of find(ORDER_PART)
            .condition("vendorPartyId", "in", vendors)
            .condition(condition)
            .selectField("orderId")
            .limit(10)
            .list())
            ids.add(row.orderId)
    return Array.from(ids)
}
// The orders a shipment with this tracking code carries: a package's code (ShipmentPackageRouteSeg.trackingCode) or a route
// segment's master code (ShipmentRouteSegment.masterTrackingCode), to the orders of its ShipmentItemSource rows, as Mantle's
// ShipmentFindView joins them. Only a term that can be a tracking code (one word of 6 characters or more) is looked up, as the
// master code has no index. The shipments are read before the user's scope, which exactIds applies to their orders, so up to
// 100 of them, far more than one code is on.
function trackedOrderIds(code) {
    if (code.length < 6 || /\s/.test(code)) return []
    const shipmentIds = new Set()
    for (const [entityName, field] of [
        ["mantle.shipment.ShipmentPackageRouteSeg", "trackingCode"],
        ["mantle.shipment.ShipmentRouteSegment", "masterTrackingCode"]
    ])
        for (const row of find(entityName).condition(field, code).selectField("shipmentId").limit(100).list())
            shipmentIds.add(row.shipmentId)
    if (!shipmentIds.size) return []
    return Array.from(
        new Set(
            Array.from(
                find("mantle.shipment.ShipmentItemSource")
                    .condition("shipmentId", "in", Array.from(shipmentIds))
                    .condition("orderId", "is-not-null", null)
                    .selectField("orderId")
                    .distinct(true)
                    .list()
            ).map(row => row.orderId)
        )
    )
}
function customersMatching(userScope, term) {
    const found = lib.call("ironstone.customerservice.CaseServices.find#ServiceCustomers", {term})
    return Array.from(found.customers || []).map(row => row.partyId)
}
// The order of the list (orderByField: an OrderResults column, Ordered, Total or Status, or its entity field, with "-" for
// descending), in the query, so before the paging; newest first by default and after the field. Total orders only
// for a reader of order amounts, since the order of a withheld value would show it.
const orderFields = {
    entryText: "entryDate",
    entryDate: "entryDate",
    totalText: "grandTotal",
    grandTotal: "grandTotal",
    statusText: "statusId",
    statusId: "statusId"
}
function orderByOf(text) {
    const value = String(text || "").trim()
    const field = orderFields[value.replace(/^[-+^]+/, "")]
    const newest = ["-entryDate", "-orderId"]
    if (!field || (field === "grandTotal" && !amountRead())) return newest
    const sign = value.startsWith("-") ? "-" : ""
    return field === "entryDate" ? [sign + "entryDate", sign + "orderId"] : [sign + field].concat(newest)
}
// The lists a user picks from, each with its count; without one named, the open orders, and all of them when something is asked for.
const savedLists = ["open", "held", "awaiting", "toShip", "late", "all"]
// What recordOf asks of an order, as conditions of the find: each part sold by one of the user's organizations to a customer the user
// serves (customerOf), or to no one yet, and the order no template. So a count is of what the user may open.
function scopeConditions(userScope) {
    const cf = factory()
    const is = (field, operator, value = null) => cf.makeCondition(field, operator, value)
    const vendors = cs.vendorIds(userScope)
    const internal = rows("mantle.party.PartyRole", {roleTypeId: "OrgInternal"}).map(row => row.partyId)
    const serves = (vendorPartyId, customerPartyId) =>
        vendors.includes(vendorPartyId) && (!customerPartyId || !!cs.customerOf(userScope, customerPartyId))
    const partly = orderFinds.partlyOutside(vendors, serves)
    return [
        is("vendorPartyId", "in", vendors.length ? vendors : ["_NA_"]),
        cf.makeCondition("orderPurposeEnumId", "not-in", cs.templatePurposes, true),
        cf.makeCondition(
            [
                is("customerPartyId", "is-null"),
                cf.makeCondition(
                    [
                        is("customerRoleTypeId", "is-not-null"),
                        is("customerPartyId", "not-in", internal.concat("_NA_")),
                        cf.makeCondition("customerDisabled", "not-equals", "Y", true),
                        cf.makeCondition("customerPrivateOwnerUserId", "equals", ec.user.userId || "_NA_", true)
                    ].concat(userScope.ownerIds ? is("customerOwnerPartyId", "in", ["_NA_"].concat(userScope.ownerIds)) : []),
                    "and"
                )
            ],
            "or"
        )
    ].concat(partly.length ? is("orderId", "not-in", partly) : [])
}
function serviceOrders(p) {
    const userScope = cs.required()
    const is = (field, operator, value) => factory().makeCondition(field, operator, value)
    const term = String(p.term || "").trim()
    const within = scopeConditions(userScope)
    const conditions = Array.from(within)
    const exactly = term ? exactIds(userScope, term) : []
    let more = false
    if (exactly.length) conditions.push(is("orderId", "in", exactly))
    else {
        if (term) {
            const customers = customersMatching(userScope, term)
            more = customers.length >= customerCap
            const byTerm = [is("orderName", "contains", term).ignoreCase()]
            if (customers.length) byTerm.push(is("customerPartyId", "in", customers))
            conditions.push(factory().makeCondition(byTerm, "or"))
        }
        for (const field of ["customerPartyId", "productStoreId", "salesChannelEnumId", "statusId", "productId"])
            if (!blank(p[field])) conditions.push(is(field, "equals", p[field]))
        if (p.fromDate) conditions.push(is("entryDate", ">=", p.fromDate))
        if (p.thruDate) conditions.push(is("entryDate", "<", p.thruDate))
    }
    // an exact match is shown whatever its status
    const narrowed = conditions.length > within.length
    const list = exactly.length ? "all" : savedLists.includes(p.list) ? p.list : narrowed ? "all" : "open"
    const search = orderFinds.search(list, conditions)
    const orderBy = orderByOf(p.orderByField)
    const fields = ["orderId"].concat(orderBy.map(field => field.replace(/^-/, "")))
    const paged = lib.page(search.query(Array.from(new Set(fields)).join(","), orderBy.join(",")), p, "orders", search.count())
    const pageIds = paged.rows.map(row => row.orderId)
    // each order of the page is checked again: one refused or not read is left out and named in the log
    const inRevision = new Set(statusLabels.revisionHolds(pageIds))
    const due = orderFinds.dueOf(pageIds)
    const partly = orderFinds.partShipped(pageIds)
    const orders = []
    for (const orderId of pageIds) {
        try {
            cs.recordOf(userScope, "order", orderId)
            const row = orderRow(orderId, inRevision.has(orderId))
            if (partly.has(orderId)) row.fulfillmentText = L("Partly shipped")
            row.dueText = due[orderId] ? L("Late, due") + " " + dayText(due[orderId]) : ""
            row.holdsText = Array.from(new Set(holdRows(userScope, orderId).map(hold => hold.typeText))).join(", ")
            orders.push(row)
        } catch (error) {
            ec.logger.error("Customer Service order " + orderId + " of the list was not shown: " + error.message)
        }
    }
    const result = Object.assign(paged, offers(), {
        orders,
        list,
        counts: p.withCounts ? orderFinds.counts(savedLists, conditions) : {},
        exact: exactly.length > 0,
        more: more || search.more,
        message: paged.ordersCount ? "" : L("No order matches")
    })
    delete result.rows
    return result
}
// What the list offers: Hold and Release to the order desk and to an approver of Sales orders, a new order and a copy to who takes
// orders, at the desk or in Sales. Each order's own right is its service's to check.
function offers() {
    const salesAccess = ec.resource.script("component://mr-mantle/service/mantle/sales/SalesAccess.js")
    const salesScope = salesAccess.scope()
    const {anyRead, orderApprove, orderEdit} = salesScope.capabilities
    const desk = salesAccess.deskScope(salesScope)
    return {
        canHold: !!desk || (anyRead && orderApprove),
        canCreate: !!desk || (anyRead && orderEdit),
        // of a new order
        defaultOrganizationPartyId: salesAccess.defaultOrganization(anyRead ? salesScope : desk || salesScope)
    }
}
// An order's row for OrderResults: customer, dates, total, the order, fulfillment and payment states and the next delivery;
// inRevision from the list's one read of its holds (StatusLabels.js revisionHolds), else On hold.
function orderRow(orderId, inRevision = false) {
    const order = one("mantle.order.OrderHeader", {orderId})
    const parts = rows("mantle.order.OrderPart", {orderId})
    const customerIds = Array.from(new Set(parts.map(part => part.customerPartyId).filter(Boolean)))
    const shipments = shipmentsOf(orderId)
    const fulfillment = fulfillmentText(order, shipments)
    const next = shipments
        .filter(row => !["ShipDelivered", "ShipCancelled"].includes(row.statusId) && row.estimatedArrivalDate)
        .sort((a, b) => ms(a.estimatedArrivalDate) - ms(b.estimatedArrivalDate))[0]
    return {
        orderId,
        orderName: order.orderName || "",
        customerPartyId: customerIds[0] || null,
        customerName: customerIds.map(cs.partyName).join(", "),
        otherPartyOrderId: Array.from(new Set(parts.map(part => part.otherPartyOrderId).filter(Boolean))).join(", "),
        storeName: order.productStoreId
            ? one("mantle.product.store.ProductStore", {productStoreId: order.productStoreId})?.storeName
            : "",
        channelText: order.salesChannelEnumId ? cs.enumText(order.salesChannelEnumId) : "",
        entryText: dayText(order.entryDate),
        placedText: dayText(order.placedDate),
        // withheld from a user who does not read order amounts, as the text is
        grandTotal: amountRead() ? order.grandTotal : null,
        currencyUomId: order.currencyUomId,
        totalText: amountRead() ? money(order.grandTotal ?? 0, order.currencyUomId) : withheld(),
        statusId: order.statusId,
        statusText: orderText(order.statusId, {inRevision}),
        statusColor: order.statusId === "OrderHold" ? "warning" : order.statusId === "OrderCancelled" ? "grey-7" : "primary",
        fulfillmentText: fulfillment,
        paymentText: paymentText(orderId, parts),
        nextDeliveryText: next ? dayText(next.estimatedArrivalDate) : "",
        // the carrier's tracking page of that shipment, as ShipmentDetail links it (trackingOf), when it is an https one
        nextDeliveryUrl: next ? lib.httpsUrl(trackingOf(next.shipmentId).find(row => row.trackingUrl)?.trackingUrl) : null,
        url: cs.recordUrl("order", orderId)
    }
}
// The shipments of an order's items (ShipmentItemSource), oldest first.
const shipmentsOf = orderId => orderFacts.factsOf(orderId).shipments
function fulfillmentText(order, shipments) {
    if (!shipments.length) return openOrderStatuses.includes(order.statusId) ? L("Not shipped") : ""
    return L(orderFacts.shipmentsText(shipments))
}
// The invoices billing an order (OrderItemBilling).
const invoiceIdsOf = orderId => orderFacts.factsOf(orderId).invoiceIds
// Paid, not paid or not invoiced: a state, never an amount.
const paymentText = (orderId, parts) =>
    orderFacts.invoicedState(
        orderRecords.receivablesOf(
            invoiceIdsOf(orderId),
            parts.map(part => part.vendorPartyId)
        )
    )

// ===== OrderDetail's Customer Service branch (crosscut §3.6) =====
function orderDetail(p) {
    const userScope = cs.required()
    cs.recordOf(userScope, "order", p.orderId)
    const orderId = String(p.orderId)
    const order = one("mantle.order.OrderHeader", {orderId})
    const parts = rows("mantle.order.OrderPart", {orderId})
    const customerIds = Array.from(new Set(parts.map(part => part.customerPartyId).filter(Boolean)))
    const currencyUomId = order.currencyUomId
    const amounts = amountRead()
    const shipments = shipmentsOf(orderId)
    const sources = rows("mantle.shipment.ShipmentItemSource", {orderId})
    const issued = rows("mantle.product.issuance.AssetIssuance", {orderId})
    const itemRows = rows("mantle.order.OrderItem", {orderId})
        .sort((a, b) => String(a.orderItemSeqId).localeCompare(String(b.orderItemSeqId)))
        .map(item => {
            const shippedQuantity = issued
                .filter(row => row.orderItemSeqId === item.orderItemSeqId)
                .reduce((total, row) => total.add(toDecimal(row.quantity ?? 0)), toDecimal(0))
            const cancelled = toDecimal(item.quantityCancelled ?? 0)
            return {
                orderItemSeqId: item.orderItemSeqId,
                productId: item.productId,
                description: item.productId ? productName(item.productId) : item.itemDescription || "",
                quantityText: quantityText(item.quantity),
                cancelledText: cancelled.isZero() ? "" : quantityText(cancelled),
                // issued in the product's stock unit, shown in the line's
                shippedText: item.productId ? quantityText(lineUnits.of(item).line(shippedQuantity)) : "",
                priceText: amounts ? money(item.unitAmount ?? 0, currencyUomId) : withheld(),
                amountText: amounts ? money(orderFacts.lineTotal(item, currencyUomId), currencyUomId) : withheld(),
                productUrl: item.productId
                    ? "/qapps/CustomerService/Availability/Product360?productId=" + encodeURIComponent(item.productId)
                    : null
            }
        })
    const shipmentRows = shipments.map(shipment => shipmentRow(userScope, shipment, sources))
    const invoiceRows = invoiceIdsOf(orderId)
        .map(invoiceId => find("mantle.account.invoice.InvoiceAndOrganization", {invoiceId, direction: "receivable"})
            .condition("organizationPartyId", "in", cs.vendorIds(userScope)).one())
        .filter(Boolean)
        .map(invoice => invoiceRow(userScope, invoice))
    const confirmation = orderRecords.confirmationOf(orderId, textOf)
    const holds = holdRows(userScope, orderId)
    const recipients = recipientOptions(customerIds)
    return {
        order: {
            orderId,
            orderName: order.orderName || "",
            customerPartyId: customerIds[0] || null,
            customerName: customerIds.map(cs.partyName).join(", "),
            customerUrl: customerIds[0] ? linkOf(userScope, "customer", customerIds[0]) : null,
            organizationName: Array.from(new Set(parts.map(part => part.vendorPartyId)))
                .map(cs.partyName)
                .join(", "),
            statusId: order.statusId,
            statusText: orderText(order.statusId, {orderId: order.orderId}),
            held: order.statusId === "OrderHold" || holds.length > 0,
            entryText: textOf(order.entryDate),
            placedText: textOf(order.placedDate),
            placed: !!order.placedDate,
            customerReference: parts
                .map(part => part.otherPartyOrderId)
                .filter(Boolean)
                .join(", "),
            totalText: amounts ? money(order.grandTotal ?? 0, currencyUomId) : withheld(),
            currencyUomId,
            fulfillmentText: fulfillmentText(order, shipments),
            paymentText: paymentText(orderId, parts)
        },
        holds,
        itemRows,
        shipmentRows,
        invoiceRows,
        moneyRead: moneyRead(),
        amountRead: amounts,
        historyRows: statusHistory(orderId),
        caseRows: casesOf(userScope, "mantle.order.OrderHeader", orderId),
        confirmation,
        recipientOptions: recipients,
        senderOptions: senderOptions(),
        canResend: !!userScope.capabilities.caseEdit && !!order.placedDate && recipients.length > 0,
        canLinkCase: !!userScope.capabilities.caseEdit,
        newCaseUrl: customerIds[0]
            ? "/qapps/CustomerService/Cases/NewCase?customerPartyId=" +
              encodeURIComponent(customerIds[0]) +
              "&orderId=" +
              encodeURIComponent(orderId)
            : null
    }
}
// An order's open holds; a credit hold's type and reason only for a credit reader (that it is a credit hold is a credit
// fact), as find#Customers says "On hold".
function holdRows(userScope, orderId) {
    return rows("mantle.order.OrderHoldReason", {orderId})
        .filter(row => !row.releasedDate)
        .map(row => {
            const shown = row.holdTypeEnumId !== "OhtCredit" || creditRead(userScope)
            return {
                typeText: shown ? cs.enumText(row.holdTypeEnumId) : L("On hold"),
                reasonText: shown ? row.holdComment || "" : withheld(),
                placedText: textOf(row.placedDate)
            }
        })
}
// The order's status changes (the audit log), newest first.
function statusHistory(orderId) {
    return Array.from(
        find("moqui.entity.EntityAuditLog")
            .condition("changedEntityName", "mantle.order.OrderHeader")
            .condition("changedFieldName", "statusId")
            .condition("pkPrimaryValue", orderId)
            .orderBy("-changedDate")
            .limit(30)
            .list()
    ).map(row => ({
        dateText: textOf(row.changedDate),
        fromText: row.oldValueText ? orderText(row.oldValueText) : "",
        toText: orderText(row.newValueText)
    }))
}
// The cases the user sees that are linked to a record (RequestRecord).
function casesOf(userScope, recordEntityName, recordId) {
    const out = []
    for (const link of rows("mantle.request.RequestRecord", {recordEntityName, recordId})) {
        const url = linkOf(userScope, "case", link.requestId)
        if (!url) continue
        const request = one("mantle.request.Request", {requestId: link.requestId})
        out.push({
            requestId: link.requestId,
            requestName: request?.requestName || link.requestId,
            statusText: cs.statusText(request?.statusId),
            open: caseOpenStatuses.includes(request?.statusId),
            linkedText: textOf(link.linkedDate),
            url
        })
    }
    return out
}
// ===== get#OrderRecord =====
// The order record (OrderRecords.js) as Customer Service shows an order: its amounts for amountRead, invoice amounts and payments for
// moneyRead, a credit hold's type and reason for a credit reader, each linked record the user sees with its link.
const orderAudience = userScope => orderId => {
    cs.recordOf(userScope, "order", orderId)
    const url = (kind, id) => linkOf(userScope, kind, id)
    return facts => ({
        amounts: amountRead(),
        trail: !!userScope.capabilities.orderEdit,
        finance: moneyRead(),
        payments: moneyRead(),
        invoices: true,
        invoiceAmounts: moneyRead(),
        credit: creditRead(userScope),
        customerPartyId: facts.parts.find(part => part.customerPartyId)?.customerPartyId || null,
        // of a customer whose page, with all their contacts, the user opens
        customerContact: facts.parts[0]?.customerPartyId ? !!url("customer", facts.parts[0].customerPartyId) : false,
        urlOf: url,
        sees: id => !!url("order", id),
        returns: list => list.filter(row => url("return", row.returnId)),
        cases: id => casesOf(userScope, "mantle.order.OrderHeader", id),
        changes: orderRecords.changesOf,
        confirmation: true,
        newCase: !!userScope.capabilities.caseEdit
    })
}
const orderRecord = p => ({record: orderRecords.read(p, orderAudience(cs.required()))})
// get#OrderPrint: the order as it is now, for a reader of its amounts.
const orderPrint = p => orderRecords.printOf(p.orderId, orderAudience(cs.required()))

// ===== shipments =====
const trackingOf = shipmentId =>
    orderFacts
        .trackingOf([shipmentId])
        .get(shipmentId)
        .map(({arrivalDate, ...row}) => Object.assign(row, {arrivalText: dayText(arrivalDate)}))
function shipmentRow(userScope, shipment, sources) {
    const tracking = trackingOf(shipment.shipmentId)
    return {
        shipmentId: shipment.shipmentId,
        statusText: cs.statusText(shipment.statusId),
        quantityText: quantityText(
            sources
                .filter(row => row.shipmentId === shipment.shipmentId)
                .reduce((total, row) => total.add(toDecimal(row.quantity ?? 0)), toDecimal(0))
        ),
        trackingText: tracking
            .map(row => row.trackingText)
            .filter(Boolean)
            .join(", "),
        trackingUrl: tracking.find(row => row.trackingUrl)?.trackingUrl || null,
        arrivalText: dayText(shipment.estimatedArrivalDate),
        url: linkOf(userScope, "shipment", shipment.shipmentId)
    }
}
// ShipmentDetail's Customer Service branch (crosscut §3.8): items, tracking, packages, the orders and returns it carries
// and the cases linked; no stock action.
function shipmentDetail(p) {
    const userScope = cs.required()
    cs.recordOf(userScope, "shipment", p.shipmentId)
    const shipmentId = String(p.shipmentId)
    const shipment = one("mantle.shipment.Shipment", {shipmentId})
    const {lines: sources, restricted} = cs.shipmentSources(userScope, shipment)
    const quantities = new Map()
    if (restricted)
        for (const line of sources)
            quantities.set(line.productId, (quantities.get(line.productId) || toDecimal(0)).add(line.quantity ?? 0))
    const items = restricted
        ? Array.from(quantities, ([productId, quantity]) => ({productId, quantity}))
        : rows("mantle.shipment.ShipmentItem", {shipmentId})
    const orderIds = Array.from(new Set(sources.map(row => row.orderId).filter(Boolean)))
    const returnIds = Array.from(new Set(sources.map(row => row.returnId).filter(Boolean)))
    const tracking = trackingOf(shipmentId)
    const incoming = cs.isInternal(shipment.toPartyId)
    const customerPartyId = incoming ? shipment.fromPartyId : shipment.toPartyId
    return {
        shipment: {
            shipmentId,
            kindText: incoming ? L("Return from the customer") : L("Shipment to the customer"),
            typeText: cs.enumText(shipment.shipmentTypeEnumId),
            statusText: cs.statusText(shipment.statusId),
            customerName: cs.partyName(customerPartyId),
            customerUrl: linkOf(userScope, "customer", customerPartyId),
            shipText: dayText(shipment.estimatedShipDate),
            arrivalText: dayText(shipment.estimatedArrivalDate),
            trackingText: tracking
                .map(row => row.trackingText)
                .filter(Boolean)
                .join(", "),
            trackingUrl: tracking.find(row => row.trackingUrl)?.trackingUrl || null
        },
        itemRows: items.map(item => ({
            productId: item.productId,
            productName: productName(item.productId),
            quantityText: quantityText(item.quantity)
        })),
        trackingRows: tracking,
        packageRows: restricted ? [] : rows("mantle.shipment.ShipmentPackage", {shipmentId}).map(row => ({
            shipmentPackageSeqId: row.shipmentPackageSeqId,
            weightText: row.weight == null ? "" : quantityText(row.weight) + " " + (row.weightUomId || "")
        })),
        orderRows: orderIds.map(orderId => ({orderId, url: linkOf(userScope, "order", orderId)})),
        returnRows: returnIds.map(returnId => ({
            returnId,
            statusText: cs.statusText(one("mantle.order.return.ReturnHeader", {returnId})?.statusId)
        })),
        caseRows: restricted ? [] : casesOf(userScope, "mantle.shipment.Shipment", shipmentId),
        updateText: updateText(shipment, tracking)
    }
}
// A plain-text delivery update an agent copies into a reply: status, tracking and expected arrival.
function updateText(shipment, tracking) {
    const parts = [L("Shipment") + " " + shipment.shipmentId + ": " + cs.statusText(shipment.statusId)]
    for (const row of tracking)
        if (row.trackingText)
            parts.push([row.carrierName, L("tracking") + " " + row.trackingText, row.trackingUrl].filter(Boolean).join(" · "))
    if (shipment.estimatedArrivalDate) parts.push(L("Expected") + " " + dayText(shipment.estimatedArrivalDate))
    return parts.join("\n")
}

// ===== invoices =====
function invoiceRow(userScope, invoice) {
    const read = moneyRead()
    return {
        invoiceId: invoice.invoiceId,
        statusText: cs.statusText(invoice.statusId),
        dateText: dayText(invoice.invoiceDate),
        dueText: invoice.dueDate == null ? "" : ec.l10n.format(invoice.dueDate, "d MMM yyyy", null, "UTC"),
        totalText: read ? money(invoice.invoiceTotal ?? 0, invoice.currencyUomId) : withheld(),
        unpaidText: read ? money(invoice.unpaidTotal ?? 0, invoice.currencyUomId) : withheld(),
        paid: invoice.statusId === "InvoicePmtRecvd",
        url: linkOf(userScope, "invoice", invoice.invoiceId)
    }
}
// InvoiceDetail's Customer Service branch (crosscut §3.16, F53): the customer-safe header and lines, payment status, the
// orders it bills and the cases linked; amounts and payments only for a holder of ACCOUNTING_VIEW or RECEIVABLE_VIEW; Send a
// copy for a holder of RECEIVABLE_EDIT (Accounting's send#Invoice), a finalized or sent invoice only. No correction.
function invoiceDetail(p) {
    const userScope = cs.required()
    cs.recordOf(userScope, "invoice", p.invoiceId)
    const invoiceId = String(p.invoiceId)
    const invoice = one("mantle.account.invoice.InvoiceAndOrganization", {invoiceId, direction: "receivable"})
    const read = moneyRead()
    const currencyUomId = invoice.currencyUomId
    const lines = rows("mantle.account.invoice.InvoiceItem", {invoiceId})
        .sort((a, b) => String(a.invoiceItemSeqId).localeCompare(String(b.invoiceItemSeqId)))
        .map(item => ({
            invoiceItemSeqId: item.invoiceItemSeqId,
            description: item.description || productName(item.productId) || cs.enumText(item.itemTypeEnumId),
            quantityText: quantityText(item.quantity ?? 1),
            amountText: read ? money(item.amount ?? 0, currencyUomId) : withheld(),
            lineTotalText: read
                ? money(toDecimal(item.quantity ?? 1).multiply(toDecimal(item.amount ?? 0)), currencyUomId)
                : withheld()
        }))
    const orderIds = Array.from(
        new Set(
            rows("mantle.order.OrderItemBilling", {invoiceId})
                .map(row => row.orderId)
                .filter(Boolean)
        )
    )
    const payments = read
        ? rows("mantle.account.payment.PaymentApplication", {invoiceId}).map(row => ({
              appliedText: money(row.amountApplied ?? 0, currencyUomId),
              dateText: dayText(row.appliedDate)
          }))
        : []
    return {
        invoice: {
            invoiceId,
            statusId: invoice.statusId,
            statusText: cs.statusText(invoice.statusId),
            customerName: cs.partyName(invoice.toPartyId),
            customerUrl: linkOf(userScope, "customer", invoice.toPartyId),
            organizationName: cs.partyName(invoice.fromPartyId),
            organizationPartyId: invoice.fromPartyId,
            dateText: dayText(invoice.invoiceDate),
            dueText: invoice.dueDate == null ? "" : ec.l10n.format(invoice.dueDate, "d MMM yyyy", null, "UTC"),
            referenceNumber: invoice.referenceNumber || "",
            paid: invoice.statusId === "InvoicePmtRecvd",
            totalText: read ? money(invoice.invoiceTotal ?? 0, currencyUomId) : withheld(),
            unpaidText: read ? money(invoice.unpaidTotal ?? 0, currencyUomId) : withheld(),
            lastUpdatedStamp: invoice.lastUpdatedStamp
        },
        lineRows: lines,
        paymentRows: payments,
        moneyRead: read,
        orderRows: orderIds.map(orderId => ({orderId, url: linkOf(userScope, "order", orderId)})),
        caseRows: casesOf(userScope, "mantle.account.invoice.Invoice", invoiceId),
        canSendCopy:
            !!userScope.capabilities.invoiceCredit &&
            ec.resource
                .script("component://mr-mantle/service/mantle/ledger/InvoiceBalances.js")
                .issuedStatuses.includes(invoice.statusId)
    }
}

const operations = {serviceOrders, orderDetail, orderRecord, orderPrint, shipmentDetail, invoiceDetail}
;({
    orderRow,
    shipmentsOf,
    invoiceRow,
    casesOf,
    linkOf,
    moneyRead,
    amountRead,
    // P9: ReturnDetail's RMA mail (Returns.js)
    recipientOptions,
    senderOptions,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Customer Service order operation " + op)
        return operations[op](parameters || {})
    }
})
