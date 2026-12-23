// Customer Service customers and orders (impl-customer-service P3; CaseServices.find#ServiceOrders, CustomerServices,
// OrderServices, Orders.js, Customers.js; the confirmation's rules are Mantle's, tested in mr-mantle test/order/
// OrderConfirmations): the order lookup's exact id first and a missing and another organization's id answered alike (F30);
// Customer360 of a shared customer listing only the user's organizations' orders (F74); the audience of §2 (order amounts
// withheld without price read, invoice amounts without receivables read, the credit status only for a credit reader, no payment details); a case's linked
// records opening Customer Service; Products' Customer Service context (no cost or supplier price, price read by permission,
// the customer-serving facilities, F52); the order lookup's filters (the Ordered period's boundary, a tracking code, store and
// sales channel), its order in the query before the paging (Total only for a price reader) and the truncated flag; the order
// desk taking and editing its organization's order with its own grants, with every read of Sales as closed to it as to the
// agent, who only proposes; and the one render of Orders (html), and of OrderDetail's and Customer360's Customer Service branches (qvt).
// Run: ./moq test mr-boss --spec CustomerServiceOrders
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, invoke} = lib
const {webPage, linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const cases = "ironstone.customerservice.CaseServices."
const customers = "ironstone.customerservice.CustomerServices."
const orders = "ironstone.customerservice.OrderServices."
const sales = "mantle.order.SalesOrderServices."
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
            orderIds(empty) == []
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
            period.truncated == false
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

feature("the order lookup reads at most 200 orders and says when more match", {
    when() {
        const capIds = Array.from({length: 201}, (unused, index) => "BOSS_CS_SPEC_CAP_" + String(index).padStart(3, "0"))
        state.capIds = capIds
        const entryDate = agentTime("2000-06-01 00:00")
        // in one transaction each way, not one for each row
        system(() =>
            ec.transaction.runRequireNew(60, "Error making the spec orders", () =>
                ec.entity.createBulk(capIds.flatMap(orderId => orderValues(orderId, {orderName: "BOSS CS spec cap", entryDate})))
            )
        )
        return asUser(users.agent, () => invoke(cases + "find#ServiceOrders", {term: "BOSS CS spec cap"}))
    },
    then(found) {
        found.truncated == true
        found.ordersCount == 200
        found.orders.length == 20
    },
    cleanup() {
        system(() => ec.transaction.runRequireNew(60, "Error removing the spec orders", () => removeOrders(state.capIds)))
    }
})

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
                readerOrder: asUser(users.read, () => invoke(orders + "get#OrderDetail", {orderId: ids.deliveredOrderId}).detail)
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
            readerOrder.amountRead == false
            readerOrder.order.totalText == "Withheld"
            readerOrder.itemRows.every(row => row.priceText == "Withheld" && row.amountText == "Withheld")
            !JSON.stringify(agentCustomer).includes("4111111111111111")
            !JSON.stringify(agentCustomer).includes("CustJqpCc")
        }
    }
)

