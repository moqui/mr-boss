// Purchasing's purchase order reads (design-purchasing §6 PurchaseOrders and OrderDetail; impl-purchasing P3, §2): the
// PurchaseOrders list with ordered, received, billed and balance kept apart, the OrderDetail of one purchase order (its
// facts and alerts, holds, lines with what was received, accepted and billed, history from the audit log, stored documents, emails,
// approval decisions and the actions the user's capabilities and the order's status allow), Home's draft and unsent counts
// and work rows, the bulk approval and close with a result per order, and the order drop-downs (products, cost centres). The
// writes are the Mantle services (mantle.order.PurchaseServices, OrderServices), which check their permissions and the
// organization again. An amount (a supplier's price) shows only to a user who works the orders or reads supplier prices or
// the books; anyone else sees it withheld (§2).
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const lineUnits = ec.resource.script("component://mr-mantle/service/mantle/order/LineUnits.js")
const purchasing = ec.resource.script("component://mr-boss/service/ironstone/purchasing/Purchasing.js")
// a purchase order's status in Purchasing's words, the same on its chip, its views, its history and its progress
// (mr-mantle StatusLabels.js purchaseOrder): Draft, Awaiting approval, On hold or In revision, never "Placed by Customer"
const statusLabels = ec.resource.script("component://mr-mantle/service/mantle/other/StatusLabels.js")
const orderLabel = (statusId, context) => statusLabels.statusLabel(statusId, "purchaseOrder", context)
const itemKinds = ec.resource.script("component://mr-mantle/service/mantle/order/OrderItemKinds.js")
const notChanged = ec.resource.script("component://mr-boss/service/ironstone/shared/NotChanged.js")
const {find, one, rows, denied} = lib

const ORDER = "mantle.order.OrderHeader",
    ITEM = "mantle.order.OrderItem"
const choiceLimit = 30
const quoteStatuses = ["OrderRequested", "OrderProposed"]
const openStatuses = ["OrderApproved", "OrderSent", "OrderProcessing", "OrderHold"]
const closedStatuses = ["OrderCompleted", "OrderCancelled", "OrderRejected"]
// the list's views (design §6 PurchaseOrders), received not billed with bills (P6) and drop-ship with drop-ship (P7); a view of
// one status says StatusLabels.js purchaseOrder's word, as a literal so that the module stays inert
const views = {
    draft: {label: ec.l10n.localize("Draft"), statuses: ["OrderOpen"]},
    approval: {label: ec.l10n.localize("Awaiting approval"), statuses: ["OrderPlaced"]},
    unsent: {label: ec.l10n.localize("Approved, not sent"), statuses: ["OrderApproved"]},
    open: {label: ec.l10n.localize("Open"), statuses: openStatuses},
    // P5: the open orders with a stock line past its due date and something still to come (Receipts.js lateOrderIds)
    late: {label: ec.l10n.localize("Late"), statuses: openStatuses, late: true},
    held: {label: ec.l10n.localize("On hold"), statuses: ["OrderHold"]},
    closed: {label: ec.l10n.localize("Closed"), statuses: closedStatuses},
    // P6: an order with an accepted receipt no bill covers yet (the receipt names no bill)
    unbilled: {
        label: ec.l10n.localize("Received, not billed"),
        statuses: openStatuses.concat(["OrderCompleted"]),
        unbilledReceipts: true
    },
    // P7: the drop-ship orders whose supplier's delivery is still to be confirmed (open, with a line linked to a customer line)
    dropship: {
        label: ec.l10n.localize("Drop-ship, delivery pending"),
        statuses: ["OrderPlaced"].concat(openStatuses),
        dropShip: true
    }
}
const statusColors = {
    OrderOpen: "grey-8",
    OrderPlaced: "warning",
    OrderApproved: "primary",
    OrderSent: "positive",
    OrderProcessing: "primary",
    OrderHold: "negative",
    OrderCompleted: "positive",
    OrderCancelled: "grey-8",
    OrderRejected: "negative"
}
const {blank, enumText, statusText, quantityText, dec} = ec.resource.script(
    "component://framework/service/org/moqui/ScriptLib.js"
)
// the types of an order's files that show its purchase prices
const {pricedTypeIds} = ec.resource.script("component://mr-mantle/service/mantle/order/OrderFiles.js")
// a supplier's charges on an order (PurchaseOrders.js)
const chargeTypes = ["ItemShipping", "ItemFee", "ItemMiscCharge"]
// Whether a line buys something that is received or accepted: a product, or a line of a product's type without one. Charges, tax and
// discounts are not.
const isGoods = item => {
    const type = item.itemTypeEnumId || "ItemProduct"
    if (chargeTypes.includes(type) || itemKinds.kindOf(item) !== "product") return false
    return !!item.productId || !!one("moqui.basic.EnumGroupMember", {enumGroupEnumId: "EngItemsProduct", enumId: type})
}
const sumBy = (list, key, value) => {
    const sums = {}
    for (const row of list) sums[key(row)] = (sums[key(row)] || toDecimal(0)).add(value(row))
    return sums
}
// Whether the user sees a purchase order's amounts: a buyer, an approver, a supplier-price reader or a finance reader.
const amountsVisible = can => !!(can.buy || can.approve || can.orderApprove || can.supplierPriceRead || can.financialRead)
const money = (value, currencyUomId) =>
    value == null ? "" : ec.l10n.formatCurrency(lib.money(value, currencyUomId), currencyUomId)

