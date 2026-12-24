// The sales order page and its dialogs in Customer Service, Sales and Commerce (OrderPageServices.xml): the order's record of the
// mounting app (OrderPageApps.js, Mantle's OrderRecords.js) with what the page adds: the header's facts, the one first action, what
// More offers, the lines to show of a long order, and the linked records with where each opens.
//
// It reads no order of its own and grants nothing: the record's service checks the app, the user and the order, and what is shown and
// allowed is the record's can. An order the user may not see and an app without a registration answer as a missing order.
// hemp: mr-boss:outline/OrderRecord
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {appOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPageApps.js")
const labels = () => ec.resource.script("component://mr-mantle/service/mantle/other/StatusLabels.js")
const appAccess = () => ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")
const L = text => ec.l10n.localize(text)

// a longer order shows the first lines of each part until all are asked for
const allLinesUpTo = 30
const firstLines = 20
const firstLinks = 5
const finished = ["OrderCompleted", "OrderCancelled", "OrderRejected"]
const lineFilters = ["all", "open", "short"]
const missing = {orderFound: false}

const no = {shown: false, allowed: false, reason: ""}
const yes = {shown: true, allowed: true, reason: ""}

const call = (service, parameters) => lib.call(service, parameters) || {}
// the reason code of a refused service call, whose errors read "Error: CODE: message"
const codeOf = error => /^(?:Error: )*([A-Z][A-Z0-9_]+):/.exec(String(error?.message ?? error))?.[1] || lib.reasonCode(error)
// The record of an order in an app, with more of its service's parameters (one line alone, the approval's warnings left out); an app
// that is not registered, and a user the app or its orders are closed to, is answered as a missing order. Read apart, so that a
// refusal ends nothing of the caller's.
function recordOf(appRoot, orderId, more = {}) {
    const app = appOf(appRoot)
    if (!app || !orderId) return missing
    try {
        return lib.probe(app.record, Object.assign({appRoot, orderId: String(orderId)}, more))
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

// The confirmation sent again to a user who may send it of an order they see in the app: its record says so, and Mantle's service
// checks the user, their organizations and the address again.
function resendConfirmation(p) {
    const record = recordOf(p.appRoot, p.orderId, {approvalWarnings: false})
    if (!record.orderFound) lib.denied("RECORD_UNAVAILABLE", "Order " + (p.orderId || "") + " is not available")
    const {allowed, shown, reason} = record.can.resendConfirmation
    if (!allowed)
        lib.denied(
            shown ? "CONFIRMATION_REFUSED" : "PERMISSION_DENIED",
            reason || L("You may not send the confirmation of this order")
        )
    return call("mantle.order.OrderConfirmationServices.resend#OrderConfirmation", {
        orderId: p.orderId,
        toAddress: p.toAddress,
        emailAccountId: p.emailAccountId || null,
        note: p.note || null,
        operationKey: p.operationKey
    })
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
// a requested change opens in the app, else in Customer Service for who may open it there
const changeUrl = (row, urlTo, operations) =>
    urlTo("change", row.requestId) ||
    (operations.orderChange ? operations.orderChange + encodeURIComponent(row.requestId) : null)
// The records beside the order, by kind: {key, title, total, rows: [{text, note, statusText, url}] first ones, all}.
function linkedOf(record, urlTo, operations, agreements) {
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
            url: changeUrl(row, urlTo, operations)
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
            note: firstText([row.dateText, row.totalText === L("Withheld") ? "" : row.totalText]),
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
        "agreements",
        "Agreements",
        agreements.map(row => ({
            text: row.description || row.agreementId,
            note: firstText([row.agreementId, row.intervalText]),
            statusText: row.statusText,
            url: urlTo("agreement", row.agreementId)
        }))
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

// The agreements whose prices the order's lines took, for an app with a screen of them and a user who reads them.
function agreementsOf(app, orderId) {
    if (!app.links.agreement) return []
    try {
        return lib.probe("mantle.party.SalesAgreementServices.find#SalesAgreements", {orderId, state: "all", pageSize: 20}).agreementList || []
    } catch (error) {
        if (!codeOf(error)) throw error
        return []
    }
}

// Where else the order opens for the user: what the other apps do with it, such as a shipment, an invoice or a refund, is done there.
const otherApps = [
    ["CustomerService", "Open in Customer Service", "CustomerService/Orders/OrderDetail"],
    ["Sales", "Open in Sales", "Sales/Orders/OrderDetail"],
    ["Warehouse", "Open in Warehouse", "Warehouse/Orders/OrderDetail"],
    ["Accounting", "Open in Accounting", "Accounting/Records/OrderDetail"]
]
const elsewhereOf = (appRoot, orderId, mayOpen) =>
    otherApps
        .filter(([app, , path]) => app !== appRoot && mayOpen(path))
        .map(([app, text, path]) => ({app, text: L(text), url: "/qapps/" + path + "?orderId=" + encodeURIComponent(orderId)}))
// Whether a BOSS screen opens to the user, their screen authorizations read once for the page.
function screenOpener() {
    const {mayOpen, screenAuthz} = appAccess()
    let authzRows = null
    return path => mayOpen(path, (authzRows = authzRows || screenAuthz(Array.from(ec.user.getUserGroupIdSet() || []))))
}

// ===== lines =====
// What became of a line, in one text.
function stateOf(line) {
    const said = [
        ["Shipped", line.shippedText],
        ["Packed", line.packedText],
        // reserved without any stock to pick is short alone
        ["Reserved", line.shippedText || line.packedText || line.reservedText === shortOf(line) ? "" : line.reservedText],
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
function partsOf(record, filter = "all", showAll = false) {
    const all = record.parts.flatMap(part => part.lines)
    const counts = Object.fromEntries(lineFilters.map(key => [key, all.filter(inFilter[key]).length]))
    const cut = !showAll && counts[filter] > allLinesUpTo
    const parts = record.parts.map(part => {
        const lines = part.lines.filter(inFilter[filter]).map(line => Object.assign({}, line, {stateText: stateOf(line)}))
        const shown = cut ? lines.slice(0, firstLines) : lines
        return Object.assign({}, part, {lines: shown, lineCount: lines.length, hiddenCount: lines.length - shown.length})
    })
    return {parts, lineView: Object.assign({filter, cut, filtered: filter !== "all" || counts.all > allLinesUpTo}, counts)}
}
// How an action is offered: "open", "why" for one refused now for a reason of its own, else "" and nothing is drawn. The reason the
// whole order takes no edit is said once, beside Edit.
const offerOf = (one, orderReason) =>
    one?.allowed ? "open" : one?.shown && one.reason && one.reason !== orderReason ? "why" : ""

// ===== the parts' delivery =====
const factRows = rows => rows.filter(row => row[2]).map(([key, label, text, url]) => ({key, label: L(label), text, url: url || null}))
// Whether the order's parts say different things of this, so that each says its own; else the header says it for all of them.
const differing = (record, name) => new Set(record.parts.map(part => part[name] || "")).size > 1
// How the order reaches its customer, a part's block of the page: whom to ask is in the first part's. What the header says is not
// said again.
function deliveryOf(record, part, index) {
    const {order} = record
    const customer = index
        ? []
        : [
              ["contact", "Contact", order.contactName],
              ["email", "Email", [order.emailAddress, order.emailName === order.contactName ? "" : order.emailName].filter(Boolean).join(" · ")]
          ]
    const shipTo = part.shipTo
    return factRows(
        customer.concat([
            ["phone", "Phone", part.phoneText],
            ["shipTo", "Ship to", [shipTo?.text, shipTo?.trustText].filter(Boolean).join(" · ")],
            ["method", "Delivery", [part.carrierName, part.methodText].filter(Boolean).join(" · ")],
            ["facility", "Ships from", part.facilityName],
            ["shipAfter", "Ship after", part.shipAfterText],
            ["shipBy", "Ship by", differing(record, "shipBeforeText") ? part.shipBeforeText : ""],
            ["expectedShip", "Expected to ship", part.estimatedShipText],
            ["expectedDelivery", "Expected to arrive", part.estimatedDeliveryText],
            ["instructions", "Instructions", part.shippingInstructions],
            ["gift", "Gift", part.isGift ? part.giftMessage || L("Yes") : ""],
            ["split", "May ship in parts", part.maySplit === "Y" ? L("Yes") : part.maySplit === "N" ? L("No") : ""],
            ["signature", "Signature", part.signatureText],
            ["priority", "Priority", part.priorityText],
            ["terms", "Payment terms", part.termText],
            ["reference", "Reference", differing(record, "otherPartyOrderId") ? part.otherPartyOrderId : ""]
        ])
    )
}
const partText = (index, count) => ec.resource.expand("Part ${number} of ${count}", "", {number: index + 1, count})
// the block of a part beside the items, where the heading of its lines says more
const deliveryTitle = (index, count) => (count === 1 ? L("Customer and delivery") : partText(index, count))
function partTitle(part, index, count) {
    return [
        partText(index, count),
        // the first words of the address tell the parts apart; the whole of it is among the facts
        part.shipTo?.text.split(", ").slice(0, 2).join(", ") || part.partName,
        part.methodText
    ]
        .filter(Boolean)
        .join(" · ")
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
// The facts of the header, {key, label, text, url, tracking, main}: those that are main are shown on a phone too. That the payments
// are short is said by its alert, and its kind is a fact only of an order that came from a quote.
function factsOf(record, urlTo) {
    const {order} = record
    const shipment = newestShipment(record, urlTo)
    const priorities = record.parts.map(part => part.priorityText).filter(Boolean)
    const short = record.alerts.find(row => row.key === "paymentDifference" && row.under)
    return [
        {key: "total", label: "Total", text: order.totalText, main: true},
        {key: "payment", label: "Payment", text: short ? "" : order.paymentText, main: true},
        {
            key: "shipped",
            label: "Fulfillment",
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
        {key: "kind", label: "Kind", text: order.fromQuote && !record.sales?.acceptedText ? order.kindText : ""},
        {key: "quote", label: "Quote", text: record.sales?.acceptedText || ""},
        {key: "external", label: "External ID", text: order.externalId}
    ]
        .filter(row => row.text)
        .map(row => Object.assign({url: null, tracking: false, main: false}, row, {label: L(row.label)}))
}
// Whether a part takes no edit now, as one approved before the others: it changes by a proposal
const byProposal = part => !part.can.edit.allowed && !finished.includes(part.statusId)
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
        // an order that takes the edit itself in all of its parts needs no proposal, and one of which nothing went is cancelled whole
        proposeChange: can.edit.allowed && !record.parts.some(byProposal) ? no : can.proposeChange,
        cancelRemainder: record.parts.some(part => part.lines.some(line => line.shippedText)) ? can.cancelRemainder : no,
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

// What stands beside the first action: the edit, or the proposal of a change for an order that takes none or beside its edit where one
// part takes none, or "why" for an edit that is refused now; nothing of an order that ended.
function secondOf(can, primary, order) {
    if (primary === "edit") return can.proposeChange.allowed ? "proposeChange" : ""
    if (primary === "proposeChange") return ""
    return can.edit.allowed ? "edit" : can.proposeChange.allowed ? "proposeChange" : can.edit.shown && !finished.includes(order.statusId) ? "why" : ""
}
// The stages of the order for the status bar, with its words: one that is held or ended stands after the last one it reached.
function stagesOf(order) {
    const stages = ["OrderOpen", "OrderPlaced", "OrderApproved", "OrderCompleted"]
    const {statusId} = order
    if (!stages.includes(statusId)) {
        const reached = order.approvedText ? 3 : order.placed ? 2 : 1
        if (["OrderCancelled", "OrderRejected"].includes(statusId)) stages.splice(reached, stages.length, statusId)
        else if (["OrderBeingChanged", "OrderRequested", "OrderProposed"].includes(statusId)) stages.splice(0, 1, statusId)
        else stages.splice(statusId === "OrderSent" ? 3 : reached, 0, statusId)
    }
    return {statusIds: stages, labels: Object.assign(labels().statusLabels("salesOrder"), {[statusId]: order.statusText})}
}
// The record's alerts as the page draws them: each with the hold, payment and part it is about and the note of who can do something
// about it when the reader cannot. An action stands once: at the alert it belongs to rather than at the one that
// says the order is late, and not again where it is the page's first action.
function alertsOf(record, primary, elsewhere) {
    const open = record.approval.requirements.filter(row => row.state !== "approved")
    const approver = open.length
        ? open.map(row => [row.ruleText, row.approverText].filter(Boolean).join(": ")).join("; ")
        : L("An order approver approves it")
    // what another app does with the order or its payment opens there, for who has that app
    const urlOf = (alert, payment) =>
        alert.action === "createShipment"
            ? elsewhere.find(row => row.app === "Warehouse")?.url
            : ["lookup", "recordOutcome"].includes(alert.action)
              ? payment?.url
              : null
    const same = (a, b) => ["action", "orderHoldReasonId", "paymentId"].every(name => (a[name] || null) === (b[name] || null))
    return record.alerts.map(alert => {
        const hold = record.holds.find(row => row.orderHoldReasonId === alert.orderHoldReasonId) || null
        const repeated =
            alert.key === "late" && record.alerts.some(row => row !== alert && row.action === alert.action && same(row, alert))
        const payment = record.payments.find(row => row.paymentId === alert.paymentId) || null
        const url = urlOf(alert, payment)
        const nowhere = !url && ["createShipment", "lookup", "recordOutcome"].includes(alert.action)
        const action = alert.action === primary || repeated || nowhere ? null : alert.action
        const partIndex = Math.max(record.parts.findIndex(row => row.orderPartSeqId === alert.orderPartSeqId), 0)
        const {confirmAddress} = record.parts[partIndex].can
        const notes = {
            hold: hold?.releaserText,
            approval: record.can.approve.allowed ? "" : approver,
            address: confirmAddress.allowed ? "" : confirmAddress.reason
        }
        return Object.assign({}, alert, {
            action,
            url,
            hold,
            part: record.parts[partIndex],
            payment: payment || (action === "authorize" ? record.payments.find(row => row.can.authorize.allowed) : null),
            note: notes[alert.key] || ""
        })
    })
}
// A change of the order somebody asked for that nobody has applied or refused yet, a cancellation too: said above the order, so that no
// one ships or edits it unaware. A store's changes are its open ones and have no state.
function changeAlerts(record, urlTo, operations) {
    if (finished.includes(record.order.statusId)) return []
    return (record.changes || [])
        .filter(row => !row.state || ["requested", "needsInfo", "approved"].includes(row.state))
        .map(row => {
            const url = changeUrl(row, urlTo, operations)
            return {
                key: "change",
                level: "info",
                text: L("Change requested") + ": " + firstText([row.kindText, row.linesText]),
                note: firstText([row.requestId, row.stateText, row.requestedText]),
                action: url ? "openChange" : null,
                url
            }
        })
}
// The totals to show under the lines, the kinds that come to nothing left out: the total alone for a reader without the amounts.
function totalRows(record) {
    const {totals} = record
    const nothing = ec.l10n.formatCurrency(0, record.order.currencyUomId)
    return [
        ["Products", totals.productText],
        ["Discounts", totals.discountText],
        ["Shipping", totals.shippingText],
        ["Tax", totals.taxText]
    ]
        .filter(([, text]) => record.amountsShown && text !== nothing)
        .concat([["Total", record.order.totalText]])
        .map(([label, text]) => ({label: L(label), text}))
}
// The payments with where each opens in Accounting, for who works them there.
function paymentRows(record, mayOpen) {
    const linked = record.payments.length && mayOpen("Accounting/Payments/PaymentDetail")
    return record.payments.map(row => {
        const {can} = row
        const url = linked
            ? call("ironstone.commons.PaletteServices.get#RecordLink", {
                  recordEntityName: "mantle.account.payment.Payment",
                  id: row.paymentId
              }).url || null
            : null
        return Object.assign({}, row, {
            url,
            // what the gateway said, unless it is only the payment's state again
            gatewayText: row.gatewayText === row.statusText ? "" : row.gatewayText,
            mayAuthorize: can.authorize.allowed,
            mayChange: can.change.allowed,
            menu: can.change.allowed || can.authorize.allowed || !!row.gatewayHistory.length || !!url
        })
    })
}
// How many files the order has, and whether the user may add one.
function filesOf(orderId) {
    try {
        const found = lib.probe("ironstone.shared.RecordFilesServices.get#RecordFiles", {
            recordEntityName: "mantle.order.OrderHeader",
            recordId: orderId,
            limit: 1
        })
        return {count: Number(found.fileCount || 0), canUpload: !!(found.hasContent && found.canUpload)}
    } catch (error) {
        ec.logger.warn("The files of order " + orderId + " were not counted: " + error.message)
        return {count: 0, canUpload: false}
    }
}
// What a part's own menu has: its terms, which the order's menu has where there is one part, and its shipment and its invoice, whose
// confirmations name the part of several.
function partMenu(offers, index, count) {
    const several = count > 1
    const asked = (ofPart, ofOrder) => (several ? ec.resource.expand(ofPart, "", {part: partText(index, count)}) : L(ofOrder))
    const open = {
        terms: several && offers.terms === "open",
        ship: offers.createShipment === "open",
        invoice: offers.createInvoice === "open"
    }
    return Object.assign(open, {
        any: Object.values(open).some(Boolean),
        shipText: asked(
            "${part}: create a shipment of what is left to ship of it? Warehouse picks and packs it.",
            "Create a shipment of what is left to ship? Warehouse picks and packs it."
        ),
        invoiceText: asked(
            "${part}: create an invoice of what is not invoiced yet of it, shipped or not? It is a draft until Accounting finalizes it.",
            "Create an invoice of what is not invoiced yet, shipped or not? It is a draft until Accounting finalizes it."
        )
    })
}
// The parts as the page draws them: what each action is, the delivery's facts, and what a line's menu has.
function pageParts(record, parts, can) {
    const orderReason = can.edit.reason
    const open = record.parts.flatMap(part => part.lines).filter(line => line.openText)
    const shipped = record.parts.some(part => part.lines.some(line => line.shippedText))
    const several = record.parts.length > 1
    return parts.map((part, index) => {
        const settled = byProposal(part)
        const offers = Object.fromEntries(Object.entries(part.can).map(([name, one]) => [name, offerOf(one, orderReason)]))
        const lines = part.lines.map(line => {
            const last = !shipped && open.length === 1 && open[0].orderItemSeqId === line.orderItemSeqId
            const propose = settled && can.proposeChange.allowed && !!line.productId
            const returned = can.return.allowed && !!line.shippedText
            return Object.assign({}, line, {
                propose,
                returned,
                mayDelete: line.can.delete.allowed,
                mayClose: line.can.close.allowed && !line.can.delete.allowed,
                menu: propose || returned || line.can.delete.allowed || line.can.close.allowed,
                closeText: last
                    ? L("Cancel what is left of this line? It is the last one with something left, so the order is cancelled.")
                    : L("Cancel what is left of this line?")
            })
        })
        return Object.assign({}, part, {
            index,
            offers,
            lines,
            title: several ? partTitle(part, index, record.parts.length) : "",
            deliveryTitle: deliveryTitle(index, record.parts.length),
            headed: several,
            menu: partMenu(offers, index, record.parts.length),
            facts: deliveryOf(record, part, index)
        })
    })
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
    const primary = primaryOf(app, can, order.draft)
    const filter = lineFilters.includes(p.lines) ? p.lines : "all"
    const {parts, lineView} = partsOf(record, filter, !!p.showAll)
    const mayOpen = screenOpener()
    const elsewhere = elsewhereOf(p.appRoot, orderId, mayOpen)
    const payments = paymentRows(record, mayOpen)
    const alerts = alertsOf(Object.assign({}, record, {payments}), primary, elsewhere).concat(
        changeAlerts(record, urlTo, operations)
    )
    return Object.assign({}, record, {
        can,
        primary,
        second: secondOf(can, primary, order),
        stages: stagesOf(order),
        facts: factsOf(record, urlTo),
        alerts,
        parts: pageParts(record, parts, can),
        lineView,
        addLines: offerOf(
            record.parts.map(part => part.can.addLine).find(row => row.allowed) || record.parts[0]?.can.addLine,
            can.edit.reason
        ),
        // where its alert offers one, the box of the payments does not offer it again
        addPayment: can.addPayment.allowed && !alerts.some(alert => alert.action === "addPayment"),
        payments,
        totalRows: totalRows(record),
        paymentTotals: [
            [L("Paid"), order.paidText],
            [L("Still open"), order.unpaidText]
        ]
            .filter(([, text]) => text)
            .map(([label, text]) => ({label, text})),
        files: filesOf(orderId),
        order: Object.assign({}, order, {customerUrl: order.customerUrl || urlTo("customer", customerPartyId)}),
        shipments: record.shipments.map(row => Object.assign({}, row, {url: row.url || urlTo("shipment", row.shipmentId)})),
        linked: linkedOf(record, urlTo, operations, agreementsOf(app, orderId)),
        links: {
            newCase: urlTo("newCase", orderId, {customerPartyId}),
            newReturn: urlTo("newReturn", orderId, {customerPartyId}),
            recurring: urlTo("recurring", orderId, {_openDialog: "NewRecurrence"}),
            changes: urlTo("changes", orderId),
            elsewhere
        }
    })
}

const operations = {
    getOrderPage: p => page(p),
    getOrderRecord: p => recordOf(p.appRoot, p.orderId, {orderItemSeqId: p.orderItemSeqId || null}),
    getOrderPrint: p => printOf(p.appRoot, p.orderId),
    resendConfirmation
}
;({
    recordOf,
    partsOf,

    execute: (op, parameters) => {
        if (!Object.hasOwn(operations, op)) throw new Error("Unknown order page operation " + op)
        return operations[op](parameters || {})
    }
})
