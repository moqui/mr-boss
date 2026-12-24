// Create shipment and Create invoice in the menu of a part of the sales order page (OrderPageParts.xml, OrderDialogs.js), in Sales by a
// rep who also has Warehouse's and Accounting's permission for them, and by the same rep without; and the words and the corrected address
// of one part of several. The rules, and two people at the same moment, are Mantle's SalesOrderEdits.
// Run: ./moq test mr-boss --spec OrderPartActions
const {ids, users, asUser, invoke, system} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {one, rows, repOrder, post, product, open, endAddresses} = ec.resource.script("component://mr-boss/test/Shared/OrderDialogsSpecLib.js")
const capture = ec.factory.getTool("MailCapture")
// the rep's work in Warehouse and Accounting
const members = ["BOSS_WAREHOUSE", "BOSS_WAREHOUSE_PICK_SUPERVISOR", "BOSS_ACCOUNTING", "BOSS_ACCOUNTING_AR"].map(
    userGroupId => ({
        userGroupId,
        userId: "BOSS_SAL_REP",
        fromDate: "2026-01-01 00:00:00"
    })
)
const join = () => system(() => members.forEach(member => invoke("create#moqui.security.UserGroupMember", member)))
const leave = () =>
    system(() =>
        members.forEach(({userGroupId, userId}) =>
            ec.entity.find("moqui.security.UserGroupMember").condition({userGroupId, userId}).deleteAll()
        )
    )

spec({
    setupSpec() {
        capture.enable()
    },
    cleanupSpec() {
        endAddresses()
        capture.reset()
    }
})