// The internal organizations a list may show (the user's, or every one for the administrator with none active).
function buyerIdsOf(userScope) {
    return userScope.ownerIds || ec.resource.script("component://mr-mantle/service/mantle/party/Households.js").businessIds()
}
const internalIds = () => rows("mantle.party.PartyRole", {roleTypeId: "OrgInternal"}).map(row => row.partyId)
// A find of the purchase parts of the buyers: an internal customer, a vendor that is not internal, no quote.
function purchaseFind(buyers) {
    const factory = ec.entity.conditionFactory
    return (
        find("mantle.order.OrderHeaderAndPart")
            .condition("customerPartyId", "in", buyers.length ? buyers : ["_NA_"])
            .condition("vendorPartyId", "not-in", internalIds())
            .condition("statusId", "not-in", quoteStatuses)
            // P12 (F-P11-8): a supplier quote never placed (declined, not awarded) is a quote, not a purchase order; an awarded
            // quote is placed, a purchase order like any other
            .condition(
                factory.makeCondition(
                    [
                        factory.makeCondition("supplierQuote", "is-null", null),
                        factory.makeCondition("supplierQuote", "not-equals", "Y"),
                        factory.makeCondition("placedDate", "is-not-null", null)
                    ],
                    "or"
                )
            )
    )
}

// The orders of the newest 500 of a find's lines by a date: an id's order is not the orders' order once the ids grow a digit.
function newestOrderIds(query, dateField) {
    const lines = Array.from(
        query
            .selectField("orderId," + dateField)
            .orderBy("-" + dateField + ",-orderId")
            .limit(2500)
            .list()
    )
    return [...new Set(lines.map(row => row.orderId))].slice(0, 500)
}
// ===== the list =====
// find#PurchaseOrders: one page of the purchase orders of the user's organizations, by view, supplier, status, facility and
// text, newest first, each with its supplier, due date, total, ordered and received quantities, billed and balance.
function findOrders(p) {
    const userScope = purchasing.required()
    if (!userScope.capabilities.listRead) denied("PERMISSION_DENIED", ec.l10n.localize("Purchase orders are not available"))
    let buyers = buyerIdsOf(userScope)
    if (!blank(p.organizationPartyId)) {
        if (!purchasing.owns(userScope, p.organizationPartyId))
            denied("RECORD_UNAVAILABLE", ec.l10n.localize("The organization is not available"))
        buyers = [String(p.organizationPartyId)]
    }
    const factory = ec.entity.conditionFactory
    const asked = Object.hasOwn(views, p.view || "") ? views[p.view] : null
    // the orders a view names by what is about them, read once: null for a view that needs its statuses alone
    const named = new Map()
    const idsOf = view => {
        if (!named.has(view)) named.set(view, readIds(view))
        return named.get(view)
    }
    const readIds = view => {
        if (view.late)
            return ec.resource
                .script("component://mr-boss/service/ironstone/purchasing/Receipts.js")
                .lateOrderIds(userScope, buyers)
        // P6: the orders of the buyers' accepted receipts that name no bill (the newest 500)
        if (view.unbilledReceipts)
            return newestOrderIds(
                find("mantle.product.receipt.AssetReceipt")
                    .condition("invoiceId", "is-null", null)
                    .condition("orderId", "is-not-null", null)
                    .condition("quantityAccepted", "greater", 0),
                "receivedDate"
            )
        // P7: the orders with a drop-ship line (OrderItem.salesOrderId), the newest 500
        if (view.dropShip) return newestOrderIds(find(ITEM).condition("salesOrderId", "is-not-null", null), "lastUpdatedStamp")
        return null
    }
    // a find for the count and another for the page (a find is used once)
    const build = (view = asked) => {
        let query = purchaseFind(buyers)
        if (view) {
            query = query.condition("statusId", "in", view.statuses)
            const ids = idsOf(view)
            if (ids) query = query.condition("orderId", "in", ids.length ? ids : ["_NA_"])
        }
        if (!blank(p.statusId)) query = query.condition("statusId", String(p.statusId))
        if (!blank(p.vendorPartyId)) query = query.condition("vendorPartyId", String(p.vendorPartyId))
        if (!blank(p.facilityId)) query = query.condition("facilityId", String(p.facilityId))
        if (!blank(p.text))
            query = query.condition(
                factory.makeCondition(
                    ["orderId", "orderName", "otherPartyOrderId", "externalId"].map(field =>
                        factory.makeCondition(field, "contains", String(p.text).trim()).ignoreCase()
                    ),
                    "or"
                )
            )
        return query
    }
    const paged = lib.page(build().orderBy("-entryDate").orderBy("-orderId"), p, "orderRows", build().count(), {
        noLimitCap: purchasing.exportCap
    })
    const pageRows = paged.rows
    const orderIds = pageRows.map(row => row.orderId)
    const names = lib.partyNames(pageRows.flatMap(row => [row.vendorPartyId, row.customerPartyId]))
    const items = orderIds.length ? Array.from(find(ITEM).condition("orderId", "in", orderIds).list()) : []
    const receipts = orderIds.length
        ? Array.from(find("mantle.product.receipt.AssetReceipt").condition("orderId", "in", orderIds).list())
        : []
    const billings = orderIds.length
        ? Array.from(find("mantle.order.OrderItemBilling").condition("orderId", "in", orderIds).list())
        : []
    const ordered = sumBy(
        items.filter(item => isGoods(item) && !item.parentItemSeqId),
        row => row.orderId,
        row => dec(row.quantity)
    )
    // receipts are in stock units, the lines each in their own
    const itemOf = new Map(items.map(item => [item.orderId + ":" + item.orderItemSeqId, item]))
    const receivedOf = row =>
        lineUnits
            .of(itemOf.get(row.orderId + ":" + row.orderItemSeqId))
            .line(dec(row.quantityAccepted).add(dec(row.quantityRejected)))
    // a service is accepted, not received
    const accepted = orderIds.length
        ? Array.from(find("mantle.order.purchase.ServiceAcceptance").condition("orderId", "in", orderIds).list())
        : []
    const received = sumBy(
        [...receipts, ...accepted],
        row => row.orderId,
        row => (row.acceptedQuantity != null ? dec(row.acceptedQuantity) : receivedOf(row))
    )
    // what each part of a line came to when it was billed (get#OrderDisplayInfo adds them the same way)
    const currencyOf = new Map(pageRows.map(row => [row.orderId, row.currencyUomId]))
    const billed = sumBy(
        billings,
        row => row.orderId,
        row => dec(row.partAmount ?? lib.money(dec(row.quantity).multiply(dec(row.amount)), currencyOf.get(row.orderId)))
    )
    const due = {}
    for (const item of items)
        if (item.requiredByDate && (!due[item.orderId] || lib.ms(item.requiredByDate) < lib.ms(due[item.orderId])))
            due[item.orderId] = item.requiredByDate
    const showAmounts = amountsVisible(userScope.capabilities)
    // a held order held only for its revision reads In revision, read once for the page
    const inRevision = new Set(
        statusLabels.revisionHolds(pageRows.filter(row => row.statusId === "OrderHold").map(row => row.orderId))
    )
    const orderRows = pageRows.map(row => {
        const currency = row.currencyUomId
        const billedAmount = billed[row.orderId] || toDecimal(0)
        return {
            orderId: row.orderId,
            orderName: row.orderName || "",
            // the revision shown, which the list's bulk approval decides (bulk#PurchaseOrderActions orderRevisions)
            orderRevision: row.orderRevision == null ? 1 : Number(row.orderRevision),
            supplierPartyId: row.vendorPartyId,
            supplierName: names[row.vendorPartyId] || row.vendorPartyId,
            organizationName: names[row.customerPartyId] || row.customerPartyId,
            statusId: row.statusId,
            statusText: orderLabel(row.statusId, {inRevision: inRevision.has(row.orderId)}),
            statusColor: statusColors[row.statusId] || "grey-8",
            entryText: lib.dateText(row.entryDate),
            dueText: lib.dateText(due[row.orderId] || row.estimatedDeliveryDate) || "",
            orderedText: quantityText(ordered[row.orderId] || 0),
            receivedText: quantityText(received[row.orderId] || 0),
            totalText: showAmounts ? money(row.grandTotal, currency) : ec.l10n.localize("Withheld"),
            billedText: showAmounts ? money(billedAmount, currency) : ec.l10n.localize("Withheld"),
            balanceText: showAmounts ? money(dec(row.grandTotal).subtract(billedAmount), currency) : ec.l10n.localize("Withheld")
        }
    })
    const result = Object.assign({}, paged, {
        orderRows,
        viewLabel: asked ? asked.label : "All",
        // how many each view has within what is asked for; "" is all
        counts: p.withCounts
            ? Object.fromEntries([["", null], ...Object.entries(views)].map(([key, view]) => [key, build(view).count()]))
            : null
    })
    delete result.rows
    return result
}