// The order desk's reach (Mantle's SalesAccess.js deskScope; its rules are Mantle's SalesOrderEdits), with artifact authorization
// on, so by the groups' own grants. What Sales answers the desk is what it answers the agent, who does not hold SALES_ORDER_EDIT.
feature(
    "the order desk takes, edits and cancels an order of its organization and reads nothing of Sales; the agent only proposes",
    {
        when() {
            const revisionOf = orderId =>
                Number(
                    ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).disableAuthz().one().orderRevision
                )
            const edit = (user, service, orderId, parameters) =>
                asUser(user, () =>
                    lib.refusal(sales + service, Object.assign({orderId, orderRevision: revisionOf(orderId)}, parameters))
                )
            const record = (user, orderId) => asUser(user, () => invoke(orders + "get#OrderRecord", {orderId}))
            const orderId = asUser(users.orderDesk, () =>
                invoke(sales + "create#SalesOrder", {
                    organizationPartyId: ids.organizationId,
                    customerPartyId: ids.companyCustomerId,
                    orderName: "Order desk filters"
                })
            ).orderId
            const line = {
                productId: ids.filterProductId,
                quantity: 2,
                unitAmount: 14,
                overrideReason: "Agreed on the phone"
            }
            const added = edit(users.orderDesk, "store#SalesOrderLine", orderId, line)
            const placed = edit(users.orderDesk, "place#SalesOrder", orderId)
            const terms = {settlementTermId: "Net30", otherPartyOrderId: "JD-PO-77"}
            const changed = edit(users.orderDesk, "update#SalesOrder", orderId, terms)
            const desk = record(users.orderDesk, orderId)
            const agentEdit = edit(users.agent, "store#SalesOrderLine", orderId, line)
            const otherEdit = edit(users.orderDesk, "update#SalesOrder", ids.otherOrderId, terms)
            const agent = record(users.agent, orderId)
            const reader = record(users.read, orderId)
            const services = record(users.services, orderId)
            // the desk's order as Sales' record, and Sales' lists, counts, choices, search and links
            const salesReads = [
                ["mantle.order.OrderRecordServices.get#OrderRecord", {orderId}],
                [sales + "get#SalesOrder", {orderId}],
                [sales + "get#SalesWorkSummary", {}],
                [sales + "clone#SalesOrder", {orderId}],
                ["mantle.sales.SalesWorkspaceServices.find#SalesOrders", {}],
                ["mantle.sales.SalesWorkspaceServices.find#Accounts", {}],
                ["mantle.sales.SalesWorkspaceServices.get#SalesHome", {}],
                ["mantle.sales.SalesWorkspaceServices.get#SalesReports", {}],
                ["mantle.order.SalesQuoteServices.find#Quotes", {}],
                ["mantle.sales.OpportunityServices.find#Opportunities", {}],
                ["mantle.sales.ForecastServices.get#Forecast", {}],
                ["ironstone.sales.ContextServices.get#SharedContext", {}],
                ["ironstone.sales.ContextServices.search#Records", {text: orderId}],
                ["ironstone.sales.ContextServices.get#Choices", {choice: "facilities", organizationPartyId: ids.organizationId}]
            ]
            const answers = user =>
                asUser(
                    user,
                    () =>
                        salesReads.map(([service, parameters]) => {
                            try {
                                return service + " " + JSON.stringify(invoke(service, parameters))
                            } catch (error) {
                                return service + " " + error.message
                            } finally {
                                ec.message.clearErrors()
                            }
                        }),
                    false
                )
            const deskSales = answers(users.orderDesk)
            const agentSales = answers(users.agent)
            const cancelled = edit(users.orderDesk, "cancel#SalesOrder", orderId, {reason: "Entered twice"})
            const after = record(users.orderDesk, orderId)
            const detail = asUser(users.orderDesk, () => invoke(orders + "get#OrderDetail", {orderId}).detail)
            return {
                orderId,
                added,
                placed,
                changed,
                desk,
                agentEdit,
                otherEdit,
                agent,
                reader,
                services,
                deskSales,
                agentSales,
                cancelled,
                after,
                detail
            }
        },
        then(r) {
            r.added == ""
            r.placed == ""
            r.changed == ""
            r.desk.orderFound == true
            r.desk.order.statusId == "OrderPlaced"
            r.desk.can.edit.allowed == true
            r.desk.parts[0].lines[0].quantityText == "2"
            r.desk.parts[0].termText != ""
            r.desk.order.customerUrl.includes("/qapps/CustomerService/")
            r.desk.invoiceAmountsShown == false
            // the agent sees the order, changes nothing and may propose; another organization's desk and agent find no order
            r.agentEdit.includes("RECORD_UNAVAILABLE") ||
                r.agentEdit.includes("PERMISSION_DENIED") ||
                r.agentEdit.includes("not authorized")
            r.otherEdit.includes("RECORD_UNAVAILABLE")
            r.agent.can.edit.allowed == false
            r.agent.parts[0].lines[0].can.edit.allowed == false
            r.agent.can.proposeChange.allowed == true
            r.agent.payments == []
            r.agent.amountsShown == true
            // who changed a price and why is for who may change it
            r.desk.parts[0].lines[0].priceReason == "Agreed on the phone"
            r.agent.parts[0].lines[0].priceReason == ""
            r.agent.parts[0].lines[0].priceByName == ""
            r.agent.history.every(row => row.userName == "" && row.reason == "" && row.fieldName != "unitAmount")
            r.reader.amountsShown == false
            !JSON.stringify(r.reader).includes("28.00")
            r.reader.can.proposeChange.allowed == false
            r.services.orderFound == false
            r.services.order == null
            r.deskSales == r.agentSales
            r.deskSales.every(text => !text.includes("Order desk filters"))
            r.cancelled == ""
            r.after.order.statusId == "OrderCancelled"
        r.detail.itemRows[0].cancelledText == "2"
        r.detail.itemRows[0].amountText == "$0.00"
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
        const held = asUser(users.agent, () => lib.page("Orders/OrderDetail", {orderId: "BOSS_CS_SO_HELD"}))
        const customer = asUser(users.agent, () => lib.page("Customers/Customer360", {customerPartyId: ids.customerId}))
        const other = asUser(users.agent, () => lib.page("Orders/OrderDetail", {orderId: ids.otherOrderId}))
        const conversation = asUser(users.agent, () =>
            lib.page("Customers/Customer360/Conversation", {customerPartyId: ids.customerId, lastStandalone: "true"})
        )
        return {held, customer, other, conversation}
    },
    then({held, customer, other, conversation}) {
        held.status == 200
        held.errors == []
        held.output.includes("Order BOSS_CS_SO_HELD")
        held.output.includes("Waiting for the customer to confirm the delivery address")
        held.output.includes("Resend confirmation")
        held.output.includes("Link to case")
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
        page.output.includes("https://carrier.example/track/" + trackingCode)
        linkTo(page.output, "Customers/Customer360", {subscreens: true}).includes("customerPartyId=" + ids.sharedCustomerId)
        linkTo(page.output, "Cases/NewCase").includes("orderId=BOSS_CS_SPEC_LOOKUP_A")
        linkTo(page.output, "Returns/NewReturn").includes("orderId=BOSS_CS_SPEC_LOOKUP_A")
        !page.output.includes("More than 200 orders match")
    }
})
