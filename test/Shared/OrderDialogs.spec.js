// The dialogs of the sales order page (Shared/OrderDetail's screens; OrderDialogs.js, OrderPageServices.get#OrderDialog) in Sales, on a
// rep's placed order of Wingtip: each opens filled for the rep, says why where the approver may not save, and is not there for another
// app, a hidden order or a line of another order; and each save sends only what was changed, once, and refuses in words an order that
// someone changed meanwhile. OrderDialogFields has what an emptied or wrong field does and the changes proposed, OrderPaymentDialogs
// the payment's dialog. The rules of the edits are Mantle's SalesOrderEdits, SalesOrderParts and SalesOrderPayments.
// Run: ./moq test mr-boss --spec OrderDialogs
const {users, asUser, invoke, system, page} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const dialogs = ec.resource.script("component://mr-boss/test/Shared/OrderDialogsSpecLib.js")
const {S, P, product, one, rows, revisionOf, partOf, repOrder, post} = dialogs
const capture = ec.factory.getTool("MailCapture")
const state = {}
// a dialog of the spec's order, unless it names another
const open = (dialog, parameters = {}, user = users.rep, appRoot = "Sales") =>
    dialogs.open(dialog, Object.assign({orderId: state.orderId}, parameters), user, appRoot)

spec({
    setupSpec() {
        capture.enable()
        state.orderId = repOrder("Dialogs spec order")
    },
    cleanupSpec() {
        capture.reset()
    }
})

feature(
    "each dialog opens filled for the rep, says why the approver may not save, and is not there for another app or a hidden order",
    {
        when() {
            const {orderId} = state
            const shown = (name, parameters = {}) =>
                asUser(users.rep, () =>
                    page("Orders/OrderDetail/" + name, Object.assign({orderId, lastStandalone: "true"}, parameters))
                )
            const all = {
                Edit: {},
                Delivery: {},
                Line: {orderItemSeqId: "01"},
                AddLines: {},
                Payment: {},
                ProposeChange: {},
                ChangesLog: {}
            }
            const answers = (user, appRoot) =>
                Object.entries(all).map(([name, parameters]) => open(name, parameters, user, appRoot))
            return {
                screens: Object.fromEntries(Object.entries(all).map(([name, parameters]) => [name, shown(name, parameters)])),
                approver: Object.fromEntries(Object.keys(all).map(name => [name, open(name, all[name], users.approver)])),
                closed: [
                    answers(users.rep, "Purchasing"),
                    answers(users.rep, ""),
                    answers(users.rep2, "Sales"),
                    answers(users.rep, "Commerce")
                ],
                noLine: open("Line", {orderItemSeqId: "77"}),
                noPayment: open("Payment", {paymentId: "ODL_NONE"}),
                // the products of a new line are the app's own choice for the seller the dialog names; one that is not the user's is as
                // none named
                products: [open("AddLines").organizationPartyId, "ORG_ZIZI_SERVICES", null].map(organizationPartyId =>
                    asUser(users.rep, () =>
                        system(() => invoke(P + "get#ProductChoices", {appRoot: "Sales", organizationPartyId, term: "DEMO"}))
                    ).options.map(row => row.value)
                ),
                // the save of a dialog mounted in another app, by a rep who may change the order in Sales
                foreignSave: asUser(users.rep, () => {
                    ec.resource
                        .script("component://mr-boss/service/ironstone/shared/OrderDialogs.js")
                        .save("order", {appRoot: "Purchasing", orderId, orderRevision: revisionOf(orderId), orderName: "No"})
                    const errors = ec.message.getErrorsString()
                    ec.message.clearAll()
                    return errors
                }),
                name: one("mantle.order.OrderHeader", {orderId}).orderName
            }
        },
        then(r) {
            Object.values(r.screens)
                .filter(row => row.status != 200 || row.errors.length)
                .map(row => row.errors) == []
            r.screens.Edit.output.includes("Dialogs spec order") && r.screens.Edit.output.includes("Payment terms")
            r.screens.Delivery.output.includes("250 Center Street") &&
                r.screens.Delivery.output.includes("First in line for short stock")
            r.screens.Line.output.includes("Demo Product One-One") && r.screens.Line.output.includes("Reason for a new price")
            r.screens.AddLines.output.includes("Or paste a list") && r.screens.AddLines.output.includes("Shipping charge")
            r.screens.Payment.output.includes("Still open") && r.screens.Payment.output.includes("Save and authorize")
            r.screens.ProposeChange.output.includes("This waits for another approver")
            r.screens.ChangesLog.output.includes("Sales Rep") || r.screens.ChangesLog.output.includes("OrderChangesLogList")
            for (const name of ["Edit", "Delivery", "Line", "AddLines", "Payment"]) {
                assert(r.approver[name].available && r.approver[name].refusedText != "", name)
            }
            r.closed.flat().every(row => row.available == false && Object.keys(row).length == 2)
            r.noLine.available == false && r.noPayment.available == false
            r.products[0].includes(product) && r.products[1] == r.products[2]
            r.foreignSave.includes("This is not available")
            r.name == "Dialogs spec order"
        }
    }
)