feature("a part is shipped and invoiced from the order page by who may in Warehouse and Accounting, once each", {
    when() {
        const orderId = repOrder("Dialogs spec shipped order")
        const page = () =>
            asUser(users.rep, () => system(() => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Sales"})))
        const press = (transition, operationKey) => post(transition, {orderId, orderPartSeqId: "01", operationKey})
        join()
        try {
            const placed = {menu: page().parts[0].menu, ship: press("salesShipPart", "odl-3"), invoice: press("salesInvoicePart", "odl-4")}
            system(() => invoke("mantle.order.OrderServices.approve#Order", {orderId}))
            // the menu of the approved order without the permissions, and with them
            leave()
            const without = {
                menu: page().parts[0].menu,
                ship: press("salesShipPart", "odl-1"),
                invoice: press("salesInvoicePart", "odl-2")
            }
            join()
            const offered = page().parts[0].menu
            const shipped = ["odl-5", "odl-5", "odl-6"].map(key => press("salesShipPart", key))
            const invoiced = ["odl-7", "odl-7", "odl-8"].map(key => press("salesInvoicePart", key))
            return {
                without,
                placed,
                offered,
                shipped,
                invoiced,
                after: page().parts[0].menu,
                shipments: new Set(rows("mantle.shipment.ShipmentItemSource", {orderId}).map(row => row.shipmentId)).size,
                invoices: new Set(rows("mantle.order.OrderItemBilling", {orderId}).map(row => row.invoiceId)).size
            }
        } finally {
            leave()
        }
    },
    then(r) {
        r.without.menu.any == false
        r.without.ship.errors == "You may not do this" && r.without.invoice.errors == "You may not do this"
        r.placed.menu.any == false
        r.placed.ship.errors.includes("is not approved") && r.placed.invoice.errors == "Only an approved order is invoiced"
        r.offered.ship == true && r.offered.invoice == true && r.offered.terms == false
        r.offered.shipText.startsWith("Create a shipment of what is left to ship?")
        r.shipped.map(row => row.errors).slice(0, 2) == ["", ""]
        r.shipped[0].said.startsWith("Shipment ") && r.shipped[1].said == r.shipped[0].said
        r.shipped[2].errors.includes("nothing left to ship")
        r.invoiced.map(row => row.errors).slice(0, 2) == ["", ""]
        r.invoiced[0].said.startsWith("Invoice ") && r.invoiced[1].said == r.invoiced[0].said
        r.invoiced[2].errors.startsWith("This source is already invoiced as ")
        r.after.any == false
        r.shipments == 1 && r.invoices == 1
    }
})

feature("Create invoice after one of three has shipped bills what is left, with its share of the discount, tax and freight", {
    when() {
        const SH = "mantle.shipment.ShipmentServices."
        // an approved order of three at 10.00 with these lines too, `quantity` of the three packed and billed by their shipment
        const packed = (orderName, quantity, extra) => {
            const orderId = repOrder(orderName)
            system(() => {
                const key = {orderId, orderPartSeqId: "01"}
                const line = one("mantle.order.OrderItem", {orderId, orderItemSeqId: "01"})
                // the tax given below, and none the demo's rates make
                invoke("update#mantle.order.OrderPart", {...key, disableTaxCalc: "Y"})
                ec.entity.find("mantle.order.OrderItem").condition({orderId, parentItemSeqId: "01"}).deleteAll()
                invoke("update#mantle.order.OrderItem", {orderId, orderItemSeqId: "01", unitAmount: 10})
                for (const [itemTypeEnumId, unitAmount, parentItemSeqId] of extra)
                    invoke("create#mantle.order.OrderItem", {...key, itemTypeEnumId, unitAmount, quantity: 1, parentItemSeqId})
                invoke("mantle.order.OrderServices.approve#Order", {orderId})
                const {shipmentId, shipmentPackageSeqId} = invoke(SH + "create#OrderPartShipment", {...key, createPackage: true})
                invoke(SH + "pack#ShipmentProduct", {shipmentId, productId: line.productId, quantity, shipmentPackageSeqId})
                invoke(SH + "pack#Shipment", {shipmentId})
            })
            return orderId
        }
        const totals = orderId => {
            const invoiceIds = new Set(rows("mantle.order.OrderItemBilling", {orderId}).map(row => row.invoiceId))
            return [...invoiceIds].map(invoiceId =>
                toDecimal(one("mantle.account.invoice.Invoice", {invoiceId}).invoiceTotal).toNumber()
            )
        }
        const press = (orderId, operationKey) => post("salesInvoicePart", {orderId, orderPartSeqId: "01", operationKey})
        const orders = [
            packed("Dialogs spec discounted order", 1, [["ItemDiscount", -6, "01"]]),
            packed("Dialogs spec taxed order", 1, [
                ["ItemSalesTax", 3, "01"],
                ["ItemShipping", 9, null]
            ])
        ]
        const whole = packed("Dialogs spec order packed whole", 3, [])
        join()
        try {
            return {
                pressed: orders.map((orderId, index) => press(orderId, "odl-rest-" + index).errors),
                billed: orders.map(totals),
                nothing: press(whole, "odl-rest-2"),
                whole: totals(whole)
            }
        } finally {
            leave()
        }
    },
    then(r) {
        r.pressed == ["", ""]
        r.billed.map(list => list.length) == [2, 2]
        r.billed.map(list => list[0] + list[1]) == [24, 42]
        r.nothing.errors == "Nothing is left to invoice of this part, so no invoice was created" && r.nothing.said == ""
        r.whole == [30]
    }
})

feature("the menu of one part of several asks about that part, and its corrected address is confirmed for it", {
    when() {
        const orderId = repOrder("Dialogs spec order of two parts")
        const address = (address1, extra = {}) =>
            system(() => {
                const {contactMechId} = invoke("mantle.party.ContactServices.create#PostalAddress", {
                    partyId: ids.accounts.wingtip,
                    address1,
                    city: "Springfield",
                    postalCode: "11111",
                    countryGeoId: "USA",
                    contactMechPurposeId: "PostalShippingDest"
                })
                ec.entity.find("mantle.party.contact.ContactMech").condition({contactMechId}).updateAll(extra)
                return contactMechId
            })
        const from = address("2 Second Way")
        const corrected = address("2 Second St", {replacesContactMechId: from})
        try {
            const {orderPartSeqId} = system(() =>
                invoke("create#mantle.order.OrderPart", {
                    orderId,
                    statusId: "OrderPlaced",
                    vendorPartyId: ids.organizationId,
                    customerPartyId: ids.accounts.wingtip,
                    facilityId: one("mantle.order.OrderPart", {orderId, orderPartSeqId: "01"}).facilityId,
                    postalContactMechId: from
                })
            )
            const page = asUser(users.rep, () =>
                system(() => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Sales"}))
            )
            const alert = page.alerts.find(row => row.key == "address")
            const posted = post("salesConfirmAddress", {
                orderId,
                orderPartSeqId: alert.part.orderPartSeqId,
                contactMechId: alert.part.shipTo.correction.contactMechId
            })
            const after = one("mantle.order.OrderPart", {orderId, orderPartSeqId}).postalContactMechId
            // the added part, with a line, approved before the first
            system(() => {
                invoke("mantle.order.OrderServices.create#OrderItem", {
                    orderId,
                    orderPartSeqId,
                    productId: product,
                    quantity: 1,
                    unitAmount: 5
                })
                invoke("mantle.order.OrderServices.update#OrderStatus", {orderId, orderPartSeqId, statusId: "OrderApproved"})
            })
            const approved = asUser(users.rep, () =>
                system(() => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Sales"}))
            )
            const proposal = open("ProposeChange", {orderId})
            return {orderPartSeqId, page, approved, proposal, menu: page.parts[1].menu, alert, posted, after, corrected}
        } finally {
            // later orders for Wingtip still go to its demo ship-to
            system(() =>
                [from, corrected].forEach(contactMechId =>
                    ec.entity.find("mantle.party.contact.PartyContactMech").condition({contactMechId}).deleteAll()
                )
            )
        }
    },
    then(r) {
        r.menu.shipText.startsWith("Part 2 of 2: create a shipment") &&
            r.menu.invoiceText.startsWith("Part 2 of 2: create an invoice")
        r.alert.text.startsWith("Part " + r.orderPartSeqId + ": The carrier corrected") && r.alert.text.includes("2 Second St")
        r.alert.action == "confirmAddress"
        r.posted.errors == "" && r.after == r.corrected
        // a change is proposed once a part takes no edit, of that part's lines
        !r.page.can.proposeChange.allowed && r.page.parts.every(part => part.lines.every(line => !line.propose))
        r.approved.can.edit.allowed && r.approved.can.proposeChange.allowed
        r.approved.primary == "edit" && r.approved.second == "proposeChange"
        r.approved.parts.map(part => part.lines.map(line => line.propose)) == [[false], [true]]
        r.proposal.values.orderPartSeqId == r.orderPartSeqId
    }
})
