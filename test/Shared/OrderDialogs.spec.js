// The dialogs of the sales order page (Shared/OrderDetail's screens; OrderDialogs.js, OrderPageServices.get#OrderDialog) in Sales, on a
// rep's placed order of Wingtip: each opens filled for the rep, says why where the approver may not save, and is not there for another
// app, a hidden order or a line of another order; each save sends only what was changed, once, and refuses in words an order that
// someone changed meanwhile; and a payment stays saved whatever its gateway does, or its adapter, and is not made twice. The rules of
// the edits are Mantle's SalesOrderEdits, SalesOrderParts and SalesOrderPayments.
// Run: ./moq test mr-boss --spec OrderDialogs
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, invoke, system, page} = lib
const capture = ec.factory.getTool("MailCapture")
const S = "mantle.order.SalesOrderServices."
const P = "ironstone.shared.OrderPageServices."
const product = "DEMO_1_1"
const state = {}

const one = (entity, key) => system(() => ec.entity.find(entity).condition(key).one())
const rows = (entity, key) => system(() => Array.from(ec.entity.find(entity).condition(key).list()))
const revisionOf = orderId => Number(one("mantle.order.OrderHeader", {orderId}).orderRevision)
const partOf = orderId => one("mantle.order.OrderPart", {orderId, orderPartSeqId: "01"})
const paymentsOf = orderId => rows("mantle.account.payment.Payment", {orderId})
// an order of the rep's with a line of the product, a draft or placed
function repOrder(orderName, placed = true) {
    return asUser(users.rep, () =>
        system(() => {
            const {orderId} = invoke(S + "create#SalesOrder", {
                organizationPartyId: ids.organizationId,
                customerPartyId: ids.accounts.wingtip,
                contactPartyId: ids.contacts.dana,
                orderName
            })
            invoke(S + "store#SalesOrderLine", {orderId, orderRevision: revisionOf(orderId), productId: product, quantity: 3})
            if (placed) invoke(S + "place#SalesOrder", {orderId, orderRevision: revisionOf(orderId)})
            return orderId
        })
    )
}
// what a dialog shows to a user
const open = (dialog, parameters = {}, user = users.rep, appRoot = "Sales") =>
    asUser(user, () =>
        system(() => invoke(P + "get#OrderDialog", Object.assign({dialog, appRoot, orderId: state.orderId}, parameters)).found)
    )
// a dialog's form, or the page's own, posted as the browser posts it: its errors, its messages and where it goes
function post(transition, parameters, user = users.rep) {
    return asUser(user, () => {
        const result = ec.screen
            .makeTest()
            .rootScreen("component://webroot/screen/webroot.xml")
            .render("apps/Sales/Orders/OrderDetail/" + transition, parameters, "post")
        const answer = {
            errors: Array.from(result.errorMessages || []).join(" | "),
            said: Array.from(ec.message.messages || []).join(" | "),
            location: String(result.header?.("Location") || "")
        }
        ec.message.clearAll()
        return answer
    })
}