// ===== one order =====
// The order's changes in the audit log of the fields its history shows, newest first, the latest 200.
const auditFields = {
    statusId: "Status",
    orderRevision: "Revision",
    productId: "Product",
    quantity: "Quantity",
    unitAmount: "Price",
    quantityUomId: "Unit",
    quantityCancelled: "Cancelled",
    itemDescription: "Description",
    requiredByDate: "Required by",
    costCenterId: "Cost centre"
}
function auditLogs(orderId) {
    return Array.from(
        find("moqui.entity.EntityAuditLog")
            .condition("changedEntityName", "in", [ORDER, ITEM])
            .condition("pkPrimaryValue", orderId)
            .condition("changedFieldName", "in", Object.keys(auditFields))
            .orderBy("-changedDate")
            .limit(200)
            .list()
    )
}
// The order's history from its audit logs; a price change is withheld from a user who may not see amounts.
function auditRows(logs, showAmounts) {
    const fieldLabels = auditFields
    const users = {}
    for (const userId of new Set(logs.map(row => row.changedByUserId).filter(Boolean)))
        users[userId] = one("moqui.security.UserAccount", {userId})?.userFullName || userId
    const valueOf = (field, value) =>
        value == null
            ? ""
            : field === "statusId"
              ? orderLabel(value)
              : field === "requiredByDate"
                ? lib.dateText(value)
                : String(value)
    return logs.map(row => ({
        changedText: lib.dateText(row.changedDate),
        whatText:
            (row.changedEntityName === ITEM ? "Line " + row.pkSecondaryValue + " " : "") + fieldLabels[row.changedFieldName],
        fromText:
            row.changedFieldName === "unitAmount" && !showAmounts
                ? ec.l10n.localize("Withheld")
                : valueOf(row.changedFieldName, row.oldValueText),
        toText:
            row.changedFieldName === "unitAmount" && !showAmounts
                ? ec.l10n.localize("Withheld")
                : valueOf(row.changedFieldName, row.newValueText),
        byText: users[row.changedByUserId] || ""
    }))
}
// The stages of the order's progress strip, which checks those before the current one: on the way, every stage; an order
// that left it (cancelled, rejected, held) shows the stages its status history reached, then where it is (PUR-UI-003).
const stages = ["OrderOpen", "OrderPlaced", "OrderApproved", "OrderSent", "OrderCompleted"]
// The status changes are the order's audit logs the history reads (auditLogs).
function stageStatusIds(logs, statusId) {
    if (stages.includes(statusId)) return stages.join(",")
    const reached = new Set(["OrderOpen"])
    for (const row of logs)
        if (row.changedEntityName === ORDER && row.changedFieldName === "statusId") reached.add(row.newValueText)
    return stages
        .filter(stage => reached.has(stage))
        .concat([statusId])
        .join(",")
}
// get#OrderDetail: one purchase order the user may work with, and what they may do with it.
function detail(p) {
    const userScope = purchasing.required()
    const record = purchasing.recordOf(userScope, "order", p.orderId)
    const can = userScope.capabilities
    const orderId = record.recordId
    const order = one(ORDER, {orderId})
    const part = rows("mantle.order.OrderPart", {orderId})[0]
    const currency = order.currencyUomId
    const showAmounts = amountsVisible(can)
    const names = lib.partyNames([part.vendorPartyId, part.customerPartyId])
    const statusId = order.statusId
    const items = rows(ITEM, {orderId})
        .filter(item => !item.parentItemSeqId)
        .sort((a, b) => String(a.orderItemSeqId).localeCompare(String(b.orderItemSeqId)))
    const products = {}
    for (const productId of new Set(items.map(item => item.productId).filter(Boolean)))
        products[productId] = one("mantle.product.Product", {productId})
    const receipts = rows("mantle.product.receipt.AssetReceipt", {orderId})
    const acceptances = rows("mantle.order.purchase.ServiceAcceptance", {orderId})
    const billings = rows("mantle.order.OrderItemBilling", {orderId})
    const costCenters = lib.partyNames(items.map(item => item.costCenterId))
    const stockTypes = ["PtAsset", "PtDigitalAsset", "PtAssetUse", "PtPickAssembly"]
    const itemRows = items.map(item => {
        const product = item.productId ? products[item.productId] : null
        // receipts are in stock units, the line in its own
        const receivedQuantity = lineUnits.of(item).line(
            receipts
                .filter(row => row.orderItemSeqId === item.orderItemSeqId)
                .reduce((sum, row) => sum.add(dec(row.quantityAccepted)).add(dec(row.quantityRejected)), toDecimal(0))
        )
        const acceptedQuantity = acceptances
            .filter(row => row.orderItemSeqId === item.orderItemSeqId)
            .reduce((sum, row) => sum.add(dec(row.acceptedQuantity)), toDecimal(0))
        const billedQuantity = billings
            .filter(row => row.orderItemSeqId === item.orderItemSeqId)
            .reduce((sum, row) => sum.add(dec(row.quantity)), toDecimal(0))
        const service = !!product && !stockTypes.includes(product.productTypeEnumId)
        const done = service ? acceptedQuantity : receivedQuantity
        const open = dec(item.quantity).subtract(done)
        return {
            orderItemSeqId: item.orderItemSeqId,
            lastUpdatedStamp: item.lastUpdatedStamp,
            productId: item.productId || "",
            productText: product ? (product.pseudoId || product.productId) + " · " + (product.productName || "") : "",
            // the description when it says more than the product's name (create#OrderItem copies the name)
            description: product && item.itemDescription === product.productName ? "" : item.itemDescription || "",
            quantity: item.quantity,
            quantityText: quantityText(item.quantity),
            unitText: item.quantityUomId
                ? one("moqui.basic.Uom", {uomId: item.quantityUomId})?.abbreviation || item.quantityUomId
                : "",
            quantityUomId: item.quantityUomId || "",
            cancelledText:
                item.quantityCancelled && !dec(item.quantityCancelled).isZero() ? quantityText(item.quantityCancelled) : "",
            itemTypeEnumId: item.itemTypeEnumId || "ItemProduct",
            // a charge of the supplier's (freight, a fee): nothing is received for it
            isCharge: chargeTypes.includes(item.itemTypeEnumId),
            kindText: ["ItemProduct", "ItemInventory", "ItemServiceProduct"].includes(item.itemTypeEnumId || "ItemProduct")
                ? ""
                : enumText(item.itemTypeEnumId),
            receivedText: service || !isGoods(item) ? "" : quantityText(receivedQuantity),
            acceptedText: service ? quantityText(acceptedQuantity) : "",
            billedText: quantityText(billedQuantity),
            billedQuantity,
            doneQuantity: done,
            openText: quantityText(open.compare(0) > 0 ? open : 0),
            unitAmount: showAmounts ? item.unitAmount : null,
            priceText: showAmounts ? money(item.unitAmount, currency) : ec.l10n.localize("Withheld"),
            amountText: showAmounts
                ? money(dec(item.quantity).multiply(dec(item.unitAmount)), currency)
                : ec.l10n.localize("Withheld"),
            requiredText: item.requiredByDate ? lib.dateText(item.requiredByDate) : "",
            requiredByDate: item.requiredByDate || null,
            costCenterId: item.costCenterId || "",
            costCenterText: item.costCenterId ? costCenters[item.costCenterId] || item.costCenterId : "",
            isService: service,
            canAccept: service && open.compare(0) > 0
        }
    })
    const holds = rows("mantle.order.OrderHoldReason", {orderId}).sort((a, b) => lib.ms(b.placedDate) - lib.ms(a.placedDate))
    const userName = userId => (userId ? one("moqui.security.UserAccount", {userId})?.userFullName || userId : "")
    const holdRows = holds.map(row => ({
        orderHoldReasonId: row.orderHoldReasonId,
        typeText: enumText(row.holdTypeEnumId),
        holdTypeEnumId: row.holdTypeEnumId,
        comment: row.holdComment || "",
        placedText: [lib.dateText(row.placedDate), userName(row.placedByUserId)].filter(Boolean).join(" · "),
        releasedText: row.releasedDate
            ? [lib.dateText(row.releasedDate), userName(row.releasedByUserId), row.releaseComment].filter(Boolean).join(" · ")
            : "",
        open: !row.releasedDate
    }))
    const openHolds = holdRows.filter(row => row.open)
    const purchaseHold = openHolds.find(row => row.holdTypeEnumId === "OhtPurchase") || null
    const contentRows = rows("mantle.order.OrderContent", {orderId})
        .sort((a, b) => lib.ms(b.contentDate) - lib.ms(a.contentDate))
        .map(row => ({
            orderContentId: row.orderContentId,
            description:
                row.description ||
                String(row.contentLocation || "")
                    .split("/")
                    .pop(),
            typeText: enumText(row.orderContentTypeEnumId),
            dateText: lib.dateText(row.contentDate),
            // the issued PDF and a supplier's quote show the prices (contentReadable)
            canOpen: showAmounts || !pricedTypeIds.includes(row.orderContentTypeEnumId)
        }))
    const emailRows = rows("mantle.order.OrderEmailMessage", {orderId}).map(row => {
        const message = one("moqui.basic.email.EmailMessage", {emailMessageId: row.emailMessageId})
        return {
            revisionText: row.orderRevision == null ? "" : "Revision " + row.orderRevision,
            toText: message?.toAddresses || "",
            statusText: statusText(message?.statusId),
            sentText: lib.dateText(message?.sentDate || message?.lastUpdatedStamp)
        }
    })
    // P4: the order's approval decisions (mantle.approval), each with the policy step it decided and a later revision that
    // superseded it
    const decisionRows = ec.resource
        .script("component://mr-mantle/service/mantle/order/PurchaseApprovals.js")
        .historyRows("PasOrder", orderId)
        .map(row => ({
            decisionText: row.decisionText,
            revisionText: "Revision " + row.revision,
            byText: row.byText,
            dateText: row.dateText,
            reason: row.reason,
            stepText: row.stepText,
            supersededText: row.supersededText
        }))
    // P4: the approval's steps, who may decide the one waiting and the budget's decision (preview#PurchaseApproval), for a
    // buyer, an approver or the policy administrator; the budget is withheld from a buyer
    const approval = approvalPreview(orderId, can)
    const facility = part.facilityId ? one("mantle.facility.Facility", {facilityId: part.facilityId}) : null
    const received = receipts.length > 0
    // the history and the progress strip read the same audit logs, once
    const logs = auditLogs(orderId)
    const draft = statusId === "OrderOpen"
    const working = ["OrderApproved", "OrderSent", "OrderProcessing"].includes(statusId)
    const revision = Number(order.orderRevision ?? 1)
    // P9: a held order whose changed revision was applied waits for the approval of that revision (Revisions.js)
    const deciding =
        statusId === "OrderPlaced" ||
        ec.resource.script("component://mr-boss/service/ironstone/purchasing/Revisions.js").changeState(order).state === "applied"
    // who decides the step waiting (PURCHASE_APPROVE), and gives this approval: the last one also approves an order that is placed
    // then (approve#Order), which has a right of its own
    const decides = deciding && !!can.approve && (!approval || approval.canDecide)
    const approves = decides && (!approvesOrder(order, approval) || mantlePurchaseOrders().mayApprovePart(part))
    const actions = {
        edit: draft && !!can.buy,
        place: draft && !!can.buy && itemRows.length > 0,
        approve: approves,
        refuse: decides,
        send: ["OrderApproved", "OrderSent"].includes(statusId) && !!can.buy,
        hold: ["OrderPlaced", "OrderProcessing", "OrderApproved", "OrderSent"].includes(statusId) && !!can.buy && !purchaseHold,
        release: !!purchaseHold && !!can.holdRelease,
        cancel: !!can.buy && !received && !["OrderCompleted", "OrderCancelled", "OrderRejected"].includes(statusId),
        close: !!can.buy && working,
        clone: !!can.buy,
        accept: (!!can.buy || !!can.receive) && working && itemRows.some(row => row.canAccept),
        print: !!(can.buy || can.approve || can.orderApprove)
    }
    const facts = {
        estimatedDeliveryText: part.estimatedDeliveryDate ? lib.dateText(part.estimatedDeliveryDate) : "",
        settlementTermText: part.settlementTermId
            ? one("mantle.account.invoice.SettlementTerm", {settlementTermId: part.settlementTermId})?.description ||
              part.settlementTermId
            : "",
        late: working ? lateDate(orderId, part.customerPartyId) : null
    }
    // whom Send may mail: the supplier's addresses and its contacts', and those it goes to when nothing is chosen
    const documents = ec.resource.script("component://mr-mantle/service/mantle/order/PurchaseOrderDocuments.js")
    const po = Object.assign(facts, {
        sendOptions: actions.send ? documents.recipientOptions(part.vendorPartyId) : [],
        sendDefaults: actions.send ? documents.recipientsOf(part.vendorPartyId) : [],
        orderId,
        orderName: order.orderName || "",
        statusId,
        statusText: orderLabel(statusId, {orderId}),
        statusColor: statusColors[statusId] || "grey-8",
        stageStatusIds: stageStatusIds(logs, statusId),
        orderRevision: revision,
        organizationPartyId: part.customerPartyId,
        organizationName: names[part.customerPartyId] || part.customerPartyId,
        supplierPartyId: part.vendorPartyId,
        supplierName: names[part.vendorPartyId] || part.vendorPartyId,
        supplierReference: part.otherPartyOrderId || "",
        facilityId: part.facilityId || "",
        facilityName: facility ? facility.facilityName || facility.facilityId : "",
        // P9: the delivery date and terms (a draft's Edit order; a placed order's through OrderChanges)
        estimatedDeliveryDate: part.estimatedDeliveryDate ? lib.dateText(part.estimatedDeliveryDate) : "",
        settlementTermId: part.settlementTermId || "",
        tradeTermEnumId: part.tradeTermEnumId || "",
        // the part's, which the draft's edit form sends back (update#PurchaseOrder)
        lastUpdatedStamp: part.lastUpdatedStamp,
        currencyUomId: currency,
        entryText: lib.dateText(order.entryDate),
        placedText: lib.dateText(order.placedDate),
        approvedText: lib.dateText(order.approvedDate),
        totalText: showAmounts ? money(order.grandTotal, currency) : ec.l10n.localize("Withheld"),
        lateText: facts.late ? lib.dateText(facts.late) : "",
        deciding,
        lastApprovalText:
            decides && !approves
                ? ec.l10n.localize("This is the last approval: only people who may also approve purchase orders can give it")
                : "",
        purchaseHoldId: purchaseHold?.orderHoldReasonId || null,
        itemRows,
        holdRows,
        contentRows,
        emailRows,
        decisionRows,
        approval,
        historyRows: auditRows(logs, showAmounts),
        actions
    })
    const quantityOf = field => {
        const quantities = new Map(itemRows.map(row => [row.orderItemSeqId, row[field]]))
        return item => dec(quantities.get(item.orderItemSeqId))
    }
    const goods = items.filter(isGoods)
    po.facts = factsOf(
        po,
        items,
        progressText(goods, quantityOf("doneQuantity")),
        progressText(items, quantityOf("billedQuantity"))
    )
    po.details = detailsOf(po)
    return {purchaseOrder: po}
}

