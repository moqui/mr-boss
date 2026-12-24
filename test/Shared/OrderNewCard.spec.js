// New card on the sales order page (Shared/OrderDetail/NewCard, OrderCards.js) in Sales: who is answered what by the transitions, what the
// window's pages may do, and the Payment dialog with the card chosen. The rules of a card entry are Mantle's CardEntries and
// SalesOrderPayments; the window itself is the client spec SalesNewCard.
// Run: ./moq test mr-boss --spec OrderNewCard
const {ids, users, asUser, invoke, system} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {rows, paymentsOf, repOrder, open, post, cardAt} = ec.resource.script(
    "component://mr-boss/test/Shared/OrderDialogsSpecLib.js"
)
const capture = ec.factory.getTool("MailCapture")
const T = "mantle.account.PaymentTestServices."

spec({
    setupSpec() {
        capture.enable()
    },
    cleanupSpec() {
        capture.reset()
    }
})

feature(
    "a new card is added in a window whose pages run only their own script and send only where they say; others are told no",
    {
        when() {
            // a gateway with fields on the order's page, for the store of one order; the other order has no store
            system(() => {
                invoke("create#mantle.account.method.PaymentGatewayConfig", {
                    paymentGatewayConfigId: "ODL_FIELDS",
                    paymentGatewayTypeEnumId: "PgtTest",
                    description: "Spec fields",
                    authorizeServiceName: T + "alwaysApprove#PaymentAuthorization",
                    cardEntryServiceName: T + "prepare#TestCardEntry",
                    cardStoreServiceName: T + "store#TestEnteredCard",
                    cardFindServiceName: T + "find#TestEnteredCards"
                })
                invoke("create#mantle.account.method.PaymentGatewayOrganization", {
                    organizationPartyId: ids.organizationId,
                    paymentGatewayConfigId: "ODL_FIELDS",
                    fromDate: new Date(Date.now() - 60000),
                    disabled: "Y"
                })
                invoke("create#mantle.product.store.ProductStore", {
                    productStoreId: "ODL_STORE",
                    storeName: "Spec store",
                    organizationPartyId: ids.organizationId
                })
                invoke("create#mantle.product.store.ProductStorePaymentGateway", {
                    productStoreId: "ODL_STORE",
                    paymentInstrumentEnumId: "PiCreditCard",
                    paymentGatewayConfigId: "ODL_FIELDS"
                })
            })
            const card = (name, parameters, user = users.rep, method = "post") =>
                asUser(user, () => {
                    const result = ec.screen
                        .makeTest()
                        .rootScreen("component://webroot/screen/webroot.xml")
                        .render("apps/Sales/Orders/OrderDetail/NewCard/" + name, parameters, method)
                    ec.message.clearAll()
                    const header = title => String(result.header("Content-" + title) || result.header(title) || "")
                    const output = String(result.output || "")
                    const errors = Array.from(result.errorMessages || []).join()
                    assert(output || user === users.approver, name + ": " + errors)
                    return {
                        output,
                        errors,
                        json: result.jsonObject,
                        policy: header("Security-Policy").split("; "),
                        opener: header("Cross-Origin-Opener-Policy"),
                        cache: header("Cache-Control")
                    }
                })
            const options = (orderId, user) => card("cardOptions", {orderId}, user, "get").json
            const orderId = repOrder("Dialogs spec new card")
            const fieldsOrderId = repOrder("Dialogs spec new card fields")
            system(() => invoke("update#mantle.order.OrderHeader", {orderId: fieldsOrderId, productStoreId: "ODL_STORE"}))
            const disabled = options(fieldsOrderId)
            const ready = options(orderId)
            const start = (id, keepCard, user) => card("openCard", {orderId: id, keepCard}, user).json
            const entryCount = () => rows("mantle.account.method.PaymentCardEntry", {orderId}).length
            const refused = {
                hidden: options(orderId, users.rep2),
                approver: card("openCard", {orderId, keepCard: "Y"}, users.approver),
                unasked: start(orderId, null),
                count: entryCount()
            }

            // at the gateway's own page
            const {paymentCardEntryId} = start(orderId, "Y")
            const other = card("cardWindow", {paymentCardEntryId}, users.rep2)
            const page = card("cardWindow", {paymentCardEntryId})
            const {returnKey} = system(() =>
                ec.entity.find("mantle.account.method.PaymentCardEntry").condition({paymentCardEntryId}).one().getMap()
            )
            const returned = [returnKey, "guessed", null].map(
                value => card("cardBack", {paymentCardEntryId, returnKey: value}, users.rep, "get").output
            )
            const back = card("testCard", {paymentCardEntryId, choice: "visa"})
            const done = card("cardStatus", {paymentCardEntryId, windowState: "returned"}).json
            // the same card given again is a second one, which the form says
            const twice = start(orderId, "N").paymentCardEntryId
            card("cardWindow", {paymentCardEntryId: twice})
            card("testCard", {paymentCardEntryId: twice, choice: "visa"})
            const second = card("cardStatus", {paymentCardEntryId: twice, windowState: "returned"}).json
            const onFile = [done, second].map(
                ({paymentMethodId}) => open("Payment", {orderId, paymentMethodId}).addedText
            )
            // a payment by another card changed to the new one, from the dialog as New card loads it again
            const byOther = {payBy: "method:" + cardAt("TEST_APPROVE"), amount: "5"}
            post("Payment/savePayment", Object.assign(open("Payment", {orderId}).values, byOther))
            const [{paymentId}] = paymentsOf(orderId)
            const chosen = open("Payment", {orderId, paymentId, paymentMethodId: done.paymentMethodId})
            const changed = post("Payment/savePayment", chosen.values)
            const gone = open("Payment", {orderId, paymentMethodId: "ODL_NONE"})

            // in the gateway's fields, once the gateway is enabled for the organization
            system(() =>
                ec.entity
                    .find("mantle.account.method.PaymentGatewayOrganization")
                    .condition({paymentGatewayConfigId: "ODL_FIELDS"})
                    .updateAll({disabled: "N"})
            )
            const entry = {paymentCardEntryId: start(fieldsOrderId, "N").paymentCardEntryId}
            const fields = card("cardWindow", entry)
            const store = token => card("storeCard", Object.assign({paymentToken: JSON.stringify(token)}, entry)).json
            return {
                ready,
                orderId,
                disabled,
                refused,
                other,
                page,
                returned,
                onFile,
                back,
                done,
                chosen,
                byOther,
                changed,
                payments: paymentsOf(orderId),
                gone,
                fields,
                number: store({choice: "4111 1111 1111 1111"}),
                declined: store({choice: "refused"}),
                stored: store({choice: "mastercard"}),
                entryCount: entryCount()
            }
        },
        then(r) {
            r.ready.ready == true && r.ready.payerOptions.length == 1
            r.ready.payerOptions[0].keepText.includes("later orders") &&
                r.ready.payerOptions[0].orderText.includes("this order only")
            // the order at this server's https address, for the apps
            r.ready.browserUrl.startsWith("https://") && r.ready.browserUrl.endsWith("/OrderDetail?orderId=" + r.orderId)
            r.ready.browserUrl.includes("/qapps/")
            !r.disabled.ready && r.disabled.reasonText.includes("not fully set up") && r.disabled.adminText == ""
            !r.refused.hidden.ready && !r.refused.hidden.gatewayName && r.refused.hidden.reasonText != ""
            r.refused.approver.output == "" && r.refused.approver.errors.includes("not authorized")
            !r.refused.unasked.paymentCardEntryId && r.refused.unasked.message == "Enter how the customer agreed"
            r.refused.count == 0
            r.other.output.includes("This card entry is not available") && !r.other.output.includes("Wingtip")

            // each page is kept nowhere and in no frame, and runs one script, which has the page's nonce
            for (const [name, page] of Object.entries({page: r.page, back: r.back, fields: r.fields})) {
                const nonce = page.policy
                    .find(part => part.startsWith("script-src"))
                    ?.match(/^script-src 'nonce-([^']{20,})'$/)?.[1]
                assert(nonce, name + ": " + page.policy)
                assert(page.policy.includes("default-src 'none'") && page.policy.includes("frame-ancestors 'none'"), name)
                assert(page.cache === "no-store", name + ": " + page.cache)
                const scripts = page.output.match(/<script[^>]*>/g)
                assert(
                    scripts.join() === `<script type="application/json" id="card-config">,<script nonce="${nonce}">`,
                    scripts.join()
                )
            }
            r.page.policy.some(part => /^form-action \S+\/NewCard\/testCard( \S+\/NewCard\/testCard)?$/.test(part))
            !r.page.policy.some(part => part.startsWith("connect-src"))
            r.page.opener == "unsafe-none" && r.back.opener == "unsafe-none"
            r.fields.policy.some(part => /^connect-src \S+\/NewCard\/storeCard( \S+\/NewCard\/storeCard)?$/.test(part))
            r.fields.policy.some(part => /^form-action \S+\/NewCard\/cardWindow( \S+\/NewCard\/cardWindow)?$/.test(part))
            r.fields.opener == "same-origin"

            // a link that anyone could make says nothing to the order's page
            r.returned[0].includes('"page":"back"') && r.returned[0].includes("You can close this window")
            r.returned.slice(1).every(text => text.includes('"page":"said"') && text.includes("This card entry is not available"))

            r.done.state == "done"
            r.onFile.every(text => text.startsWith("Added: Visa ending 1111"))
            !r.onFile[0].includes("on file already") && r.onFile[1].includes("this order only. A card with the same last digits")
            r.chosen.values.payBy == "method:" + r.done.paymentMethodId && r.chosen.addedText.includes("1111")
            // what the form was read with stays, so that the choice is saved as the user's
            JSON.parse(r.chosen.values.asRead).payBy == r.byOther.payBy
            r.changed.errors == "" && r.payments.map(row => row.paymentMethodId) == [r.done.paymentMethodId]
            r.gone.addedGone == true && r.gone.addedText == "" && r.gone.values.payBy != "method:ODL_NONE"
            r.number.message.includes("never to this server") && !r.number.message.includes("4111")
            r.declined.state == "open" && r.declined.reasonText == "The card was declined"
            r.stored.state == "done" && !!r.stored.paymentMethodId
            r.entryCount == 2
        }
    }
)
