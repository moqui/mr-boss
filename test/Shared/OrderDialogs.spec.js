// The dialogs of the sales order page (Shared/OrderDetail's screens; OrderDialogs.js, OrderPageServices.get#OrderDialog) in Sales, on a
// rep's placed order of Wingtip: each opens filled for the rep, says why where the approver may not save, and is not there for another
// app, a hidden order or a line of another order; and each save sends only what was changed, once, and refuses in words an order that
// someone changed meanwhile. The payment's dialog is OrderPaymentDialogs. The rules of the edits are Mantle's SalesOrderEdits,
// SalesOrderParts and SalesOrderPayments.
// Run: ./moq test mr-boss --spec OrderDialogs
const {users, asUser, invoke, system, page} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const dialogs = ec.resource.script("component://mr-boss/test/Shared/OrderDialogsSpecLib.js")
const {S, product, one, rows, revisionOf, partOf, repOrder, post} = dialogs
const capture = ec.factory.getTool("MailCapture")
const state = {}
// a dialog of the spec's order, unless it names another
const open = (dialog, parameters = {}, user = users.rep, appRoot = "Sales") =>
    dialogs.open(dialog, Object.assign({orderId: state.orderId}, parameters), user, appRoot)

spec({
    setupSpec() {
        capture.enable()
        state.orderId = repOrder("Dialogs spec order")
        state.otherId = repOrder("Dialogs spec other order")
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

feature("a change proposed from an approved order says whether it waits, and an order is cancelled with its reason", {
    when() {
        const orderId = state.otherId
        const reason = post("salesCancelOrder", {orderId, orderRevision: revisionOf(orderId), reason: ""})
        system(() => invoke("mantle.order.OrderServices.approve#Order", {orderId}))
        const edit = open("Edit", {orderId})
        const values = open("ProposeChange", {orderId, orderItemSeqId: "01", orderChangeKindEnumId: "OckPrice"}).values
        const proposed = post(
            "ProposeChange/proposeChange",
            Object.assign({}, values, {proposedUnitAmount: "9.5", reason: "Agreed"})
        )
        const requests = () => rows("mantle.order.OrderChangeRequest", {orderId})
        const first = requests().length
        const again = post(
            "ProposeChange/proposeChange",
            Object.assign({}, values, {proposedUnitAmount: "9.5", reason: "Agreed"})
        )
        const cancelId = repOrder("Dialogs spec cancelled order")
        const cancelled = post("salesCancelOrder", {
            orderId: cancelId,
            orderRevision: revisionOf(cancelId),
            reason: "Ordered twice"
        })
        return {reason, edit, values, proposed, first, again, second: requests().length, cancelled, cancelId}
    },
    then(r) {
        r.reason.errors.includes("reason")
        r.edit.refusedText.includes("propose a change")
        r.values.orderChangeKindEnumId == "OckPrice" && r.values.orderItemSeqId == "01"
        r.proposed.errors == ""
        r.proposed.said.includes("waits for an approver")
        r.first == 1
        r.again.errors == ""
        r.second == 1
        r.cancelled.errors == ""
        one("mantle.order.OrderHeader", {orderId: r.cancelId}).statusId == "OrderCancelled"
    }
})
