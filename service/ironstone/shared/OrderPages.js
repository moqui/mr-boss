// The sales order page and its dialogs in Customer Service, Sales and Commerce (OrderPageServices.xml): the order's record of the
// mounting app (OrderPageApps.js, Mantle's OrderRecords.js) with what the page adds: the header's facts, the one first action, what
// More offers, the lines to show of a long order, and the linked records with where each opens.
//
// It reads no order of its own and grants nothing: the record's service checks the app, the user and the order, and what is shown and
// allowed is the record's can. An order the user may not see and an app without a registration answer as a missing order.
// hemp: mr-boss:outline/OrderRecord
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {appOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPageApps.js")
const L = text => ec.l10n.localize(text)

// a longer order shows the first lines of each part until all are asked for
const allLinesUpTo = 30
const firstLines = 20
const firstLinks = 5
const lineFilters = ["all", "open", "short"]
const missing = {orderFound: false}

const no = {shown: false, allowed: false, reason: ""}
const yes = {shown: true, allowed: true, reason: ""}

const call = (service, parameters) => lib.call(service, parameters) || {}
// the reason code of a refused service call, whose errors read "Error: CODE: message"
const codeOf = error => /^(?:Error: )*([A-Z][A-Z0-9_]+):/.exec(String(error?.message ?? error))?.[1] || lib.reasonCode(error)
// The record of an order in an app, whole or with one line alone; an app that is not registered, and a user the app or its orders
// are closed to, is answered as a missing order. Read apart, so that a refusal ends nothing of the caller's.
function recordOf(appRoot, orderId, orderItemSeqId = null) {
    const app = appOf(appRoot)
    if (!app || !orderId) return missing
    try {
        return lib.probe(app.record, Object.assign({appRoot, orderId: String(orderId)}, orderItemSeqId ? {orderItemSeqId} : {}))
    } catch (error) {
        if (!/^(PERMISSION_DENIED|SALES_CONTEXT|[A-Z_]+_UNAVAILABLE)$/.test(codeOf(error) || "")) throw error
        return missing
    }
}
// The copy to print of an order, as the app lets the user read it.
function printOf(appRoot, orderId) {
    const app = appOf(appRoot)
    if (!app) lib.denied("RECORD_UNAVAILABLE", "Order " + (orderId || "") + " is not available")
    return call(app.print, {appRoot, orderId})
}

// ===== links =====
// Where a record of a kind opens in the app, null where the app has no screen for it.
function linksOf(app, context) {
    const routes = context.sharedLinks || {}
    return (kind, id, more = {}) => {
        const [route, name] = app.links[kind] || []
        if (!route || !id || !routes[route]) return null
        const query = Object.entries(Object.assign({[name]: id}, more)).filter(([, value]) => value)
        return context.webBase + "/" + route + "?" + query.map(([key, value]) => key + "=" + encodeURIComponent(value)).join("&")
    }
}
const firstText = values => values.filter(Boolean).join(" · ")
// The records beside the order, by kind: {key, title, total, rows: [{text, note, statusText, url}] first ones, all}.
function linkedOf(record, urlTo, operations) {
    const {order, sales, store} = record
    const kinds = []
    const add = (key, title, rows) => {
        if (rows.length) kinds.push({key, title: L(title), total: rows.length, rows: rows.slice(0, firstLinks), all: rows})
    }
    const orderRow = row => ({
        text: row.orderId,
        note: firstText([row.orderName, row.entryText]),
        statusText: row.statusText,
        url: row.url || urlTo("order", row.orderId)
    })
    add("duplicates", "Same customer reference", (record.duplicates || []).map(orderRow))
    add(
        "changes",
        "Changes",
        (record.changes || []).map(row => ({
            text: row.requestId,
            note: firstText([row.kindText, row.linesText, row.requestedText]),
            statusText: row.stateText,
            url:
                urlTo("change", row.requestId) ||
                (operations.orderChange ? operations.orderChange + encodeURIComponent(row.requestId) : null)
        }))
    )
    add(
        "cases",
        "Cases",
        (record.cases || []).map(row => ({
            text: row.requestId,
            note: row.requestName,
            statusText: row.statusText,
            url: row.url || urlTo("case", row.requestId)
        }))
    )
    add(
        "invoices",
        "Invoices",
        (record.invoices || []).map(row => ({
            text: row.invoiceId,
            note: firstText([row.dateText, row.totalText]),
            statusText: row.statusText,
            url: row.url || urlTo("invoice", row.invoiceId)
        }))
    )
    add(
        "returns",
        "Returns",
        (record.returns || []).map(row => ({
            text: row.returnId,
            note: firstText([row.dateText, row.quantityText]),
            statusText: row.statusText,
            url: row.url || urlTo("return", row.returnId)
        }))
    )
    add(
        "orders",
        "Related orders",
        [order.parentOrder]
            .concat(record.childOrders || [])
            .filter(Boolean)
            .map(orderRow)
    )
    add(
        "opportunity",
        "Opportunity",
        sales?.salesOpportunityId
            ? [
                  {
                      text: sales.opportunityName || sales.salesOpportunityId,
                      note: "",
                      statusText: "",
                      url: urlTo("opportunity", sales.salesOpportunityId)
                  }
              ]
            : []
    )
    add(
        "notices",
        "Notices",
        (store?.notices || []).map(row => ({
            text: row.sourceText,
            note: firstText([row.toText, row.sentText, row.exception ? row.lastError : ""]),
            statusText: row.stateText,
            url: null
        }))
    )
    return kinds
}

// ===== lines =====
// What became of a line, in one text.
function stateOf(line) {
    const said = [
        ["Shipped", line.shippedText],
        ["Packed", line.packedText],
        ["Reserved", line.shippedText || line.packedText ? "" : line.reservedText],
        ["Short", shortOf(line)],
        ["Returned", line.returnedText],
        ["Cancelled", line.cancelledText]
    ]
    return said
        .filter(([, quantity]) => quantity)
        .map(([word, quantity]) => L(word) + " " + quantity)
        .join(", ")
}
// how much of a line is not there: what a picker did not find, else what its reservations wait for
const shortOf = line =>
    line.shortText ||
    (line.reservations || [])
        .map(row => row.notAvailableText)
        .filter(Boolean)
        .join(" + ")
const inFilter = {all: () => true, open: line => !!line.openText, short: line => !!shortOf(line)}
// The parts with the lines to show: all of them up to allLinesUpTo, else the first ones of each part until all are asked for.
function partsOf(record, filter, showAll) {
    const all = record.parts.flatMap(part => part.lines)
    const counts = Object.fromEntries(lineFilters.map(key => [key, all.filter(inFilter[key]).length]))
    const cut = !showAll && counts[filter] > allLinesUpTo
    const parts = record.parts.map(part => {
        const lines = part.lines.filter(inFilter[filter]).map(line => Object.assign({}, line, {stateText: stateOf(line)}))
        const shown = cut ? lines.slice(0, firstLines) : lines
        return Object.assign({}, part, {lines: shown, lineCount: lines.length, hiddenCount: lines.length - shown.length})
    })
    return {parts, lineView: Object.assign({filter, cut}, counts)}
}

// ===== header =====
// The newest shipment that is not cancelled: where it is.
function newestShipment(record, urlTo) {
    const live = record.shipments.filter(row => !["ShipCancelled", "ShipRejected"].includes(row.statusId))
    const newest = live[live.length - 1]
    if (!newest) return {url: null, tracking: false}
    return newest.trackingUrl
        ? {url: newest.trackingUrl, tracking: true}
        : {url: newest.url || urlTo("shipment", newest.shipmentId), tracking: false}
}
// The facts of the header, {key, label, text, url, tracking, main}: those that are main are shown on a phone too.
function factsOf(record, urlTo) {
    const {order} = record
    const shipment = newestShipment(record, urlTo)
    const priorities = record.parts.map(part => part.priorityText).filter(Boolean)
    const short = record.alerts.find(row => row.key === "paymentDifference" && row.under)
    return [
        {key: "total", label: "Total", text: order.totalText, main: true},
        {key: "payment", label: "Payment", text: short ? L("Payment short") : order.paymentText, main: true},
        {
            key: "shipped",
            label: "Shipped",
            text: order.fulfillmentText,
            url: shipment.url,
            tracking: shipment.tracking,
            main: true
        },
        {key: "shipBy", label: "Ship by", text: order.shipByText, main: true},
        {key: "reference", label: "Customer reference", text: order.customerReference},
        {key: "placed", label: order.placed ? "Placed" : "Entered", text: order.placed ? order.placedText : order.entryText},
        {key: "store", label: "Store", text: firstText([order.storeName, order.salesChannelText])},
        {key: "seller", label: "Seller", text: order.organizationName},
        {key: "first", label: "Customer", text: order.firstOrder ? L("First order") : ""},
        {key: "owner", label: "Owner", text: firstText([order.ownerName, order.teamName])},
        {key: "priority", label: "Priority", text: Array.from(new Set(priorities)).join(", ")},
        {key: "kind", label: "Kind", text: order.kindText},
        {key: "quote", label: "Quote", text: record.sales?.acceptedText || ""},
        {key: "external", label: "External ID", text: order.externalId}
    ]
        .filter(row => row.text)
        .map(row => Object.assign({url: null, tracking: false, main: false}, row, {label: L(row.label)}))
}
// What the page offers beside the record's own can, each as can is: a return, a link to a case, a schedule and the like.
function pageCan(app, record, context, urlTo) {
    const {order, can} = record
    const capabilities = context.capabilities || {}
    const returns = record.parts.map(part => part.can.return)
    return Object.assign({}, can, {
        reorder: record.store?.canReorder ? yes : no,
        return:
            (urlTo("newReturn", order.orderId) &&
                capabilities.returns &&
                (returns.find(row => row.allowed) || returns.find(row => row.shown))) ||
            no,
        linkCase: can.newCase.allowed && order.customerPartyId ? yes : no,
        recurring:
            urlTo("recurring", order.orderId) && capabilities.recurrenceManage && order.statusId === "OrderApproved" ? yes : no,
        storedConfirmation: app.storedConfirmation && record.confirmation?.stored && record.amountsShown ? yes : no,
        changeList:
            urlTo("changes", order.orderId) &&
            ["orderChangeRequest", "orderChangeApprove", "orderChangeApply", "orderChange"].some(name => capabilities[name])
                ? yes
                : no,
        changesLog: record.history?.length ? yes : no,
        // ships from is one part's; with several parts each has it in its own menu
        changeFacility: record.parts.length === 1 ? record.parts[0].can.changeFacility : no
    })
}
// The one first action: what the order waits for, else the app's own; "" for a user who may do none of them.
function primaryOf(app, can, draft) {
    if (draft && can.place.shown) return "place"
    if (can.approve.shown) return "approve"
    if (app.primary !== "edit" && can[app.primary]?.allowed) return app.primary
    return can.edit.allowed ? "edit" : can.proposeChange.allowed ? "proposeChange" : ""
}

// ===== the page =====
function page(p) {
    const app = appOf(p.appRoot)
    const record = recordOf(p.appRoot, p.orderId)
    if (!record.orderFound)
        return {orderFound: false, unavailableText: app?.words.unavailable || L("it does not exist, or you may not see it here.")}
    const context = call(app.context, {appRoot: p.appRoot})
    const operations = app.operations ? call(app.operations, {appRoot: p.appRoot}).links || {} : {}
    const urlTo = linksOf(app, context)
    const {order} = record
    const orderId = order.orderId
    const customerPartyId = order.customerPartyId
    const can = pageCan(app, record, context, urlTo)
    const filter = lineFilters.includes(p.lines) ? p.lines : "all"
    const elsewhere = (url, text) => (url ? [{text: L(text), url: url + encodeURIComponent(orderId)}] : [])
    return Object.assign({}, record, partsOf(record, filter, !!p.showAll), {
        can,
        primary: primaryOf(app, can, order.draft),
        facts: factsOf(record, urlTo),
        order: Object.assign({}, order, {customerUrl: order.customerUrl || urlTo("customer", customerPartyId)}),
        shipments: record.shipments.map(row => Object.assign({}, row, {url: row.url || urlTo("shipment", row.shipmentId)})),
        linked: linkedOf(record, urlTo, operations),
        links: {
            newCase: urlTo("newCase", orderId, {customerPartyId}),
            newReturn: urlTo("newReturn", orderId, {customerPartyId}),
            recurring: urlTo("recurring", orderId, {_openDialog: "NewRecurrence"}),
            changes: urlTo("changes", orderId),
            elsewhere: elsewhere(operations.serviceOrder, "Open in Customer Service").concat(
                elsewhere(operations.accountingOrder, "Open in Accounting")
            )
        }
    })
}

const operations = {
    getOrderPage: p => page(p),
    getOrderRecord: p => recordOf(p.appRoot, p.orderId, p.orderItemSeqId),
    getOrderPrint: p => printOf(p.appRoot, p.orderId)
}
;({
    recordOf,
    partsOf,

    execute: (op, parameters) => {
        if (!Object.hasOwn(operations, op)) throw new Error("Unknown order page operation " + op)
        return operations[op](parameters || {})
    }
})
