// The payment's dialog of the sales order page (Shared/OrderDetail/Payment; OrderDialogs.js savePayment) in Sales, on orders of a rep's:
// a payment is saved and committed before its gateway is asked, so it stays saved whatever the gateway does, or its adapter, and is not
// made twice, by one dialog or by two; the page then says what became of it. The rules of payments are Mantle's SalesOrderPayments and
// PaymentAnswers.
// Run: ./moq test mr-boss --spec OrderPaymentDialogs
const {users, asUser, invoke, system} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {S, P, rows, revisionOf, paymentsOf, repOrder, open, post, cardAt} = ec.resource.script(
    "component://mr-boss/test/Shared/OrderDialogsSpecLib.js"
)
const capture = ec.factory.getTool("MailCapture")
const state = {}
// a gateway of the spec's, and Wingtip's card at it
function gateway(paymentGatewayConfigId, service) {
    system(() =>
        invoke("create#mantle.account.method.PaymentGatewayConfig", {
            paymentGatewayConfigId,
            paymentGatewayTypeEnumId: "PgtTest",
            description: "Spec " + service,
            authorizeServiceName: "mantle.account.PaymentTestServices." + service
        })
    )
    return cardAt(paymentGatewayConfigId)
}

spec({
    setupSpec() {
        capture.enable()
        state.declines = cardAt("TEST_DECLINE")
        state.breaks = gateway("ODL_BROKEN", "broken#PaymentAuthorization")
        state.approves = cardAt("TEST_APPROVE")
    },
    cleanupSpec() {
        capture.reset()
    }
})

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
            // by a check instead: another way than the methods on file, which is to be named
            const dialog = () => open("Payment", {orderId: alone, paymentId: payment.paymentId})
            const otherWay = values => post("Payment/savePayment", Object.assign(dialog().values, {payBy: "_OTHER_"}, values))
            const unnamed = otherWay({})
            const byCheck = otherWay({payInstrument: "instrument:PiCompanyCheck"})
            const [checkPayment] = paymentsOf(alone)
            const change = dialog()
            const changed = post(
                "Payment/savePayment",
                Object.assign({}, change.values, {
                    payBy: "method:" + state.approves,
                    amount: "6",
                    authorize: "Save and authorize"
                })
            )
            return {
                declined,
                broken,
                approved,
                gatewayTexts: [declined, broken].map(
                    row => open("Payment", {orderId: row.orderId, paymentId: row.payments[0].paymentId}).payment.gatewayText
                ),
                // the page the save goes back to
                pages: [declined, broken].map(row =>
                    asUser(users.rep, () => system(() => invoke(P + "get#OrderPage", {appRoot: "Sales", orderId: row.orderId})))
                ),
                saved,
                savedStatus: payment.statusId,
                unnamed,
                byCheck,
                checkPayment,
                change,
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
            // the page then says what became of the payment and the next step: another card, or what the gateway did
            const [refused, unanswered] = r.pages.map(page => page.alerts.find(row => row.payment))
            refused.key == "paymentDeclined" && refused.action == "addPayment"
            refused.text.startsWith("Payment declined: ") && refused.text.includes("10.25")
            refused.payment.paymentId == r.declined.payments[0].paymentId
            r.pages[0].payments[0].gatewayText != r.pages[0].payments[0].statusText
            unanswered.key == "paymentUnknown" && unanswered.payment.paymentId == r.broken.payments[0].paymentId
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
            r.unnamed.errors.includes("Choose how it is paid")
            r.byCheck.errors == ""
            r.checkPayment.paymentInstrumentEnumId == "PiCompanyCheck" && !r.checkPayment.paymentMethodId
            // a few methods on file are a list, with another way after them
            r.change.payByListed == true
            r.change.payByOptions.at(-1).value == "_OTHER_" && r.change.methodValues.length == r.change.payByOptions.length - 1
            r.change.values.payBy == "_OTHER_" && r.change.values.payInstrument == "instrument:PiCompanyCheck"
            r.changed.errors == ""
            r.after.map(row => [row.amount.toNumber(), row.statusId]) == [[6, "PmntAuthorized"]]
        }
    }
)

// One dialog posted twice at the same moment, as by a double click: a third thread holds the order until both wait.
feature("a payment posted twice at the same moment is made once, and both are told it is saved", {
    when() {
        const orderId = repOrder("Dialogs spec payment twice")
        const {values} = open("Payment", {orderId})
        const told = parallel(
            3,
            (index, {orderId, values, rep}) => {
                login(index < 2 ? rep : "john.doe")
                ec.artifactExecution.disableAuthz()
                const count = (from, where) =>
                    Number(ec.entity.runSqlStatement("transactional", `SELECT count(*) FROM ${from} WHERE ${where}`, 1).records[0][0])
                const until = test => {
                    for (let waited = 0; !test(); waited += 10) {
                        if (waited > 10000) throw new Error("The other posts did not come to wait")
                        sleep(10)
                    }
                }
                const mark = "locktype = 'advisory' AND classid = 20712 AND granted"
                if (index === 2)
                    return ec.transaction.runRequireNew(60, "Error in a race", () => {
                        ec.entity.find("mantle.order.OrderHeader").condition({orderId}).forUpdate(true).one()
                        ec.entity.runSqlStatement("transactional", "SELECT pg_advisory_xact_lock(20712, 1)", 1)
                        // (within a transaction the database answers pg_stat_activity as it was first asked, until that is cleared)
                        until(() => {
                            ec.entity.runSqlStatement("transactional", "SELECT pg_stat_clear_snapshot()", 1)
                            return count("pg_stat_activity", "wait_event_type = 'Lock' AND datname = current_database()") >= 2
                        })
                        return null
                    })
                until(() => count("pg_locks", mark) > 0)
                const out = ec.resource
                    .script("component://mr-boss/service/ironstone/shared/OrderDialogs.js")
                    .save("payment", Object.assign({appRoot: "Sales", orderId}, values))
                return {paymentId: out?.paymentId, said: Array.from(ec.message.messages).join(), errors: Array.from(ec.message.errors).join()}
            },
            {orderId, values: Object.assign({}, values, {payBy: "method:" + state.approves}), rep: users.rep}
        ).slice(0, 2)
        return {told, payments: paymentsOf(orderId).map(row => row.paymentId)}
    },
    then(r) {
        r.payments.length == 1
        r.told.map(row => row.errors) == ["", ""]
        r.told.map(row => row.paymentId) == [r.payments[0], r.payments[0]]
        r.told.every(row => row.said.includes("Payment saved"))
    }
})