// ===== the page of one order =====
const headers = () => ec.resource.script("component://mr-boss/service/ironstone/shared/OrderHeaders.js")
const L = text => ec.l10n.localize(text)
// How far the lines came in one number of theirs, in words: none, some or all of what is ordered.
function progressText(items, doneOf) {
    const counted = items.filter(item => dec(item.quantity).compare(0) > 0)
    const done = counted.map(item => [doneOf(item), dec(item.quantity)])
    if (!done.length || done.every(([quantity]) => quantity.compare(0) <= 0)) return L("Nothing##Quantity")
    return done.every(([quantity, ordered]) => quantity.compare(ordered) >= 0) ? L("All") : L("In part")
}
// The header's facts and the Details box, each a label and a text (OrderHeaders.js factRows).
function factsOf(po, items, received, billed) {
    const working = po.placedText !== "" || billed !== L("Nothing##Quantity") || received !== L("Nothing##Quantity")
    return headers().factRows([
        {label: "Total", text: po.totalText, main: true},
        {label: "Received", text: working ? received : "", main: true},
        {label: "Billed", text: working ? billed : ""},
        {label: "Deliver by", text: po.estimatedDeliveryText, main: true},
        {label: "Placed", text: po.placedText},
        {label: "Revision", text: String(po.orderRevision)},
        {label: "Drop-ship", text: items.some(item => item.salesOrderId) ? L("Yes") : ""}
    ])
}
const detailsOf = po =>
    headers().factRows([
        {label: "Buyer", text: po.organizationName},
        {label: "Supplier reference", text: po.supplierReference},
        {label: "Receive at", text: po.facilityName},
        {label: "Payment term", text: po.settlementTermText},
        {label: "Incoterm", text: enumText(po.tradeTermEnumId)},
        {label: "Currency", text: po.currencyUomId},
        {label: "Entered", text: po.entryText},
        {label: "Approved", text: po.approvedText}
    ])
