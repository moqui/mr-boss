// The payment's dialog of the sales order page (Shared/OrderDetail/Payment; OrderDialogs.js savePayment) in Sales, on orders of a rep's:
// a payment is saved and committed before its gateway is asked, so it stays saved whatever the gateway does, or its adapter, and is not
// made twice; the page then says what became of it. The rules of payments are Mantle's SalesOrderPayments and PaymentAnswers.
// Run: ./moq test mr-boss --spec OrderPaymentDialogs
const {users, asUser, invoke, system} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {P, rows, paymentsOf, repOrder, open, post, cardAt} = ec.resource.script(
    "component://mr-boss/test/Shared/OrderDialogsSpecLib.js"
)
const capture = ec.factory.getTool("MailCapture")
const state = {}

spec({
    setupSpec() {
        capture.enable()
        system(() =>
            invoke("create#mantle.account.method.PaymentGatewayConfig", {
                paymentGatewayConfigId: "ODL_BROKEN",
                paymentGatewayTypeEnumId: "PgtTest",
                description: "Spec broken adapter",
                authorizeServiceName: "mantle.account.PaymentTestServices.broken#PaymentAuthorization"
            })
        )
        state.declines = cardAt("TEST_DECLINE")
        state.breaks = cardAt("ODL_BROKEN")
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