spec({
    setupSpec() {
        capture.enable()
        state.orderId = repOrder("Dialogs spec order")
        state.otherId = repOrder("Dialogs spec other order")
        const method = gateway =>
            system(() => {
                const {paymentMethodId} = invoke("mantle.account.PaymentMethodServices.store#PaymentMethodInfo", {
                    partyId: ids.accounts.wingtip,
                    paymentMethodTypeEnumId: "PmtCreditCard",
                    firstNameOnAccount: "Dana",
                    lastNameOnAccount: "Morales",
                    cardNumber: "4111111111111111",
                    expireMonth: "12",
                    expireYear: "2030"
                })
                invoke("update#mantle.account.method.PaymentMethod", {paymentMethodId, paymentGatewayConfigId: gateway})
                return paymentMethodId
            })
        system(() =>
            invoke("create#mantle.account.method.PaymentGatewayConfig", {
                paymentGatewayConfigId: "ODL_BROKEN",
                paymentGatewayTypeEnumId: "PgtTest",
                description: "Spec broken adapter",
                authorizeServiceName: "mantle.account.PaymentTestServices.broken#PaymentAuthorization"
            })
        )
        state.declines = method("TEST_DECLINE")
        state.breaks = method("ODL_BROKEN")
        state.approves = method("TEST_APPROVE")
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
            const dialogs = {
                Edit: {},
                Delivery: {},
                Line: {orderItemSeqId: "01"},
                AddLines: {},
                Payment: {},
                ProposeChange: {},
                ChangesLog: {}
            }
            const answers = (user, appRoot) =>
                Object.entries(dialogs).map(([name, parameters]) => open(name, parameters, user, appRoot))
            return {
                screens: Object.fromEntries(Object.entries(dialogs).map(([name, parameters]) => [name, shown(name, parameters)])),
                approver: Object.fromEntries(Object.keys(dialogs).map(name => [name, open(name, dialogs[name], users.approver)])),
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

// Save and authorize: the payment is saved and committed before its gateway is asked.
feature(
    "Save and authorize leaves the payment saved when the card is declined or the adapter throws, and pressed again makes no second one",
    {
        when() {
            const pay = (method, amount) => {
                const orderId = repOrder("Dialogs spec payment " + amount)
                const values = Object.assign(open("Payment", {orderId}).values, {
                    payBy: "method:" + method,
                    amount,
                    authorize: "Save and authorize"
                })
                const first = post("Payment/savePayment", values)
                const between = paymentsOf(orderId)
                const again = post("Payment/savePayment", values)
                const payments = paymentsOf(orderId)
                return {
                    orderId,
                    values,
                    first,
                    again,
                    between: between.length,
                    payments,
                    // what went to the gateway: each answer, and each send still without one
                    sends: payments.flatMap(({paymentId}) =>
                        rows("mantle.account.method.PaymentGatewayResponse", {paymentId}).concat(
                            rows("mantle.account.method.PaymentGatewaySend", {paymentId})
                        )
                    ).length
                }
            }
            const declined = pay(state.declines, "10.25")
            const broken = pay(state.breaks, "11.25")
            const approved = pay(state.approves, "12.25")
            // Save alone sends nothing; then the payment's own dialog authorizes it with another card
            const {orderId} = declined
            const alone = repOrder("Dialogs spec payment alone")
            const saved = post(
                "Payment/savePayment",
                Object.assign(open("Payment", {orderId: alone}).values, {payBy: "method:" + state.approves, amount: "5"})
            )
            const [payment] = paymentsOf(alone)
            const change = open("Payment", {orderId: alone, paymentId: payment.paymentId})
            const changed = post(
                "Payment/savePayment",
                Object.assign(change.values, {amount: "6", authorize: "Save and authorize"})
            )
            return {
                declined,
                broken,
                approved,
                gatewayTexts: [declined, broken].map(
                    row => open("Payment", {orderId: row.orderId, paymentId: row.payments[0].paymentId}).payment.gatewayText
                ),
                saved,
                savedStatus: payment.statusId,
                changed,
                after: paymentsOf(alone)
            }
        },
        then(r) {
            r.declined.first.errors == ""
            r.declined.first.said.includes("Payment saved")
            r.declined.first.said.includes("was declined")
            r.declined.first.location.includes("OrderDetail?orderId=" + r.declined.orderId)
            r.declined.between == 1
            r.declined.payments.length == 1
            r.declined.payments[0].amount.toNumber() == 10.25
            r.declined.payments[0].statusId == "PmntDeclined"
            r.declined.sends == 1
            r.declined.again.errors == ""
            r.gatewayTexts[0].includes("Declined") && r.gatewayTexts[1].startsWith("No answer yet")
            r.broken.first.errors == ""
            r.broken.first.said.includes("Payment saved")
            r.broken.first.said.includes("the answer is not known")
            r.broken.again.errors == ""
            r.broken.between == 1
            r.broken.payments.length == 1
            r.broken.payments[0].amount.toNumber() == 11.25
            r.broken.sends == 1
            r.approved.payments.map(row => row.statusId) == ["PmntAuthorized"]
            r.approved.sends == 1
            r.approved.first.said.includes("is authorized")
            r.saved.errors == "" && !r.saved.said.includes("authorized")
            r.savedStatus == "PmntPromised"
            r.changed.errors == ""
            r.after.map(row => [row.amount.toNumber(), row.statusId]) == [[6, "PmntAuthorized"]]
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