// The earliest due date of a line past it with something still to come, as the list's Late view reads it (Mantle's PurchaseReceipts.js),
// or null.
function lateDate(orderId, organizationPartyId) {
    const {lines} = ec.resource
        .script("component://mr-mantle/service/mantle/order/PurchaseReceipts.js")
        .lines({organizationPartyIds: [organizationPartyId], orderId, withoutHeld: true})
    const dates = lines.filter(line => line.late).map(line => line.dueDate)
    return dates.sort((a, b) => lib.ms(a) - lib.ms(b))[0] || null
}
// What stands out above the boxes, each {level, text, note, action}: a hold, the approval it waits for, a line that is late, and a
// revision the supplier has not acknowledged. rev: get#OrderRevisions' answer, or null.
function alertsOf(po, rev) {
    const alerts = po.holdRows
        .filter(row => row.open)
        .map(row => ({
            level: "warning",
            text: L("On hold") + " · " + [row.typeText, row.comment].filter(Boolean).join(": "),
            note: row.placedText,
            action: po.actions.release && row.orderHoldReasonId === po.purchaseHoldId ? "release" : ""
        }))
    const add = (level, text, note = "") => alerts.push({level, text, note, action: ""})
    const {approval} = po
    if (po.deciding && approval?.missing) add("warning", approval.missingMessage)
    else if (po.deciding && approval && !approval.complete && !approval.refused)
        add("info", L("Waiting for approval") + (approval.currentStepText ? ": " + approval.currentStepText : ""))
    if (po.lateText) add("warning", L("Late") + ", " + L("due") + " " + po.lateText)
    if (po.statusId === "OrderSent" && rev?.acknowledgement && !rev.acknowledgement.acknowledged)
        add("info", rev.acknowledgement.stateText)
    return alerts
}
// The records an order comes from or led to, by kind, as template/OrderPageParts.xml LinkedRecords draws them. links: the app's routes.
function linkedKinds({agreements, sources, returns}, links) {
    const firstLinks = 5
    const to = (route, name, id) => (links?.[route] ? links[route] + "?" + name + "=" + encodeURIComponent(id) : null)
    const joined = parts => parts.filter(Boolean).join(" · ")
    const line = row => L("line") + " " + row.orderItemSeqId
    const kinds = [
        [
            "Agreements",
            agreements,
            row => ({
                text: row.agreementText,
                note: joined([line(row), row.quantityText, row.amountText, row.revisionText]),
                statusText: row.statusText,
                url: to("Agreements/AgreementDetail", "agreementId", row.agreementId)
            })
        ],
        [
            "Purchase requests",
            sources,
            row => ({
                text: joined([row.requestId, row.requestName]),
                note: joined([line(row), row.quantityText, row.requirementId && L("Requirement") + " " + row.requirementId]),
                statusText: "",
                url: row.requestUrl
            })
        ],
        [
            "Returns",
            returns,
            row => ({
                text: row.returnId,
                note: joined([
                    row.supplierRmaId && "RMA " + row.supplierRmaId,
                    row.authorizedText,
                    row.physicalText,
                    row.settlementText
                ]),
                statusText: row.statusText,
                url: to("Returns/ReturnDetail", "returnId", row.returnId)
            })
        ]
    ]
    return kinds
        .map(([title, found, rowOf]) => {
            const all = Array.from(found || [], rowOf)
            return {title: L(title), total: all.length, rows: all.slice(0, firstLinks), all}
        })
        .filter(kind => kind.total)
}

