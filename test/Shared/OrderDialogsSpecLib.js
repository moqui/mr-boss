// What the specs of the sales order page's dialogs share (OrderDialogs, OrderDialogFields and OrderPaymentDialogs): a rep's order of Wingtip,
// a dialog as a user has it, its form posted as the browser posts it, and Wingtip's cards at the test gateways.
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, invoke, system} = lib
const S = "mantle.order.SalesOrderServices."
const P = "ironstone.shared.OrderPageServices."
const product = "DEMO_1_1"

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
const open = (dialog, parameters, user = users.rep, appRoot = "Sales") =>
    asUser(user, () => system(() => invoke(P + "get#OrderDialog", Object.assign({dialog, appRoot}, parameters)).found))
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
// a card of Wingtip's at a gateway
const cardAt = gateway =>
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
// Ends the addresses that a spec gave Wingtip, for its cleanup: a later spec's new order goes to the demo's own
const endAddresses = () =>
    system(() => {
        for (const row of rows("mantle.party.contact.PartyContactMech", {partyId: ids.accounts.wingtip}))
            if (/^\d+$/.test(row.contactMechId) && one("mantle.party.contact.PostalAddress", {contactMechId: row.contactMechId})) row.delete()
    })

;({S, P, product, one, rows, revisionOf, partOf, paymentsOf, repOrder, open, post, cardAt, endAddresses})