feature(
    "a dialog's save sends what was changed, once; when someone changed the order meanwhile it is refused in words and says nothing was saved",
    {
        when() {
            const {orderId} = state
            // someone else renames the order while the dialog is open: its save puts nothing back, and opened again it saves
            const edit = open("Edit").values
            asUser(users.rep, () =>
                system(() =>
                    invoke(S + "update#SalesOrder", {orderId, orderRevision: revisionOf(orderId), orderName: "Renamed meanwhile"})
                )
            )
            const meanwhile = post("Edit/saveOrder", Object.assign({}, edit, {otherPartyOrderId: "ODL-0"}))
            const reference = partOf(orderId).otherPartyOrderId
            const saved = post("Edit/saveOrder", Object.assign(open("Edit").values, {otherPartyOrderId: "ODL-1"}))
            // the carriers are asked by a POST only: a link of another site asks them nothing
            const askedByGet = asUser(
                users.rep,
                () =>
                    ec.screen
                        .makeTest()
                        .rootScreen("component://webroot/screen/webroot.xml")
                        .render("apps/Sales/Orders/OrderDetail/Delivery/showRates", {orderId, orderPartSeqId: "01"}, "get").status
            )
            ec.message.clearAll()
            const asked = post("Delivery/showRates", {orderId, orderPartSeqId: "01"})
            const delivery = open("Delivery").values
            const instructed = post(
                "Delivery/saveDelivery",
                Object.assign({}, delivery, {priority: "1", shipBeforeDate: "2031-03-05", shippingInstructions: "Ring twice"})
            )
            const noCity = post(
                "Delivery/saveDelivery",
                Object.assign({}, delivery, {
                    postalContactMechId: "_NEW_",
                    address1: "1 Dock Road",
                    orderRevision: revisionOf(orderId)
                })
            )
            const part = partOf(orderId)
            const shipBefore = open("Delivery").values.shipBeforeDate
            const line = open("Line", {orderItemSeqId: "01"}).values
            const same = post("Line/saveLine", line)
            const revisionBefore = revisionOf(orderId)
            const noReason = post("Line/saveLine", Object.assign({}, line, {unitAmount: "12.5"}))
            const priced = post(
                "Line/saveLine",
                Object.assign({}, line, {unitAmount: "12.5", quantity: "4", overrideReason: "Agreed by phone"})
            )
            const item = one("mantle.order.OrderItem", {orderId, orderItemSeqId: "01"})
            const stale = post("Line/saveLine", Object.assign({}, line, {quantity: "9"}))
            const lines = open("AddLines").values
            const wrong = post(
                "AddLines/saveLines",
                Object.assign({}, lines, {productId1: product, quantity1: "2", pasted: "NOT_A_PRODUCT, 3"})
            )
            const linesBefore = rows("mantle.order.OrderItem", {orderId, itemTypeEnumId: "ItemProduct"}).length
            const added = post(
                "AddLines/saveLines",
                Object.assign({}, lines, {productId1: product, quantity1: "2", pasted: product + ", 5\n\n" + product + "\t6"})
            )
            const quantities = rows("mantle.order.OrderItem", {orderId, itemTypeEnumId: "ItemProduct"}).map(row =>
                row.quantity.toNumber()
            )
            const charge = post(
                "AddLines/saveCharge",
                Object.assign(open("AddLines").values, {unitAmount: "15", itemDescription: "Freight"})
            )
            const cancelledLine = post("salesCloseOrderLine", {
                orderId,
                orderRevision: revisionOf(orderId),
                orderItemSeqId: "01",
                lines: "open"
            })
            return {
                meanwhile,
                reference,
                saved,
                header: one("mantle.order.OrderHeader", {orderId}).orderName,
                askedByGet,
                asked,
                instructed,
                noCity,
                part,
                shipBefore,
                same,
                revisionBefore,
                noReason,
                priced,
                item,
                stale,
                wrong,
                linesBefore,
                added,
                quantities,
                charge,
                charges: rows("mantle.order.OrderItem", {orderId, itemTypeEnumId: "ItemShipping"}).map(row =>
                    row.unitAmount.toNumber()
                ),
                cancelledLine,
                left: one("mantle.order.OrderItem", {orderId, orderItemSeqId: "01"}).quantity.toNumber(),
                approver: post(
                    "Edit/saveOrder",
                    Object.assign({}, open("Edit").values, {orderName: "Not theirs"}),
                    users.approver
                ),
                name: one("mantle.order.OrderHeader", {orderId}).orderName
            }
        },
        then(r) {
            r.meanwhile.errors.includes("someone changed this order while this was open")
            r.reference == null
            r.saved.errors == ""
            r.saved.said.includes("Order saved")
            r.saved.location.includes("/Sales/Orders/OrderDetail?orderId=" + state.orderId)
            r.header == "Renamed meanwhile"
            r.part.otherPartyOrderId == "ODL-1"
            r.askedByGet == 405
            r.asked.errors == "" && r.asked.location.includes("rates=ask")
            r.instructed.errors == ""
            Number(r.part.priority) == 1
            r.part.shippingInstructions == "Ring twice"
            r.noCity.errors == "Give the address and city"
            r.part.postalContactMechId == "BOSS_SAL_WINGTIP_ADDR"
            r.shipBefore == "2031-03-05"
            r.same.said.includes("Nothing was changed")
            r.noReason.errors.includes("Give the reason")
            !r.noReason.errors.includes("OVERRIDE_REASON_REQUIRED")
            r.priced.errors == ""
            r.item.unitAmount.toNumber() == 12.5
            r.item.quantity.toNumber() == 4
            r.stale.errors.includes("someone changed this order while this was open")
            !r.stale.errors.includes("REVISION")
            r.stale.said == ""
            r.wrong.errors.includes("Item 2")
            r.linesBefore == 1
            r.added.errors == ""
            r.quantities.toSorted((a, b) => a - b) == [2, 4, 5, 6]
            r.charge.errors == ""
            r.charges == [15]
            r.cancelledLine.errors == ""
            r.cancelledLine.location.includes("lines=open")
            r.left == 0
            r.approver.errors != ""
            r.name == "Renamed meanwhile"
        }
    }
)

feature("a refusal is one sentence, and what breaks on the server is said in the page's own words", {
    when() {
        const orderId = repOrder("Dialogs spec refusals")
        const act = (transition, values) => post(transition, Object.assign({orderId}, values), users.approver)
        const hold = {orderRevision: revisionOf(orderId), holdTypeEnumId: "OhtManual"}
        const broken = act("salesHoldOrder", Object.assign({holdComment: "Spec\u0000"}, hold))
        const held = act("salesHoldOrder", Object.assign({holdComment: "Spec"}, hold))
        const [{orderHoldReasonId}] = rows("mantle.order.OrderHoldReason", {orderId})
        const release = () => act("salesReleaseHold", {orderHoldReasonId, releaseComment: "Spec"})
        // the page itself, for an ID the database cannot read
        const unread = asUser(users.rep, () => page("Orders/OrderDetail", {orderId: "ODL\u0000"})).output
        return {broken, held, first: release(), again: release(), unread}
    },
    then(r) {
        r.broken.errors == "Something went wrong on the server. Try again, and tell your administrator if it happens again"
        r.held.errors == ""
        r.first.errors == ""
        r.again.errors == "The hold is already released"
        r.unread.includes("could not be read now") && !r.unread.includes("undefined")
    }
})