const mantlePurchaseOrders = () => ec.resource.script("component://mr-mantle/service/mantle/order/PurchaseOrders.js")
// Whether the approval that waits also approves the order (Mantle's decide#PurchaseApproval): the last one of a placed order does,
// and the last one of a changed revision whose order returns to Placed; another revision's order is approved as it was. One
// decision counts for every step of the same sequence that the user may decide, so it is the last one when each open step is
// such a step and needs no other approver.
function approvesOrder(order, approval) {
    const open = Array.from(approval?.stepRows || []).filter(row => row.state !== "Done")
    const decided = row =>
        row.sequenceNum === open[0].sequenceNum &&
        row.callerDecides &&
        Number(row.approvedCount || 0) + 1 >= Number(row.quorum || 1)
    if (!open.every(decided)) return false
    const revisions = ec.resource.script("component://mr-mantle/service/mantle/order/PurchaseRevisions.js")
    const hold = revisions.awaitingApproval({order})
    return !hold || revisions.statusAfterApproval(hold) === "OrderPlaced"
}
// The order's approval preview (mantle.order.PurchaseServices.preview#PurchaseApproval) as a probe: null for a user it
// refuses or when it fails, which is logged.
function approvalPreview(orderId, can) {
    if (!(can.buy || can.approve || can.policyEdit)) return null
    ec.message.pushErrors()
    try {
        const out =
            ec.service
                .sync()
                .name("mantle.order.PurchaseServices.preview#PurchaseApproval")
                .parameters({orderId})
                .requireNewTransaction(true)
                .call() || {}
        if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
        return out.preview || null
    } catch (error) {
        ec.logger.warn("Approval preview of purchase order " + orderId + ": " + error.message)
        return null
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// ===== bulk =====
// bulk#PurchaseOrderActions: approve (decide#PurchaseApproval at the revision of each order the list showed) or close the remainder
// (close#PurchaseRemainders with the reason) of each selected order, each in its own transaction: a refusal is named with its
// reason and the others go on.
function bulk(p) {
    const userScope = purchasing.required()
    const action = String(p.action || "")
    if (!["approve", "close"].includes(action)) denied("ACTION_INVALID", ec.l10n.localize("Choose approve or close"))
    const orderIds = [...new Set(Array.from(p.orderIds || []).map(String))].filter(Boolean)
    if (!orderIds.length || orderIds.length > 100)
        denied("SELECTION_INVALID", ec.l10n.localize("Select between one and 100 purchase orders"))
    if (action === "close" && blank(p.reason))
        denied("REASON_REQUIRED", ec.l10n.localize("Give a reason for closing the remainders"))
    const results = []
    for (const orderId of orderIds) {
        ec.message.pushErrors()
        try {
            purchasing.recordOf(userScope, "order", orderId)
            const service =
                action === "approve"
                    ? "mantle.order.PurchaseServices.decide#PurchaseApproval"
                    : "mantle.order.OrderServices.close#PurchaseRemainders"
            const parameters =
                action === "approve"
                    ? {
                          orderId,
                          orderRevision: p.orderRevisions?.[orderId] ?? null,
                          reason: p.reason || null
                      }
                    : {orderId, reason: String(p.reason)}
            const out = ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call() || {}
            if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
            results.push({
                orderId,
                resultCode: "DONE",
                message:
                    action === "approve"
                        ? out.pendingStepText
                            ? "Approved; waiting for " + out.pendingStepText
                            : "Approved"
                        : "Closed; now " + orderLabel(out.orderStatusId)
            })
        } catch (error) {
            const message = String(error.message || error)
                .split("\n")[0]
                .replace(/^Error: /, "")
            results.push({
                orderId,
                resultCode: lib.reasonCode({message}) || "REFUSED",
                message: notChanged.why("Purchase order " + orderId + ": " + action, error)
            })
        } finally {
            ec.message.clearErrors()
            ec.message.popErrors()
        }
    }
    const done = results.filter(row => row.resultCode === "DONE").length
    const verb = action === "approve" ? "approved" : "closed"
    return {
        results,
        summary:
            done +
            " of " +
            results.length +
            " " +
            verb +
            (done < results.length
                ? "; " +
                  results
                      .filter(row => row.resultCode !== "DONE")
                      .map(row => row.orderId + ": " + row.message)
                      .join("; ")
                : "")
    }
}

// ===== Home =====
// Home's purchase order counts (P3): drafts and approved orders not sent, of the user's organizations, for the list groups.
function homeCounts(userScope) {
    if (!userScope.capabilities.listRead) return {draftCount: null, unsentCount: null}
    const buyers = buyerIdsOf(userScope)
    return {
        draftCount: purchaseFind(buyers).condition("statusId", "OrderOpen").count(),
        unsentCount: purchaseFind(buyers).condition("statusId", "OrderApproved").count()
    }
}
// Home's work rows (P3): approved orders to send, for a buyer, oldest approval first: each due now, however long ago it
// was approved (no week's window, as the other sources have), with its approval date in its next action.
function workRows(userScope, limit) {
    if (!userScope.capabilities.buy) return []
    const found = Array.from(
        purchaseFind(buyerIdsOf(userScope))
            .condition("statusId", "OrderApproved")
            .orderBy("approvedDate")
            .limit(Math.max(1, Math.min(50, Number(limit) || 20)))
            .list()
    )
    const names = lib.partyNames(found.map(row => row.vendorPartyId))
    const showAmounts = amountsVisible(userScope.capabilities)
    return found.map(row => ({
        documentText: "Purchase order " + row.orderId + (row.orderName ? " · " + row.orderName : ""),
        url: purchasing.recordUrl("order", row.orderId),
        supplierName: names[row.vendorPartyId] || row.vendorPartyId,
        ownerName: "",
        dueText: ec.l10n.localize("Now"),
        amountText: showAmounts ? money(row.grandTotal, row.currencyUomId) : "",
        nextAction: ec.resource.expand("Send to the supplier (approved ${date})", "", {date: lib.dateText(row.approvedDate)})
    }))
}

// ===== choices =====
// The products a purchase order line may name: the user's organizations' and the shared catalog's, by id and name.
function productChoices(userScope, term, selected) {
    const factory = ec.entity.conditionFactory
    const owners = ["_NA_"].concat(buyerIdsOf(userScope))
    const ownerCondition = () =>
        factory.makeCondition(
            [factory.makeCondition("ownerPartyId", "is-null", null), factory.makeCondition("ownerPartyId", "in", owners)],
            "or"
        )
    let query = find("mantle.product.Product")
        .condition(ownerCondition())
        .condition("productTypeEnumId", "not-equals", "PtVirtual")
        .orderBy("pseudoId")
        .limit(choiceLimit)
    if (term)
        query = query.condition(
            factory.makeCondition(
                ["productId", "pseudoId", "productName"].map(field =>
                    factory.makeCondition(field, "contains", term).ignoreCase()
                ),
                "or"
            )
        )
    const label = row => (row.pseudoId || row.productId) + " · " + (row.productName || "")
    const options = Array.from(query.list()).map(row => ({value: row.productId, label: label(row)}))
    if (selected && !options.some(option => option.value === selected)) {
        const product = one("mantle.product.Product", {productId: selected})
        if (product && (!product.ownerPartyId || owners.includes(product.ownerPartyId)))
            options.push({value: selected, label: label(product)})
    }
    return options
}
// The cost centres of the user's organizations: each organization and the internal organizations that roll up to it (as
// Accounting's; a department or team rolling up to it is People's unit, impl-people P3, F49).
// The units a product may be bought in: its own and those that convert to it. The ones in effect now, either way round.
function lineUnitChoices(p) {
    const stockUnit = p.productId ? one("mantle.product.Product", {productId: p.productId})?.amountUomId : null
    const ids = new Set([stockUnit, p.selected].filter(Boolean))
    if (stockUnit)
        for (const [field, other] of [
            ["toUomId", "uomId"],
            ["uomId", "toUomId"]
        ])
            for (const row of rows("moqui.basic.UomConversion", {[field]: stockUnit})) if (lib.active(row)) ids.add(row[other])
    if (!ids.size) return []
    return Array.from(
        find("moqui.basic.Uom")
            .condition("uomId", "in", [...ids])
            .orderBy("description")
            .list()
    ).map(row => ({value: row.uomId, label: row.description || row.uomId}))
}
function costCenterChoices(userScope, term, selected) {
    const buyers = buyerIdsOf(userScope)
    const ids = new Set(buyers)
    const internal = new Set(internalIds())
    for (const row of find("mantle.party.PartyRelationship")
        .condition("toPartyId", "in", buyers.length ? buyers : ["_NA_"])
        .condition("relationshipTypeEnumId", "PrtOrgRollup")
        .list())
        if (lib.active(row) && internal.has(row.fromPartyId)) ids.add(row.fromPartyId)
    const names = lib.partyNames([...ids])
    const options = [...ids]
        .map(partyId => ({value: partyId, label: names[partyId] || partyId}))
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
        .sort((a, b) => a.label.localeCompare(b.label))
    const limited = options.slice(0, choiceLimit)
    if (selected && !limited.some(option => option.value === selected)) {
        const found = options.find(option => option.value === selected)
        if (found) limited.push(found)
    }
    return limited
}

// Whether the user may open an order's stored file (OrderDetail's orderContent): the issued PDF and a supplier's quote show the
// prices, so only to a user who sees amounts.
const contentReadable = content =>
    !pricedTypeIds.includes(content?.orderContentTypeEnumId) || amountsVisible(purchasing.required().capabilities)

// call-context (get#CallContext, org.moqui.comms.ProviderInterfaces.call#Context; Big-Reviews1 6.3, D-10): a supplier's open purchase
// orders when the supplier, or one of its contacts, rings: the open view of findOrders for each of the caller's parties as the
// supplier, with all of its checks (a user without the buying lists gets none, amounts are not shown), each with its OrderDetail
// link, at most 20. Comms' own provider answers who the caller is.
const callRecordLimit = 20
function callContext(p) {
    const empty = {contactList: [], recordList: []}
    if (!ec.user.userId) return empty
    let userScope = null
    try {
        userScope = purchasing.required()
    } catch (error) {
        return empty
    }
    if (!userScope.capabilities.listRead) return empty
    const callers = ec.resource
        .script("component://mr-boss/service/ironstone/shared/CallerParties.js")
        .callerParties(p.number, 10)
    const recordList = []
    for (const vendorPartyId of callers) {
        if (recordList.length >= callRecordLimit) break
        let found = {}
        try {
            found = findOrders({view: "open", vendorPartyId, pageSize: callRecordLimit})
        } catch (error) {
            ec.logger.warn("Purchasing call context, the orders of " + vendorPartyId + ": " + error.message)
            continue
        }
        for (const row of Array.from(found.orderRows || [])) {
            if (recordList.length >= callRecordLimit) break
            recordList.push({
                title: ec.resource.expand("Purchase order ${orderId} · ${supplierName}", "", {
                    orderId: row.orderId + (row.orderName ? " " + row.orderName : ""),
                    supplierName: row.supplierName
                }),
                status: row.statusText + (row.dueText ? " · " + ec.resource.expand("due ${day}", "", {day: row.dueText}) : ""),
                url: purchasing.recordUrl("order", row.orderId)
            })
        }
    }
    return {contactList: [], recordList}
}

const operations = {findOrders, detail, bulk, callContext}
;({
    contentReadable,
    alertsOf,
    linkedKinds,
    homeCounts,
    workRows,
    productChoices,
    lineUnitChoices,
    costCenterChoices,
    views,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Purchasing order operation " + op)
        return operations[op](parameters)
    }
})
