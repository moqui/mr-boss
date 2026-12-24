// Create shipment and Create invoice in the menu of a part of the sales order page (OrderPageParts.xml, OrderDialogs.js), in Sales by a
// rep who also has Warehouse's and Accounting's permission for them, and by the same rep without. The rules, and two people at the same
// moment, are Mantle's SalesOrderEdits.
// Run: ./moq test mr-boss --spec OrderPartActions
const {users, asUser, invoke, system} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {rows, repOrder, post} = ec.resource.script("component://mr-boss/test/Shared/OrderDialogsSpecLib.js")
const capture = ec.factory.getTool("MailCapture")

spec({
    setupSpec() {
        capture.enable()
    },
    cleanupSpec() {
        capture.reset()
    }
})

feature("a part is shipped and invoiced from the order page by who may in Warehouse and Accounting, once each", {
    when() {
        const orderId = repOrder("Dialogs spec shipped order")
        const page = () =>
            asUser(users.rep, () => system(() => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Sales"})))
        const press = (transition, operationKey) => post(transition, {orderId, orderPartSeqId: "01", operationKey})
        const members = ["BOSS_WAREHOUSE", "BOSS_WAREHOUSE_PICK_SUPERVISOR", "BOSS_ACCOUNTING", "BOSS_ACCOUNTING_AR"].map(userGroupId => ({
            userGroupId,
            userId: "BOSS_SAL_REP",
            fromDate: "2026-01-01 00:00:00"
        }))
        const join = () => system(() => members.forEach(member => invoke("create#moqui.security.UserGroupMember", member)))
        const leave = () =>
            system(() =>
                members.forEach(({userGroupId, userId}) =>
                    ec.entity.find("moqui.security.UserGroupMember").condition({userGroupId, userId}).deleteAll()
                )
            )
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
