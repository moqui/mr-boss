// Customer Service customers and orders (impl-customer-service P3; CaseServices.find#ServiceOrders, CustomerServices,
// OrderServices, Orders.js, Customers.js; the confirmation's rules are Mantle's, tested in mr-mantle test/order/
// OrderConfirmations): the order lookup's exact id first and a missing and another organization's id answered alike (F30);
// Customer360 of a shared customer listing only the user's organizations' orders (F74); the audience of §2 (order amounts
// withheld without price read, invoice amounts without receivables read, the credit status only for a credit reader, no payment details); a case's linked
// records opening Customer Service; Products' Customer Service context (no cost or supplier price, price read by permission,
// the customer-serving facilities, F52); the order lookup's filters (the Ordered period's boundary, a tracking code, store and
// sales channel), its order in the query before the paging (Total only for a price reader), its lists and counts of only what the user
// may open, and the batch hold and release; and the one render of Orders (html), and of OrderDetail's and Customer360's Customer Service branches (qvt).
// Run: ./moq test mr-boss --spec CustomerServiceOrders
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, invoke} = lib
const {webPage, linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const cases = "ironstone.customerservice.CaseServices."
const customers = "ironstone.customerservice.CustomerServices."
const orders = "ironstone.customerservice.OrderServices."
const orderIds = result => Array.from(result.orders || []).map(row => row.orderId)
const state = {}
// The lookup's own orders of the shared customer from Retail, in 2001 so no newest-first list of another spec reaches them:
// A on the 10th at noon (in a store, on the web, approved, shipped with a tracking code), B at the first instant of the 11th
// and C on the 8th, totals 30, 10 and 20.
const sortName = "BOSS CS spec lookup"
const trackingCode = "1ZBOSSCSSPEC0001"
const storeId = "BOSS_CS_SPEC_STORE"
const lookupOrders = [
    {
        orderId: "BOSS_CS_SPEC_LOOKUP_A",
        at: "2001-03-10 12:00",
        grandTotal: 30,
        statusId: "OrderApproved",
        productStoreId: storeId,
        salesChannelEnumId: "ScWeb"
    },
    {orderId: "BOSS_CS_SPEC_LOOKUP_B", at: "2001-03-11 00:00", grandTotal: 10, statusId: "OrderPlaced"},
    {orderId: "BOSS_CS_SPEC_LOOKUP_C", at: "2001-03-08 09:00", grandTotal: 20, statusId: "OrderPlaced"}
]
// a time in the agent's time zone, as the screen reads a day
const agentTime = text => asUser(users.agent, () => ec.l10n.parseTimestamp(text + ":00.000", "yyyy-MM-dd HH:mm:ss.SSS"), false)
const lookupIds = result => orderIds(result).filter(orderId => orderId.startsWith("BOSS_CS_SPEC_LOOKUP_"))
function orderValues(orderId, fields) {
    const header = ec.entity
        .makeValue("mantle.order.OrderHeader")
        .setAll(Object.assign({orderId, organizationPartyId: ids.organizationId, orderName: sortName, currencyUomId: "USD", statusId: "OrderPlaced"}, fields))
    const part = ec.entity.makeValue("mantle.order.OrderPart").setAll({
        orderId,
        orderPartSeqId: "01",
        organizationPartyId: ids.organizationId,
        vendorPartyId: ids.organizationId,
        customerPartyId: ids.sharedCustomerId,
        statusId: fields.statusId || "OrderPlaced"
    })
    return [header, part]
}
function removeOrders(orderIdList) {
    ec.transaction.runUseOrBegin(60, "Remove lookup orders", () => {
        for (const entityName of ["mantle.order.OrderPart", "mantle.order.OrderHeader"])
            ec.entity.find(entityName).condition("orderId", "in", orderIdList).disableAuthz().deleteAll()
    })
}
const shipmentId = "BOSS_CS_SPEC_LOOKUP_SHP"
const shipmentEntities = [
    "mantle.shipment.ShipmentPackageRouteSeg",
    "mantle.shipment.ShipmentPackage",
    "mantle.shipment.ShipmentItemSource",
    "mantle.shipment.ShipmentRouteSegment",
    "mantle.shipment.ShipmentItem",
    "mantle.shipment.Shipment"
]

spec({
    setupSpec() {
        login("john.doe")
        // the shared customer ORG_ACME buys from both organizations: Retail's order and Services' order
        system(() => {
            for (const [orderId, vendorPartyId] of [
                ["BOSS_CS_SPEC_ACME_RETAIL", ids.organizationId],
                ["BOSS_CS_SPEC_ACME_SERVICES", ids.otherOrganizationId]
            ]) {
                if (ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).one()) continue
                invoke("create#mantle.order.OrderHeader", {
                    orderId,
                    orderName: "Spec order of the shared customer",
                    statusId: "OrderPlaced",
                    placedDate: ec.user.nowTimestamp,
                    entryDate: ec.user.nowTimestamp,
                    currencyUomId: "USD"
                })
                invoke("create#mantle.order.OrderPart", {
                    orderId,
                    orderPartSeqId: "01",
                    vendorPartyId,
                    customerPartyId: ids.sharedCustomerId,
                    statusId: "OrderPlaced"
                })
            }
            // a message from the shared customer to each organization (Customer360's Activities, F74)
            for (const [communicationEventId, toPartyId] of [
                ["BOSS_CS_SPEC_ACME_MSG_RETAIL", ids.organizationId],
                ["BOSS_CS_SPEC_ACME_MSG_SERVICES", ids.otherOrganizationId]
            ])
                if (!ec.entity.find("mantle.party.communication.CommunicationEvent").condition({communicationEventId}).one())
                    invoke("create#mantle.party.communication.CommunicationEvent", {
                        communicationEventId,
                        communicationEventTypeId: "Email",
                        audienceEnumId: "RecExternal",
                        fromPartyId: ids.sharedCustomerId,
                        toPartyId,
                        entryDate: ec.user.nowTimestamp,
                        subject: "Spec message " + communicationEventId
                    })
            const billing = ec.entity
                .find("mantle.order.OrderItemBilling")
                .condition("orderId", ids.deliveredOrderId)
                .disableAuthz()
                .list()
            state.invoiceId = billing.length ? billing[0].invoiceId : null
        })
        // the lookup's orders, a store of Retail and A's shipment, its package carrying the tracking code
        const times = lookupOrders.map(row => agentTime(row.at))
        system(() => {
            removeOrders(lookupOrders.map(row => row.orderId))
            for (const entityName of shipmentEntities) ec.entity.find(entityName).condition("shipmentId", shipmentId).deleteAll()
            if (!ec.entity.find("mantle.product.store.ProductStore").condition("productStoreId", storeId).one())
                ec.entity
                    .makeValue("mantle.product.store.ProductStore")
                    .setAll({productStoreId: storeId, storeName: "BOSS CS spec store", organizationPartyId: ids.organizationId})
                    .create()
            const values = []
            lookupOrders.forEach((row, index) => {
                const {orderId, at, ...fields} = row
                values.push(...orderValues(orderId, Object.assign(fields, {entryDate: times[index], placedDate: times[index]})))
            })
            const shipment = {shipmentId}
            values.push(
                ec.entity.makeValue("mantle.shipment.Shipment").setAll({
                    shipmentId,
                    shipmentTypeEnumId: "ShpTpSales",
                    statusId: "ShipShipped",
                    fromPartyId: ids.organizationId,
                    toPartyId: ids.sharedCustomerId,
                    estimatedArrivalDate: times[0]
                }),
                ec.entity
                    .makeValue("mantle.shipment.ShipmentItem")
                    .setAll(Object.assign({productId: ids.filterProductId, quantity: 3}, shipment)),
                ec.entity.makeValue("mantle.shipment.ShipmentItemSource").setAll(
                    Object.assign(
                        {
                            shipmentItemSourceId: shipmentId,
                            productId: ids.filterProductId,
                            orderId: lookupOrders[0].orderId,
                            orderPartSeqId: "01",
                            dispatchOrganizationPartyId: ids.organizationId,
                            vendorPartyId: ids.organizationId,
                            stockOwnerPartyId: ids.organizationId,
                            quantity: 1
                        },
                        shipment
                    )
                ),
                ec.entity.makeValue("mantle.shipment.ShipmentItemSource").setAll({
                    shipmentId,
                    shipmentItemSourceId: shipmentId + "_SERVICES",
                    productId: ids.filterProductId,
                    orderId: "BOSS_CS_SPEC_ACME_SERVICES",
                    orderPartSeqId: "01",
                    dispatchOrganizationPartyId: ids.organizationId,
                    vendorPartyId: ids.otherOrganizationId,
                    stockOwnerPartyId: ids.organizationId,
                    quantity: 2
                }),
                ec.entity
                    .makeValue("mantle.shipment.ShipmentRouteSegment")
                    .setAll(Object.assign({shipmentRouteSegmentSeqId: "01"}, shipment)),
                ec.entity
                    .makeValue("mantle.shipment.ShipmentPackage")
                    .setAll(Object.assign({shipmentPackageSeqId: "01"}, shipment)),
                ec.entity.makeValue("mantle.shipment.ShipmentPackageRouteSeg").setAll(
                    Object.assign(
                        {
                            shipmentPackageSeqId: "01",
                            shipmentRouteSegmentSeqId: "01",
                            trackingCode,
                            trackingUrl: "https://carrier.example/track/" + trackingCode
                        },
                        shipment
                    )
                )
            )
            ec.transaction.runRequireNew(60, "Create lookup orders and shared shipment", () => ec.entity.createBulk(values))
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        system(() => {
            for (const entityName of shipmentEntities) ec.entity.find(entityName).condition("shipmentId", shipmentId).deleteAll()
            removeOrders(lookupOrders.map(row => row.orderId))
            ec.entity.find("mantle.product.store.ProductStore").condition("productStoreId", storeId).deleteAll()
        })
        ec.artifactExecution.enableAuthz()
    }
})

feature("the two sellers see their own quantities and order links on a single tracked shipment", {
    when() {
        const detail = user => asUser(user, () => invoke(orders + "get#ShipmentDetail", {shipmentId}).detail)
        const refused = noun => asUser(users.services, () => {
            try { invoke("mantle.shipment.ShipmentInfoServices.get#" + noun, {shipmentId}) }
            catch (error) { return String(error.message).includes("RECORD_UNAVAILABLE") }
            return ec.message.hasError() && ec.message.getErrorsString().includes("RECORD_UNAVAILABLE")
        }, false)
        return {retail: detail(users.agent), services: detail(users.services),
            physical: refused("ShipmentDisplayInfo"), pick: refused("ShipmentPickPackInfo")}
    },
    then({retail, services, physical, pick}) {
        physical && pick
        retail.orderRows.length == 1 && retail.orderRows[0].orderId == lookupOrders[0].orderId
        services.orderRows.length == 1 && services.orderRows[0].orderId == "BOSS_CS_SPEC_ACME_SERVICES"
        Number(retail.itemRows[0].quantityText) == 1
        Number(services.itemRows[0].quantityText) == 2
        retail.packageRows.length == 0 && services.packageRows.length == 0
        retail.shipment.trackingText.includes(trackingCode)
        services.shipment.trackingText.includes(trackingCode)
    }
})

feature(
    "the order lookup finds an exact id first, the customer's orders by email, and answers a missing and another organization's id alike",
    {
        when() {
            return asUser(users.agent, () => ({
                exact: invoke(cases + "find#ServiceOrders", {term: ids.deliveredOrderId}),
                // narrowed to the demo's own products: in a full run other specs' orders for Joe page past them
                byEmail: invoke(cases + "find#ServiceOrders", {term: "joe@public.com", productId: ids.serializedProductId}),
                heldByEmail: invoke(cases + "find#ServiceOrders", {term: "joe@public.com", productId: ids.filterProductId}),
                other: invoke(cases + "find#ServiceOrders", {term: ids.otherOrderId}),
                missing: invoke(cases + "find#ServiceOrders", {term: "BOSS_CS_NO_SUCH_ORDER"}),
                empty: invoke(cases + "find#ServiceOrders", {})
            }))
        },
        then({exact, byEmail, heldByEmail, other, missing, empty}) {
            exact.exact == true
            orderIds(exact) == [ids.deliveredOrderId]
            exact.orders[0].customerName == "Joe Public"
            exact.orders[0].fulfillmentText == "Delivered"
            exact.orders[0].url == "/qapps/CustomerService/Orders/OrderDetail?orderId=" + ids.deliveredOrderId
            byEmail.exact == false
            orderIds(byEmail).includes(ids.deliveredOrderId)
            orderIds(heldByEmail).includes("BOSS_CS_SO_HELD")
            orderIds(other) == []
            orderIds(missing) == []
            other.message == missing.message
            other.message == "No order matches"
            // without a search: the open orders
            empty.list == "open" && empty.ordersCount > 0
            Array.from(empty.orders).every(row => !["OrderCompleted", "OrderCancelled", "OrderOpen"].includes(row.statusId))
        }
    }
)

feature(
    "the order lookup filters by the Ordered period [from, thru), a shipment's tracking code, the store and the sales channel",
    {
        when() {
            const find = parameters => invoke(cases + "find#ServiceOrders", Object.assign({term: sortName}, parameters))
            // a term no store has, with the spec store selected: the selected value is read outside the page, for its own
            // organization's user only
            const options = (user, term = "no such store", selected = storeId) =>
                asUser(user, () =>
                    Array.from(
                        invoke("ironstone.customerservice.AccessServices.get#Choices", {choice: "orderStores", term, selected})
                            .options || []
                    ).map(option => option.value)
                )
            // the 9th and the 10th: from the start of the 9th up to the start of the 11th
            const fromDate = agentTime("2001-03-09 00:00")
            const thruDate = agentTime("2001-03-11 00:00")
            return Object.assign(
                asUser(users.agent, () => ({
                    period: find({fromDate, thruDate}),
                    tracked: invoke(cases + "find#ServiceOrders", {term: trackingCode}),
                    store: find({productStoreId: storeId}),
                    channel: find({salesChannelEnumId: "ScWeb"}),
                    storeOnly: invoke(cases + "find#ServiceOrders", {productStoreId: storeId})
                })),
                {
                    agentStores: options(users.agent),
                    servicesStores: options(users.services),
                    searchedStores: options(users.agent, "cs spec st", null)
                }
            )
        },
        then({period, tracked, store, channel, storeOnly, agentStores, servicesStores, searchedStores}) {
            // A on the last day is in, B at the thru instant and C before the from are not
            lookupIds(period) == ["BOSS_CS_SPEC_LOOKUP_A"]
            period.more == false && period.list == "all"
            tracked.exact == true
            orderIds(tracked) == ["BOSS_CS_SPEC_LOOKUP_A"]
            tracked.orders[0].nextDeliveryUrl == "https://carrier.example/track/" + trackingCode
            lookupIds(store) == ["BOSS_CS_SPEC_LOOKUP_A"]
            lookupIds(channel) == ["BOSS_CS_SPEC_LOOKUP_A"]
            orderIds(storeOnly) == ["BOSS_CS_SPEC_LOOKUP_A"]
            agentStores.includes(storeId)
            !servicesStores.includes(storeId)
            searchedStores.includes(storeId)
        }
    }
)

feature("the order lookup orders in its query before the paging, and by Total only for a reader of order amounts", {
    when() {
        const first = (user, orderByField) =>
            asUser(user, () => invoke(cases + "find#ServiceOrders", {term: sortName, orderByField, pageSize: 1}))
        return {
            newest: first(users.agent, null),
            oldest: first(users.agent, "entryText"),
            highest: first(users.agent, "-totalText"),
            byStatus: first(users.agent, "statusText"),
            readerHighest: first(users.read, "-totalText")
        }
    },
    then({newest, oldest, highest, byStatus, readerHighest}) {
        newest.ordersCount == 3
        orderIds(newest) == ["BOSS_CS_SPEC_LOOKUP_B"]
        orderIds(oldest) == ["BOSS_CS_SPEC_LOOKUP_C"]
        orderIds(highest) == ["BOSS_CS_SPEC_LOOKUP_A"]
        orderIds(byStatus) == ["BOSS_CS_SPEC_LOOKUP_A"]
        // the withheld total orders nothing: newest first, and the row has no total
        orderIds(readerHighest) == ["BOSS_CS_SPEC_LOOKUP_B"]
        readerHighest.orders[0].totalText == "Withheld"
        readerHighest.orders[0].grandTotal == null
    }
})

// Orders like the one the agent may open, each different in one thing, and what is done with several of them at once.
feature(
    "the list's rows and counts are of the orders the user may open; the order desk holds and releases several, each by its own right",
    {
        when() {
            const {organizationId, otherOrganizationId, sharedCustomerId} = ids
            const name = "BOSS CS spec scope"
            const parties = {
                HIDDEN: {ownerPartyId: otherOrganizationId},
                PRIVATE: {privateOwnerUserId: "EX_JOHN_DOE"},
                DISABLED: {disabled: "Y"},
                NOROLE: {},
                MINE: {ownerPartyId: organizationId}
            }
            const partyId = key => "BOSS_CS_SPEC_SCOPE_" + key
            const variants = {
                OWN: {},
                // a fee reserves no stock when its hold is released
                FEE: {itemTypeEnumId: "ItemFee", productId: null},
                MINE: {buyers: [partyId("MINE")]},
                NOBODY: {buyers: [null]},
                TWO: {buyers: [sharedCustomerId, partyId("MINE")]},
                APPROVED: {statusId: "OrderApproved"},
                // its external id is what the finds below ask for: an order the user may not open is no exact match
                HIDDEN: {buyers: [partyId("HIDDEN")], externalId: name},
                PRIVATE: {buyers: [partyId("PRIVATE")]},
                DISABLED: {buyers: [partyId("DISABLED")]},
                NOROLE: {buyers: [partyId("NOROLE")]},
                INTERNAL: {buyers: [otherOrganizationId]},
                PARTLY: {buyers: [sharedCustomerId, partyId("HIDDEN")]},
                SELLER: {sellers: [organizationId, otherOrganizationId], buyers: [sharedCustomerId, sharedCustomerId]},
                TEMPLATE: {orderPurposeEnumId: "OrpRecurringTemplate"}
            }
            const orderId = key => "BOSS_CS_SPEC_SCOPE_" + key
            state.scopeOrders = Object.keys(variants).map(orderId)
            state.scopeParties = Object.keys(parties).map(partyId)
            const entryDate = agentTime("2001-05-01 09:00")
            const past = agentTime("2001-05-02 09:00")
            system(() =>
                ec.transaction.runRequireNew(60, "Error making the spec orders", () => {
                    const row = (entity, values) => ec.entity.makeValue(entity).setAll(values)
                    const values = []
                    for (const [key, fields] of Object.entries(parties)) {
                        values.push(
                            row("mantle.party.Party", {
                                partyId: partyId(key),
                                partyTypeEnumId: "PtyOrganization",
                                ownerPartyId: "_NA_",
                                ...fields
                            })
                        )
                        values.push(row("mantle.party.Organization", {partyId: partyId(key), organizationName: name + " " + key}))
                        if (key !== "NOROLE")
                            values.push(row("mantle.party.PartyRole", {partyId: partyId(key), roleTypeId: "Customer"}))
                    }
                    for (const [
                        key,
                        {
                            buyers = [sharedCustomerId],
                            sellers = [],
                            itemTypeEnumId = "ItemProduct",
                            productId = ids.filterProductId,
                            ...fields
                        }
                    ] of Object.entries(variants)) {
                        const [header, part] = orderValues(orderId(key), {
                            orderName: name,
                            entryDate,
                            placedDate: entryDate,
                            ...fields
                        })
                        values.push(header)
                        buyers.forEach((customerPartyId, index) =>
                            values.push(
                                row("mantle.order.OrderPart", {
                                    ...part.getMap(),
                                    orderPartSeqId: "0" + (index + 1),
                                    customerPartyId,
                                    vendorPartyId: sellers[index] || organizationId,
                                    shipBeforeDate: past
                                })
                            )
                        )
                        values.push(
                            row("mantle.order.OrderItem", {
                                orderId: orderId(key),
                                orderItemSeqId: "01",
                                orderPartSeqId: "01",
                                organizationPartyId: organizationId,
                                itemTypeEnumId,
                                productId,
                                quantity: 1,
                                unitAmount: 5
                            })
                        )
                    }
                    // as they stand: no rule of a new order refuses one
                    const wasDisabled = ec.artifactExecution.disableEntityEca()
                    try {
                        ec.entity.createBulk(values)
                    } finally {
                        if (!wasDisabled) ec.artifactExecution.enableEntityEca()
                    }
                })
            )
            const find = (user, list, parameters) =>
                asUser(user, () => invoke(cases + "find#ServiceOrders", {term: name, list, withCounts: true, ...parameters}))
            const sorted = found => orderIds(found).sort()
            const batch = (user, operation, keys, reason = "Call the customer first") =>
                asUser(
                    user,
                    () => {
                        const parameters = {
                            operation,
                            orderKeys: keys.map(key => (key === "OTHER" ? ids.otherOrderId : orderId(key))),
                            reason,
                            operationKey: "spec-" + ec.user.randomString(20)
                        }
                        try {
                            const {results} = invoke("mantle.order.SalesOrderServices.apply#SalesOrderBatch", parameters)
                            return Array.from(results || [{orderId: "", ok: false, message: ec.message.getErrorsString()}])
                                .map(row => row.orderId.split("_").at(-1) + ":" + (row.ok ? "ok" : row.reasonCode || row.message))
                                .join(" ")
                        } catch (error) {
                            return String(error.message)
                        } finally {
                            ec.message.clearErrors()
                        }
                    },
                    false
                )
            const mayOpen = asUser(users.agent, () =>
                state.scopeOrders
                    .filter(
                        recordId =>
                            !lib.refusal("ironstone.customerservice.AccessServices.check#Record", {recordType: "order", recordId})
                    )
                    .sort()
            )
            const all = find(users.agent, "all")
            const late = find(users.agent, "late")
            const firstTwo = find(users.agent, "all", {pageSize: 2})
            const bySecond = find(users.agent, "all", {customerPartyId: partyId("HIDDEN")})
            const answers = {
                mayOpen,
                all: sorted(all),
                count: all.ordersCount,
                counts: all.counts,
                late: sorted(late),
                lateText: late.orders[0].dueText,
                firstTwo: [orderIds(firstTwo).length, firstTwo.ordersCount],
                bySecond: [sorted(bySecond), bySecond.counts.all],
                canHold: [users.agent, users.orderDesk, users.read].map(user => find(user, "all").canHold)
            }
            answers.held = batch(users.orderDesk, "hold", ["FEE", "OTHER", "TWO"])
            answers.heldList = sorted(find(users.agent, "held"))
            answers.heldText = find(users.agent, "held").orders[0].holdsText
            answers.byAgent = batch(users.agent, "hold", ["MINE"])
            answers.noReason = batch(users.orderDesk, "hold", ["MINE"], "")
            answers.approveByDesk = batch(users.orderDesk, "approve", ["MINE"])
            answers.released = batch(users.orderDesk, "release", ["FEE", "MINE"])
            // the find to go back to is read before anything is done: one that is no map fails nothing after it
            answers.badKeep = asUser(users.orderDesk, () =>
                lib.page("Orders/Orders/applyOrderBatch", {
                    batch: "hold",
                    selectedKeys: orderId("MINE"),
                    reason: "Spec",
                    keep: "{list"
                })
            ).errors
            answers.heldAfter = sorted(find(users.agent, "held"))
            return answers
        },
        then(r) {
            r.mayOpen.map(id => id.split("_").at(-1)).join() == "APPROVED,FEE,MINE,NOBODY,OWN,TWO"
            r.all.join() == r.mayOpen.join()
            r.count == 6
            r.counts.open == 6 && r.counts.awaiting == 5 && r.counts.toShip == 1 && r.counts.late == 5 && r.counts.held == 0
            r.late.length == 5 && r.late.every(id => r.mayOpen.includes(id) && !id.endsWith("FEE"))
            r.lateText == "Late, due 2 May 2001"
            r.firstTwo == [2, 6]
            r.bySecond == [[], 0]
            r.canHold == [false, true, false]
            r.held == "FEE:ok OTHER:RECORD_UNAVAILABLE TWO:ok"
            r.heldList.map(id => id.split("_").at(-1)).join() == "FEE,TWO"
            r.heldText != ""
            String(r.byAgent).includes("PERMISSION_DENIED")
            String(r.noReason).includes("COMMENT_REQUIRED")
            String(r.approveByDesk).includes("PERMISSION_DENIED")
            r.released == "FEE:ok MINE:NO_HOLD"
            r.badKeep == []
            r.heldAfter.map(id => id.split("_").at(-1)).join() == "MINE,TWO"
        },
        cleanup() {
            system(() =>
                ec.transaction.runRequireNew(60, "Error removing the spec orders", () => {
                    for (const entity of ["mantle.order.OrderHoldReason", "mantle.order.OrderItem"])
                        ec.entity.find(entity).condition("orderId", "in", state.scopeOrders).deleteAll()
                    removeOrders(state.scopeOrders)
                    for (const entity of ["mantle.party.PartyRole", "mantle.party.Organization", "mantle.party.Party"])
                        ec.entity.find(entity).condition("partyId", "in", state.scopeParties).deleteAll()
                })
            )
        }
    }
)

feature(
    "Customer360 of a shared customer lists only the user's organizations' orders and communications; another organization's customer is not found",
    {
        when() {
            const orderList = detail => Array.from(detail.customerDetail?.orderRows || []).map(row => row.orderId)
            const retail = asUser(users.agent, () =>
                invoke(customers + "get#Customer360", {customerPartyId: ids.sharedCustomerId})
            )
            const services = asUser(users.services, () =>
                invoke(customers + "get#Customer360", {customerPartyId: ids.sharedCustomerId})
            )
            const events = user =>
                asUser(user, () =>
                    Array.from(
                        invoke(customers + "get#CustomerActivities", {customerPartyId: ids.sharedCustomerId}).eventRows || []
                    ).map(row => row.communicationEventId)
                )
            const retailEvents = events(users.agent)
            const servicesEvents = events(users.services)
            const otherCustomer = asUser(users.agent, () =>
                invoke(customers + "get#Customer360", {customerPartyId: ids.otherCustomerId})
            )
            return {
                retail: orderList(retail),
                services: orderList(services),
                shared: retail.customerDetail?.shared,
                retailEvents,
                servicesEvents,
                otherCustomer
            }
        },
        then({retail, services, shared, retailEvents, servicesEvents, otherCustomer}) {
            shared == true
            retail.includes("BOSS_CS_SPEC_ACME_RETAIL")
            !retail.includes("BOSS_CS_SPEC_ACME_SERVICES")
            services.includes("BOSS_CS_SPEC_ACME_SERVICES")
            !services.includes("BOSS_CS_SPEC_ACME_RETAIL")
            retailEvents.includes("BOSS_CS_SPEC_ACME_MSG_RETAIL")
            !retailEvents.includes("BOSS_CS_SPEC_ACME_MSG_SERVICES")
            servicesEvents.includes("BOSS_CS_SPEC_ACME_MSG_SERVICES")
            !servicesEvents.includes("BOSS_CS_SPEC_ACME_MSG_RETAIL")
            otherCustomer.customerFound == false
            otherCustomer.customerDetail == null
        }
    }
)

feature(
    "order amounts show to a price reader, invoice amounts to a receivables reader, the credit status to a credit reader, and no payment details to anyone",
    {
        when() {
            const invoice = user => asUser(user, () => invoke(orders + "get#InvoiceDetail", {invoiceId: state.invoiceId}).detail)
            const customer = user =>
                asUser(user, () => invoke(customers + "get#Customer360", {customerPartyId: ids.customerId}).customerDetail)
            // an acknowledged invoice of the same seller and customer, which a copy may be sent of (Big-Reviews1 3.4: the issued set)
            const acked = system(() => {
                const source = ec.entity.find("mantle.account.invoice.Invoice").condition("invoiceId", state.invoiceId).one()
                const invoiceId = "BOSS_CS_SPEC_ACKED_INV"
                invoke("create#mantle.account.invoice.Invoice", {
                    invoiceId,
                    invoiceTypeEnumId: "InvoiceSales",
                    fromPartyId: source.fromPartyId,
                    toPartyId: source.toPartyId,
                    statusId: "InvoiceFinalized",
                    invoiceDate: ec.user.nowTimestamp,
                    currencyUomId: source.currencyUomId
                })
                for (const statusId of ["InvoiceSent", "InvoiceAcked"]) {
                    const {lastUpdatedStamp} = ec.entity.find("mantle.account.invoice.Invoice").condition("invoiceId", invoiceId).one()
                    invoke("update#mantle.account.invoice.Invoice", {invoiceId, statusId, lastUpdatedStamp})
                }
                return invoiceId
            })
            return {
                agentInvoice: invoice(users.agent),
                arInvoice: invoice(users.returnsReceivables),
                ackedInvoice: asUser(users.returnsReceivables, () => invoke(orders + "get#InvoiceDetail", {invoiceId: acked}).detail),
                agentCustomer: customer(users.agent),
                readerCustomer: customer(users.read),
                readerOrder: asUser(users.read, () => invoke(orders + "get#OrderRecord", {orderId: ids.deliveredOrderId}))
            }
        },
        then({agentInvoice, arInvoice, ackedInvoice, agentCustomer, readerCustomer, readerOrder}) {
            agentInvoice.moneyRead == false
            agentInvoice.invoice.totalText == "Withheld"
            agentInvoice.lineRows.every(row => row.amountText == "Withheld")
            agentInvoice.paymentRows == []
            agentInvoice.canSendCopy == false
            arInvoice.moneyRead == true
            arInvoice.invoice.totalText != "Withheld"
            arInvoice.canSendCopy == true
            ackedInvoice.invoice.statusId == "InvoiceAcked" && ackedInvoice.canSendCopy == true
            agentCustomer.credit.read == true
            readerCustomer.credit.read == false
            readerCustomer.credit.rows == []
            agentCustomer.invoiceRows.every(row => row.totalText == "Withheld")
            agentCustomer.orderRows.every(row => row.totalText != "Withheld")
            readerCustomer.orderRows.every(row => row.totalText == "Withheld")
            readerOrder.orderFound == true && readerOrder.amountsShown == false
            readerOrder.order.totalText == "Withheld"
            readerOrder.parts[0].lines.every(row => row.unitText == "Withheld" && row.totalText == "Withheld")
            !JSON.stringify(agentCustomer).includes("4111111111111111")
            !JSON.stringify(agentCustomer).includes("CustJqpCc")
        }
    }
)

feature("Customer360 shows a customer's identifications, masked, only to a receivables editor (SEC-BAP-98)", {
    when() {
        system(() =>
            ec.service
                .sync()
                .name("store#mantle.party.PartyIdentification")
                .parameters({partyId: ids.customerId, partyIdTypeEnumId: "PtidPassport", idValue: "CSP98765432"})
                .call()
        )
        const shown = user =>
            asUser(user, () =>
                Array.from(
                    invoke(customers + "get#Customer360", {customerPartyId: ids.customerId}).customerDetail.identifications
                )
            )
        return {agent: shown(users.agent), receivables: shown(users.returnsReceivables)}
    },
    then({agent, receivables}) {
        agent == []
        receivables.length == 1
        receivables[0].value == "•••• 5432"
        !JSON.stringify(receivables).includes("CSP98765432")
    },
    cleanup() {
        system(() =>
            ec.entity
                .find("mantle.party.PartyIdentification")
                .condition({partyId: ids.customerId, partyIdTypeEnumId: "PtidPassport"})
                .deleteAll()
        )
    }
})

// The order page's read (get#OrderPage, OrderPages.js): one first action, its links and what More offers, from what each user
// may do; and the one answer to a missing order, another organization's and an app or a user the order is closed to.
feature("the order page's first action, links and More are what the user may do; a hidden and a missing order answer alike", {
    when() {
        const orderId = "BOSS_CS_SO_HELD"
        const read = (user, parameters = {}) =>
            asUser(
                user,
                () =>
                    invoke(
                        "ironstone.shared.OrderPageServices.get#OrderPage",
                        Object.assign({orderId, appRoot: "CustomerService"}, parameters)
                    ),
                false
            )
        const print = user =>
            asUser(
                user,
                () => lib.refusal("ironstone.shared.OrderPageServices.get#OrderPrint", {orderId, appRoot: "CustomerService"}),
                false
            )
        // a part of 25 lines, the last one short, and one of 10
        const lines = (count, last = {}) => Array.from({length: count}, (row, i) => Object.assign({openText: "1"}, i === count - 1 ? last : {}))
        const {partsOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPages.js")
        const long = (filter, showAll) => {
            const found = partsOf({parts: [{lines: lines(25, {openText: "", shortText: "2"})}, {lines: lines(10)}]}, filter, showAll)
            return found.parts.map(part => part.lines.length + "+" + part.hiddenCount).join(" ") + (found.lineView.cut ? " cut" : "")
        }
        return {
            long: [long("all", false), long("all", true), long("open", false), long("short", false)].join(", "),
            agent: read(users.agent),
            delivered: read(users.agent, {orderId: ids.deliveredOrderId}),
            desk: read(users.orderDesk),
            reader: read(users.read),
            missing: read(users.agent, {orderId: "BOSS_CS_SPEC_NONE"}),
            hidden: read(users.agent, {orderId: ids.otherOrderId}),
            outsider: read("sales.rep"),
            otherApps: ["Purchasing", "Insights", "", null, "constructor"].map(appRoot => read(users.agent, {appRoot})),
            readerPrint: print(users.read)
        }
    },
    then(r) {
        r.agent.orderFound == true
        r.agent.primary == "newCase"
        r.agent.links.newCase.startsWith("/qapps/CustomerService/Cases/NewCase?orderId=BOSS_CS_SO_HELD&customerPartyId=")
        r.agent.can.linkCase.allowed == true
        r.agent.can.edit.allowed == false
        r.agent.can.reorder.shown == false
        r.agent.facts.find(row => row.key == "total").text == r.agent.order.totalText
        r.agent.facts.filter(row => row.main).length <= 4
        // held before its approval: the hold stands after the last stage the order reached, and the alert says who releases it
        r.agent.stages.statusIds.join() == "OrderOpen,OrderPlaced,OrderHold,OrderApproved,OrderCompleted"
        r.agent.stages.labels.OrderHold == r.agent.order.statusText
        const holdAlert = r.agent.alerts.find(row => row.key == "hold")
        holdAlert.action == null && holdAlert.note != "" && holdAlert.note == r.agent.holds[0].releaserText
        r.agent.totalRows.at(-1).text == r.agent.order.totalText
        // what the header says is not said again beside the items, and what its alert says is not said in the header
        !r.agent.parts[0].facts.some(row => ["customer", "shipBy", "reference"].includes(row.key)) && r.agent.parts[0].facts.some(row => row.key == "email")
        // of what has shipped: a return, and the shipment's tracking from the header
        r.delivered.can.return.allowed == true
        r.delivered.links.newReturn.startsWith("/qapps/CustomerService/Returns/NewReturn?orderId=")
        r.delivered.facts.find(row => row.key == "shipped").url != null
        r.delivered.linked.some(row => row.key == "invoices" && row.rows[0].url.includes("InvoiceDetail"))
        r.delivered.parts[0].lines[0].stateText.includes("Shipped")
        // the order desk takes a case first, and edits beside it
        r.desk.primary == "newCase" && r.desk.second == "edit"
        r.agent.second == "proposeChange"
        // a hold placed by hand on an order that is not approved is the desk's to release, from its alert
        r.desk.alerts.find(row => row.key == "hold").action == "release" && r.desk.holds[0].releaserText == ""
        r.desk.can.linkCase.allowed == true
        r.reader.primary == "" && r.reader.second == ""
        r.reader.order.totalText == "Withheld"
        Object.values(r.reader.can).every(row => !row.allowed || row === r.reader.can.changesLog)
        r.missing.orderFound == false
        r.missing.order == null
        r.missing.unavailableText != ""
        JSON.stringify(r.hidden) == JSON.stringify(r.missing)
        JSON.stringify(r.outsider) == JSON.stringify(r.missing)
        r.otherApps.every(row => row.orderFound == false && row.order == null && row.parts == null && row.unavailableText != "")
        r.readerPrint.includes("PERMISSION_DENIED")
        r.long == "20+5 10+0 cut, 25+0 10+0, 20+4 10+0 cut, 1+0 0+0"
    }
})
feature("a case's linked order opens OrderDetail here, named by its kind", {

    when() {
        const detail = asUser(users.agent, () => invoke(cases + "get#CaseDetail", {requestId: ids.thermostatCaseId}).detail)
        return {orderLink: Array.from(detail.links || []).find(row => row.recordId === ids.deliveredOrderId)}
    },
    then({orderLink}) {
        orderLink.url == "/qapps/CustomerService/Orders/OrderDetail?orderId=" + ids.deliveredOrderId
        orderLink.recordText.startsWith("Sales order " + ids.deliveredOrderId)
    }
})

feature(
    "Products' Customer Service context: no cost or supplier price, price read by permission, the customer-serving facilities",
    {
        when() {
            const context = user =>
                // as a mounted screen calls it (its root's authorization covers it), so the call itself is not authorized here
                asUser(
                    user,
                    () => invoke("ironstone.products.CatalogServices.get#SharedContext", {appRoot: "CustomerService"}),
                    false
                )
            return {agent: context(users.agent), reader: context(users.read)}
        },
        then({agent, reader}) {
            agent.capabilities.read == true
            agent.capabilities.costRead == false
            agent.capabilities.supplierPriceRead == false
            agent.capabilities.marginRead == false
            agent.capabilities.priceRead == true
            agent.productTabs.includes("Prices")
            !agent.productTabs.includes("Costs")
            !agent.productTabs.includes("Suppliers")
            agent.facilityIds.includes("ZIRET_WH")
            reader.capabilities.priceRead == false
            !reader.productTabs.includes("Prices")
            agent.sharedLinks["Prices/PriceExplain"] == "//CustomerService/Availability/PriceExplain"
        }
    }
)

// CS-UI-003: a row of Customers' search linked Customer360 by the service's plain URL, and the shell's walk of that path, which
// runs no always-actions and so has no appRoot, chose Customer360's Contact tab ("Contact is not offered here")
feature("Customers' search opens a customer's Customer360 on its ServiceOverview tab", {
    when() {
        const term = "joe@public.com"
        return {customers: asUser(users.agent, () => webPage("CustomerService", "Customers/Customers", {term}, "html"))}
    },
    then({customers}) {
        customers.errors.length == 0
        customers.output.includes("Joe Public")
        linkTo(customers.output, "Customers/Customer360/ServiceOverview").includes("customerPartyId=" + ids.customerId)
    }
})

feature("OrderDetail's and Customer360's Customer Service branches render for the agent (qvt)", {
    when() {
        // without a mail account of theirs, so the resend has none to send from
        const account = active =>
            system(() =>
                invoke("update#moqui.basic.email.EmailAccountUser", {
                    emailAccountUserId: "DEMO_CS_BOSS_CS_AGENT",
                    thruDate: active ? null : ec.user.nowTimestamp
                })
            )
        account(false)
        const held = asUser(users.agent, () => lib.page("Orders/OrderDetail", {orderId: "BOSS_CS_SO_HELD"}))
        account(true)
        const customer = asUser(users.agent, () => lib.page("Customers/Customer360", {customerPartyId: ids.customerId}))
        const other = asUser(users.agent, () => lib.page("Orders/OrderDetail", {orderId: ids.otherOrderId}))
        const conversation = asUser(users.agent, () =>
            lib.page("Customers/Customer360/Conversation", {customerPartyId: ids.customerId, lastStandalone: "true"})
        )
        return {held, customer, other, conversation}
    },
    then({held, customer, other, conversation}) {
        const resend = held.output.split('id="ServiceResendConfirmation"')[1].split("</m-container-dialog>")[0]
        held.status == 200
        held.errors == []
        held.output.includes("Order BOSS_CS_SO_HELD")
        held.output.includes("Waiting for the customer to confirm the delivery address")
        held.output.includes("Resend confirmation")
        held.output.includes("Link to case")
        // who releases the hold in place of a button, no empty box, and nothing the agent has no right to
        held.output.includes("releases it")
        resend.includes("Send: You have no mail account to send from") && !resend.includes('type="submit"')
        held.output.includes('id="ServiceResendConfirmation"') && held.output.includes('id="SalesOrderProposeChange"')
        !["SalesOrderRelease", "SalesOrderEdit", "SalesOrderHold", "SalesOrderCancel", "SalesOrderAddLines"].some(id => held.output.includes('id="' + id))
        !held.output.includes("Shipments · ") && !held.output.includes("Payments · ")
        // neither the order nor the customer (a person) has an address the agent reads: no View map (design-crosscut §3.32;
        // MapLinks.js placeShown)
        !held.output.includes("View map")
        customer.status == 200
        customer.errors == []
        customer.output.includes("Joe Public")
        customer.output.includes("Open cases")
        customer.output.includes("CustomerServiceCustomerTabs")
        // Big-Reviews1 6.4: the customer's Conversation tab, the chatter of the customer party
        conversation.status == 200
        conversation.output.includes('<m-chatter id="CustomerChatter" record-entity="mantle.party.Party" record-id="' + ids.customerId + '"')
        !customer.output.includes("View map")
        !customer.output.includes("AccountingCustomerTabs")
        !customer.output.includes("Customer statement")
        other.output.includes("Order not available")
    }
})

// the one render of Orders (html, from the webroot so the app's screen links resolve): the Ordered period's days (thru
// inclusive), each row's links and actions
feature("Orders renders the lookup's rows for the agent with their links and actions", {
    when() {
        return asUser(users.agent, () =>
            webPage(
                "CustomerService",
                "Orders/Orders",
                {term: sortName, entryDate_from: "2001-03-09", entryDate_thru: "2001-03-10"},
                "html"
            )
        )
    },
    then(page) {
        page.status == 200
        page.errors == []
        // A on the thru day is in; B on the day after and C before the from day are not
        page.output.includes("BOSS_CS_SPEC_LOOKUP_A")
        !page.output.includes("BOSS_CS_SPEC_LOOKUP_B")
        !page.output.includes("BOSS_CS_SPEC_LOOKUP_C")
        // a search is of every list, each with its count, and the agent, who may hold none, has nothing to select them for
        page.output.includes("All · 1") && page.output.includes("Held · 0")
        !page.output.includes("OrderBatchHold")
        linkTo(page.output, "Customers/Customer360", {subscreens: true}).includes("customerPartyId=" + ids.sharedCustomerId)
        linkTo(page.output, "Cases/NewCase").includes("orderId=BOSS_CS_SPEC_LOOKUP_A")
        linkTo(page.output, "Returns/NewReturn").includes("orderId=BOSS_CS_SPEC_LOOKUP_A")
        !page.output.includes("More orders may match")
    }
})
