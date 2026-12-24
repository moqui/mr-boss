// Commerce orders, carts and customers (impl-commerce P8; design-commerce §6, §10): the store operations in Commerce's
// context by store scope (the operator's demo-store order with its Payment hold, which the operator cannot release; the
// reader and the other organization refused), its order record in Commerce's context, read only, the record link and palette of a
// store order under Commerce for a user Customer Service does not take (F8, F42) while a Customer Service user keeps its own, and the
// one qvt render of the order page and of CartDetail. The worklist rules themselves are Mantle's (StoreOperations). The walk is
// the acceptance CommerceOrdersWalk.
// Run: ./moq test mr-boss --spec CommerceOrders
const lib = ec.resource.script("component://mr-boss/test/Commerce/CommerceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = lib
const {webPage, linkTo, hostHrefs} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const O = "mantle.order.StoreOperationsServices."
const prefix = "BOSS_COM8"
const orderId = prefix + "_HELD",
    cartId = prefix + "_CART",
    otherOrderId = prefix + "_DIGITAL"
const as = (user, service, parameters = {}) => asUser(user, () => invoke(O + service, parameters), false)
const refused = (user, service, parameters = {}) => asUser(user, () => refusal(service, parameters), false)
const code = message => (/([A-Z][A-Z0-9_]+):/.exec(message || "") || [])[1] || (message ? "ERROR" : "")
const make = (entity, values) =>
    ec.service
        .sync()
        .name("create#" + entity)
        .parameters(values)
        .call()
let holdId = null

function storeOrder(id, statusId, productStoreId = ids.storeId, vendorPartyId = ids.organizationId) {
    make("mantle.order.OrderHeader", {
        orderId: id,
        productStoreId,
        statusId,
        currencyUomId: "USD",
        entryDate: ec.user.nowTimestamp,
        placedDate: statusId === "OrderOpen" ? null : ec.user.nowTimestamp,
        grandTotal: 25
    })
    make("mantle.order.OrderPart", {
        orderId: id,
        orderPartSeqId: "01",
        vendorPartyId,
        customerPartyId: ids.customerId,
        statusId
    })
    make("mantle.order.OrderItem", {
        orderId: id,
        orderItemSeqId: "01",
        orderPartSeqId: "01",
        itemTypeEnumId: "ItemProduct",
        productId: "BOSS_CS_FILTER",
        itemDescription: "Commerce spec item",
        // what is left of two after one was cancelled (cancel#OrderItem takes it off the quantity)
        quantity: 1,
        quantityCancelled: 1,
        unitAmount: 25
    })
}

spec({
    setupSpec() {
        login("john.doe")
        system(() => {
            storeOrder(orderId, "OrderApproved")
            holdId = make("mantle.order.OrderHoldReason", {
                orderId,
                holdTypeEnumId: "OhtPayment",
                holdComment: "The capture failed after placement",
                placedDate: ec.user.nowTimestamp
            }).orderHoldReasonId
            storeOrder(cartId, "OrderOpen")
            // Biziwork Services' digital store, another organization's
            storeOrder(otherOrderId, "OrderApproved", ids.otherStoreId, ids.otherOrganizationId)
            make("mantle.order.StoreCartAccess", {
                storeCartAccessId: prefix + "_ACCESS",
                orderId: cartId,
                productStoreId: ids.storeId,
                customerPartyId: ids.customerId,
                lastActivityDate: ec.user.nowTimestamp,
                createdDate: ec.user.nowTimestamp
            })
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("each attention filter's count is of the rows it has, within the rest of the find; a payment filter has none", {
    when() {
        const find = values => as(users.operator, "find#StoreOrders", values)
        const counted = more => {
            const {counts} = find({withCounts: true, ...more})
            return Object.entries(counts)
                .map(([name, count]) => [
                    name,
                    count,
                    find({attention: name === "all" ? "" : name, pageSize: 1000, ...more}).orders.length
                ])
                .filter(([, count, rows]) => count !== rows)
                .concat(counts.all > 0 ? [] : ["nothing"])
        }
        const none = find({withCounts: true, payment: "unpaid"}).counts
        return {wrong: JSON.stringify([...counted({}), ...counted({statusId: "OrderHold"})]), none: none || null}
    },
    then({wrong, none}) {
        wrong == "[]"
        none == null
    }
})

feature("the demo store's held order by store scope: the operator reads its hold and cannot release it, others are refused", {
    when() {
        const link = user =>
            asUser(user, () =>
                invoke("ironstone.commons.PaletteServices.get#RecordLink", {
                    recordEntityName: "mantle.order.OrderHeader",
                    id: orderId
                })
            ).url || null
        return {
            held: as(users.operator, "find#StoreOrders", {attention: "paymentHold", pageSize: 100}).orders || [],
            detail: as(users.operator, "get#StoreOrder", {orderId}),
            release: refused(users.operator, "mantle.order.OrderServices.release#OrderHold", {
                orderHoldReasonId: holdId,
                releaseComment: "Released from Commerce"
            }),
            reader: refused(users.read, O + "find#StoreOrders", {}),
            other: refused(users.operator, O + "get#StoreOrder", {orderId: otherOrderId}),
            operatorLink: link(users.operator),
            serviceLink: link("customerservice.orderdesk"),
            otherLink: link(users.services),
            palette:
                asUser(users.operator, () =>
                    invoke("ironstone.commerce.ContextServices.search#Records", {text: prefix, limit: 10})
                ).rows || [],
            // a Commerce reader without COMMERCE_ORDER_VIEW finds no store order in the palette
            readerPalette:
                asUser(users.read, () => invoke("ironstone.commerce.ContextServices.search#Records", {text: prefix, limit: 10}))
                    .rows || []
        }
    },
    then(r) {
        r.held.some(row => row.orderId == orderId && row.paymentHold)
        r.detail.holds[0].payment == true
        r.detail.items[0].cancelledText == "1"
        r.detail.items[0].amountText == "$25.00"
        code(r.release) == "PERMISSION_DENIED"
        code(r.reader) == "PERMISSION_DENIED"
        code(r.other) == "RECORD_UNAVAILABLE"
        r.operatorLink == "/qapps/Commerce/Orders/OrderDetail?orderId=" + orderId
        r.serviceLink.startsWith("/qapps/CustomerService/")
        r.otherLink == null
        r.palette.some(row => row.recordId == orderId && row.recordEntity == "mantle.order.OrderHeader")
        r.palette.some(row => row.url == "/qapps/Commerce/Orders/CartDetail?orderId=" + cartId)
        r.readerPalette == []
    }
})

// The order record (Mantle's OrderRecords.js) by Commerce's own check: the operator reads their store's order with its amounts,
// without who changed a price or placed a hold and why, and changes nothing of it; a cart and another organization's order are
// not found, and a user without COMMERCE_ORDER_VIEW is refused.
feature("the order record in Commerce: the operator reads their store's order and changes nothing; others are refused", {
    when() {
        const service = "mantle.order.OrderRecordServices.get#OrderRecord"
        // a price entered with its reason, and back
        system(() => {
            for (const unitAmount of [21, 25])
                call("update#mantle.order.OrderItem", {
                    orderId,
                    orderItemSeqId: "01",
                    unitAmount,
                    unitAmount_changeReason: "Matched a competitor",
                    priceOverrideReason: "Matched a competitor",
                    priceOverrideUserId: ec.user.userId
                })
        })
        const record = id => asUser(users.operator, () => invoke(service, {orderId: id, appRoot: "Commerce"}), false)
        return {
            own: record(orderId),
            // the same order as Sales' record: the operator has no read of Sales
            sales: asUser(users.operator, () => invoke(service, {orderId}), false),
            other: record(otherOrderId),
            cart: record(cartId),
            reader: refused(users.read, service, {orderId, appRoot: "Commerce"}),
            page: asUser(
                users.operator,
                () => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Commerce"}),
                false
            ),
            closedPage: asUser(
                users.read,
                () => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Commerce"}),
                false
            )
        }
    },
    then(r) {
        r.own.orderFound == true
        r.own.order.storeName != ""
        r.own.order.held == true
        r.own.parts[0].lines[0].totalText == "$25.00"
        r.own.holds[0].typeText == "Payment"
        r.own.holds[0].placedByName == ""
        r.own.parts[0].lines[0].priceHistory == []
        // the unit price and amount, and nothing of how the price came to be
        r.own.parts[0].lines[0].listText == ""
        r.own.parts[0].lines[0].calculatedText == ""
        r.own.parts[0].lines[0].priceSourceText == ""
        r.own.parts[0].lines[0].priceSource == null
        r.own.history.every(row => row.userName == "" && row.reason == "" && row.fieldName != "unitAmount")
        JSON.stringify(r.own).includes("Matched a competitor") == false
        r.own.holds[0].can.release.allowed == false
        r.own.alerts.some(alert => alert.key == "hold")
        r.own.can.edit.allowed == false
        r.own.can.addPayment.allowed == false
        r.own.can.hold.allowed == false
        r.own.store.canReorder == true
        r.sales.orderFound == false
        r.sales.order == null
        r.other.orderFound == false
        r.other.order == null
        r.cart.orderFound == false
        code(r.reader) == "PERMISSION_DENIED"
        // the page's read: Order again first, the customer's page here, and nothing to change
        r.page.primary == "reorder"
        r.page.order.customerUrl.startsWith("/qapps/Commerce/Customers/Customer360?customerPartyId=")
        r.page.links.newCase == null && r.page.links.newReturn == null
        Object.entries(r.page.can).filter(([key, row]) => row.allowed && !["reorder", "print", "changesLog"].includes(key)) == []
        r.closedPage.orderFound == false && r.closedPage.order == null && r.closedPage.unavailableText != ""
    }
})

// A store manager of two organizations limited to one store (StoreStaff): its orders with their amounts and payments, no change of
// one, and nothing of the other store's by any list, search, count or link; the other organization's manager the other way round
feature("a store manager reads the orders of their own stores with amounts and changes none; another store's are nowhere", {
    when() {
        const page = "ironstone.shared.OrderPageServices.get#OrderPage"
        const seen = user => {
            const read = (service, parameters = {}) => as(user, service, Object.assign({pageSize: 100}, parameters))
            const search = text =>
                asUser(user, () => invoke("ironstone.commerce.ContextServices.search#Records", {text, limit: 20}))
            const link = id =>
                asUser(user, () =>
                    invoke("ironstone.commons.PaletteServices.get#RecordLink", {
                        recordEntityName: "mantle.order.OrderHeader",
                        id
                    })
                )
            const summary = read("get#StoreWorkSummary")
            const answers = {
                orders: read("find#StoreOrders", {term: prefix}),
                everyStore: read("find#StoreOrders", {productStoreId: ""}),
                carts: read("find#StoreCarts"),
                recent: summary.recentOrders,
                palette: search(prefix),
                record: search(otherOrderId),
                link: link(otherOrderId)
            }
            return {
                orderIds: answers.orders.orders.map(row => row.orderId),
                paymentHolds: summary.counts.paymentHolds,
                text: JSON.stringify(answers),
                link: link(orderId).url || "",
                own: asUser(user, () => invoke(page, {orderId, appRoot: "Commerce"}), false),
                other: asUser(user, () => invoke(page, {orderId: otherOrderId, appRoot: "Commerce"}), false),
                otherStore: refused(user, O + "get#StoreOrder", {orderId: otherOrderId}),
                named: refused(user, O + "find#StoreOrders", {productStoreId: ids.otherStoreId})
            }
        }
        const line = {orderId, orderRevision: 1, orderItemSeqId: "01"}
        const writes = [
            ["mantle.order.SalesOrderServices.store#SalesOrderLine", Object.assign({quantity: 3}, line)],
            ["mantle.order.SalesOrderServices.cancel#SalesOrder", {orderId, orderRevision: 1, reason: "Spec"}],
            ["mantle.order.SalesOrderServices.hold#SalesOrder", {orderId, holdTypeEnumId: "OhtManual", holdComment: "Spec"}],
            ["mantle.order.OrderServices.release#OrderHold", {orderHoldReasonId: holdId, releaseComment: "Spec"}],
            [
                "mantle.order.OrderChangeServices.propose#OrderChange",
                {orderId, orderChangeKindEnumId: "OckCancel", reason: "Spec"}
            ],
            [O + "reorder#StoreOrder", {orderId, operationKey: "com-orders-manager"}]
        ]
        return {
            manager: seen(users.storeStaff),
            services: seen(users.services),
            writes: writes.map(([service, parameters]) => refused(users.storeStaff, service, parameters)).filter(text => !text)
        }
    },
    then({manager, services, writes}) {
        manager.orderIds == [orderId]
        manager.paymentHolds > 0
        manager.link == "/qapps/Commerce/Orders/OrderDetail?orderId=" + orderId
        !manager.text.includes(otherOrderId)
        manager.own.orderFound == true
        manager.own.parts[0].lines[0].totalText == "$25.00"
        manager.own.primary == "" && manager.own.second == ""
        Object.entries(manager.own.can).filter(([key, row]) => row.allowed && !["print", "changesLog"].includes(key)) == []
        manager.other.orderFound == false && manager.other.order == null
        code(manager.otherStore) == "RECORD_UNAVAILABLE"
        manager.named != ""
        writes == []
        services.orderIds == [otherOrderId]
        services.paymentHolds == 0
        !services.text.includes(orderId)
        services.own.orderFound == false
        services.other.orderFound == true
    }
})

// OrderDetail under Commerce and CartDetail, each rendered once (qvt): the held order on the order page, its Payment hold an alert
// that says who releases it, and Order again; the cart's summary, activity and recovery history (P10: none sent, the store's recovery off)
feature("OrderDetail in Commerce shows the Payment hold to read with Order again and no edit, and CartDetail the cart", {
    when() {
        return asUser(users.operator, () => ({
            order: lib.page("Orders/OrderDetail", {orderId}),
            // from the web root, where the customer link's sharedLinks path resolves as in the browser
            cart: webPage("Commerce", "Orders/CartDetail", {orderId: cartId})
        }))
    },
    then(r) {
        r.order.status == 200
        r.order.errors == []
        r.order.output.includes("On hold: Payment")
        r.order.output.includes("The capture failed after placement")
        r.order.output.includes("A payment operator in Accounting releases it")
        !r.order.output.includes("SalesOrderRelease")
        !r.order.output.includes("SalesOrderEdit") && !r.order.output.includes("ProposeChange")
        r.order.output.includes("Order again")
        // the order has no ship-to address: no View map (design-crosscut §3.32; MapLinks.js placeShown)
        !r.order.output.includes("View map")
        !r.order.output.includes("Not available")
        r.cart.status == 200
        r.cart.errors == []
        r.cart.output.includes("Cart summary")
        r.cart.output.includes("Commerce spec item")
        r.cart.output.includes("No recovery sent")
        // P10: the recovery history with its reason (the demo store's recovery is off)
        r.cart.output.includes("Recovery history")
        r.cart.output.includes("Recovery is off for this store")
        // the customer links are screen links, not plain //Commerce URLs (PPL-UI-001 sweep)
        hostHrefs(r.order.output).concat(hostHrefs(r.cart.output)) == []
        // the cart's customer link (a sharedLinks path with its query in the url) resolves to Customer360 with the customer
        linkTo(r.cart.output, "Commerce/Customers/Customer360", {subscreens: true}).includes("customerPartyId=")
    }
})