feature("two dialogs on one order make one payment; one that was not sent says why, or that it is authorized already; no answer yet is said", {
    when() {
        const authorize = {authorize: "Save and authorize"}
        const save = (values, more) => post("Payment/savePayment", Object.assign({}, values, more))
        const byCard = (method, more) => Object.assign({payBy: "method:" + method}, more)
        // side by side: the second was opened before the first one's payment
        const orderId = repOrder("Dialogs spec payments side by side")
        const [one, two] = [1, 2].map(() => open("Payment", {orderId}).values)
        const first = save(one, byCard(state.approves, {amount: "5.50"}))
        const second = save(two, byCard(state.approves, Object.assign({amount: "5.50"}, authorize)))
        const [payment] = paymentsOf(orderId)
        const {paymentId} = payment
        const count = paymentsOf(orderId).length
        // the saved payment open twice: sent by one, and then by the other
        const tabs = [1, 2].map(() => open("Payment", {orderId, paymentId}).values)
        // the order renamed meanwhile
        const rename = orderName =>
            asUser(users.rep, () =>
                system(() => invoke(S + "update#SalesOrder", {orderId, orderRevision: revisionOf(orderId), orderName}))
            )
        rename("Dialogs spec renamed")
        const renamed = save(tabs[0], authorize)
        const renamedStatus = paymentsOf(orderId)[0].statusId
        const again = [1, 2].map(() => open("Payment", {orderId, paymentId}).values)
        const sent = again.map(values => save(values, authorize))
        const blank = save(open("Payment", {orderId}).values, byCard(state.approves, {amount: ""}))
        // a gateway that does not answer, one that has not decided, and one the rep may not ask
        const cards = [
            gateway("ODL_SILENT", "alwaysUnknown#PaymentAuthorization"),
            gateway("ODL_PENDING", "alwaysPending#PaymentAuthorization"),
            gateway("ODL_SALE", "authorizeAndCapture#Payment")
        ]
        const waits = cards.map((method, index) => {
            const id = repOrder("Dialogs spec gateway " + index)
            const saved = save(open("Payment", {orderId: id}).values, byCard(method, Object.assign({amount: "7"}, authorize)))
            const page = asUser(users.rep, () => system(() => invoke(P + "get#OrderPage", {appRoot: "Sales", orderId: id})))
            const [made] = paymentsOf(id)
            const next = save(open("Payment", {orderId: id, paymentId: made.paymentId}).values, {amount: "6"})
            return {saved, next, statusId: made.statusId, alerts: page.alerts.filter(row => row.payment).map(row => [row.key, row.text])}
        })
        return {one, first, second, count, paymentId, tabs, renamed, renamedStatus, sent, blank, waits, after: paymentsOf(orderId)}
    },
    then(r) {
        // amounts with the currency's digits
        /^\d+\.\d\d$/.test(r.one.amount)
        r.first.errors == ""
        r.second.said == ""
        r.second.errors.startsWith("Not saved: the order's payments changed since you opened this")
        r.second.errors.includes("payment " + r.paymentId + " ($5.50, ") && r.second.errors.includes("by Sales Rep")
        r.second.errors.includes("still open now: $")
        r.count == 1
        r.tabs[0].amount == "5.50"
        // nothing was saved, so the dialog stays open
        r.renamed.errors == "Payment " + r.paymentId + " was not sent: the order or the payment changed since you opened this. Close this to see it as it is now"
        r.renamed.said == ""
        r.renamedStatus == "PmntPromised"
        r.sent.map(row => row.errors) == ["", ""]
        r.sent.every(row => row.said == "Payment " + r.paymentId + " is authorized")
        r.after.map(row => row.statusId) == ["PmntAuthorized"]
        r.blank.errors == "Enter the amount"
        const [silent, pending, sale] = r.waits
        r.waits.every(row => row.saved.errors == "" && row.saved.said.includes("Payment saved"))
        silent.saved.said.includes("has no answer yet")
        silent.alerts.length == 1 && silent.alerts[0][0] == "paymentUnknown"
        silent.next.errors.includes("the answer is not known")
        pending.saved.said.includes("has no answer yet")
        pending.alerts.length == 1 && pending.alerts[0][0] == "paymentHeld"
        pending.next.errors.includes("has not decided yet")
        sale.saved.said.includes("is saved, and was not sent to its gateway: This payment's gateway takes the money at once")
        sale.statusId == "PmntPromised" && sale.next.errors == ""
    }
})
