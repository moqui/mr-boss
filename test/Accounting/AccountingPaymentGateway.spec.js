// Gateway actions on the payment screens: the header dialogs' input, the retained review and its result rendered through
// the Accounting mount, treasury-only access, an answer that is not known recorded by hand on the Gateway tab at a gateway with
// no lookup, and the gateway transactions list. The demo gateway BOSS_ACCT_GW_TEST runs Mantle's test gateway services
// (PaymentTestServices), which always approve.
const app = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const screen = () => ec.resource.script("component://mr-boss/service/ironstone/accounting/Payments.js")
const native = "mantle.account.PaymentServices."
const org = app.ids.organizationPartyId,
    gatewayId = "BOSS_ACCT_GW_TEST"
spec({
    setup() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
    }
})

// A promised customer payment through the demo gateway, made as the system so each feature has its own.
function promised(amount = "40", gateway = {}) {
    return app.call(native + "create#Payment", {
        fromPartyId: app.ids.paymentPartyId,
        toPartyId: org,
        paymentTypeEnumId: "PtInvoicePayment",
        paymentInstrumentEnumId: "PiAch",
        paymentMethodId: "BOSS_ACCT_GW_CUSTOMER_BANK",
        toPaymentMethodId: "BOSS_ACCT_GW_BANK",
        paymentGatewayConfigId: gatewayId,
        amount,
        amountUomId: "USD",
        statusId: "PmntPromised",
        effectiveDate: ec.user.nowTimestamp,
        ...gateway
    }).paymentId
}
// A gateway that cannot be asked, and a customer's method at it.
function noLookup(paymentGatewayConfigId, services = {}) {
    app.call("create#mantle.account.method.PaymentGatewayConfig", {
        paymentGatewayConfigId,
        paymentGatewayTypeEnumId: "PgtTest",
        description: "Test gateway with no lookup",
        authorizeServiceName: "mantle.account.PaymentTestServices.alwaysApprove#PaymentAuthorization",
        ...services
    })
    app.call("create#mantle.account.method.PaymentGatewayOrganization", {
        paymentGatewayConfigId,
        organizationPartyId: org,
        fromDate: "1970-01-01T00:00:00Z",
        disabled: "N"
    })
    const {paymentMethodId} = app.call("create#mantle.account.method.PaymentMethod", {
        ownerPartyId: app.ids.paymentPartyId,
        paymentMethodTypeEnumId: "PmtBankAccount",
        fromDate: "1970-01-01T00:00:00Z",
        paymentGatewayConfigId
    })
    return {paymentGatewayConfigId, paymentMethodId}
}
// Review and confirm one action as the screen does: the dialog's input, then the confirm form's operation key.
function act(paymentId, action, extra = {}) {
    const input = screen().execute(
            "gatewayActionInput",
            Object.assign({organizationPartyId: org, paymentId, action, reason: "Customer instruction"}, extra)
        ),
        preview = app.call(native + "preview#PaymentGatewayAction", input),
        review = app.call("ironstone.accounting.PaymentScreenServices.get#PaymentReviewContext", {
            organizationPartyId: org,
            paymentId,
            previewId: preview.previewId,
            previewKind: "gateway"
        }).paymentReview
    return Object.assign(
        {previewId: preview.previewId},
        app.call(native + "execute#PaymentGatewayAction", review.confirmParameters)
    )
}

feature("the gateway dialogs send only the action, reason and a refund's amount", {
    when() {
        const input = screen().execute("gatewayActionInput", {
                organizationPartyId: org,
                paymentId: "P1",
                action: "capture",
                amount: "5",
                reason: "Ship today",
                paymentGatewayConfigId: "OTHER",
                operationKey: "x"
            }),
            refund = screen().execute("gatewayActionInput", {
                organizationPartyId: org,
                paymentId: "P1",
                action: "refund",
                amount: "5"
            })
        let unknown = ""
        try {
            screen().execute("gatewayActionInput", {organizationPartyId: org, paymentId: "P1", action: "lookup"})
        } catch (error) {
            unknown = error.message
        }
        return {input, refund, unknown}
    },
    then({input, refund, unknown}) {
        Object.keys(input).sort().join() == "action,organizationPartyId,paymentId,reason"
        refund.amount == "5"
        unknown.includes("Choose an available gateway action")
    }
})

feature("treasury reviews and confirms an authorization and a capture; the review and its answer render", {
    when() {
        const paymentId = promised()
        return app.asUser("finance.treasury", () => {
            const detail = app.call("ironstone.accounting.PaymentScreenServices.get#PaymentContext", {
                organizationPartyId: org,
                paymentId
            })
            act(paymentId, "authorize")
            const input = screen().execute("gatewayActionInput", {
                    organizationPartyId: org,
                    paymentId,
                    action: "capture",
                    reason: "Shipped"
                }),
                preview = app.call(native + "preview#PaymentGatewayAction", input),
                parameters = {paymentId, previewId: preview.previewId, previewKind: "gateway"},
                reviewPages = [app.page("Payments/PaymentDetail/Review", parameters, "qvt")],
                context = app.call(
                    "ironstone.accounting.PaymentScreenServices.get#PaymentReviewContext",
                    Object.assign({organizationPartyId: org}, parameters)
                ),
                first = app.call(native + "execute#PaymentGatewayAction", context.paymentReview.confirmParameters),
                retry = app.call(native + "execute#PaymentGatewayAction", context.paymentReview.confirmParameters),
                resultPages = [app.page("Payments/PaymentDetail/Review", parameters, "qvt")],
                after = app.call(native + "get#PaymentFinanceDetail", {organizationPartyId: org, paymentId})
            return {detail, context, reviewPages, first, retry, resultPages, after}
        })
    },
    then({detail, context, reviewPages, first, retry, resultPages, after}) {
        detail.financePayment.capabilities.canGatewayAuthorize == true
        detail.financePayment.primaryAction == "authorize"
        detail.financePayment.gatewayActionRows
            .filter(row => row.primary)
            .map(row => row.action)
            .join() == "authorize"
        !detail.financePayment.stateActionRows.some(row => row.primary)
        detail.financePayment.gatewayActions.gatewayDescription == "Demonstration test gateway"
        context.reviewFound == true
        context.paymentReview.previewKind == "gateway"
        context.paymentReview.title == "Capture payment"
        context.paymentReview.canConfirm == true
        context.paymentReview.effectRows[0].afterText == "Delivered"
        reviewPages.every(
            page =>
                page.status === 200 &&
                !page.errors.length &&
                page.output.includes("Capture payment") &&
                page.output.includes("Confirm by")
        )
        first.outcome == "accepted"
        retry.alreadyApplied == true
        retry.paymentGatewayResponseId == first.paymentGatewayResponseId
        resultPages.every(page => page.status === 200 && !page.errors.length && page.output.includes("Gateway answer: Accepted"))
        after.payment.statusId == "PmntDelivered"
        after.gatewayRows.length >= 2
    }
})

// PaymentDetail's header with its gateway primary action (Authorize payment) is on AccountingPayments' render.
feature("a capture of a payment whose gateway took another amount is offered, reviewed and recorded for that amount", {
    when() {
        const captureServiceName = "mantle.account.PaymentTestServices.alwaysApprove#PaymentCapture"
        const paymentId = promised("40", noLookup("BOSS_ACCT_GW_TOOK", {captureServiceName}))
        return app.asUser("finance.treasury", () => {
            act(paymentId, "authorize")
            // the gateway was found to have taken another amount
            ec.artifactExecution.disableAuthz()
            ec.entity
                .find("mantle.account.method.PaymentGatewayResponse")
                .condition({paymentId})
                .updateAll({takenThereDate: ec.user.nowTimestamp, takenThereAmount: 28})
            ec.artifactExecution.enableAuthz()
            const {gatewayActionRows} = screen().execute("detail", {organizationPartyId: org, paymentId}).financePayment
            const offered = Array.from(gatewayActionRows, row => row.action + " " + toDecimal(row.amount).toNumber())
            const preview = app.call(
                native + "preview#PaymentGatewayAction",
                screen().execute("gatewayActionInput", {
                    organizationPartyId: org,
                    paymentId,
                    action: "capture",
                    reason: "Seen there"
                })
            )
            const {paymentReview} = app.call("ironstone.accounting.PaymentScreenServices.get#PaymentReviewContext", {
                ...{organizationPartyId: org, paymentId, previewId: preview.previewId, previewKind: "gateway"}
            })
            const done = app.call(native + "execute#PaymentGatewayAction", paymentReview.confirmParameters)
            const after = ec.entity.find("mantle.account.payment.Payment").condition({paymentId}).disableAuthz().one()
            return {offered, paymentReview, outcome: done.outcome, after}
        })
    },
    then({offered, paymentReview, outcome, after}) {
        offered == ["capture 28"]
        paymentReview.amountText == "$28.00"
        JSON.stringify(paymentReview.factRows).includes("Nothing is sent: this records the amount")
        outcome == "accepted" && after.statusId == "PmntDelivered" && toDecimal(after.amount).eq(28)
    }
})

feature("a receivables user reads the payment without gateway actions and cannot open gateway transactions", {
    when() {
        const paymentId = promised(),
            ar = app.asUser(
                "finance.ar",
                () =>
                    app.call("ironstone.accounting.PaymentScreenServices.get#PaymentContext", {
                        organizationPartyId: org,
                        paymentId
                    }).financePayment
            ),
            arTransactions = app.asUser("finance.ar", () => app.page("Payments/GatewayTransactions")),
            arPreview = app.asUser("finance.ar", () =>
                app.refusal(native + "preview#PaymentGatewayAction", {
                    organizationPartyId: org,
                    paymentId,
                    action: "authorize",
                    reason: "Not mine"
                })
            )
        return {paymentId, ar, arTransactions, arPreview}
    },
    then({paymentId, ar, arTransactions, arPreview}) {
        ar.paymentId == paymentId
        ar.capabilities.canGatewayAuthorize != true
        ar.gatewayActionRows.length == 0
        arTransactions.output.includes("Treasury access is required")
        arPreview != ""
    }
})

feature("the outcome of an authorization that was not answered is recorded on the Gateway tab at a gateway with no lookup", {
    when() {
        const {paymentGatewayConfigId, paymentMethodId} = noLookup("BOSS_ACCT_GW_NO_LOOKUP")
        const sentDate = Math.floor(Number(ec.user.nowTimestamp) / 1000) * 1000 - 60000
        // one at a gateway with a lookup and one at a gateway without, each sent and not answered
        const [asked, paymentId] = [{paymentGatewayConfigId: gatewayId}, {paymentGatewayConfigId, paymentMethodId}].map(
            values => {
                const id = promised("40", values)
                app.call("create#mantle.account.method.PaymentGatewaySend", {
                    paymentGatewayConfigId: values.paymentGatewayConfigId,
                    paymentOperationEnumId: "PgoAuthorize",
                    paymentId: id,
                    amount: 40,
                    amountUomId: "USD",
                    idempotencyKey: "boss-spec-" + id,
                    sentDate
                })
                return id
            }
        )
        app.call("create#mantle.account.method.PaymentGatewayResponse", {
            paymentGatewayConfigId: gatewayId,
            paymentOperationEnumId: "PgoAuthorize",
            paymentId: asked,
            amount: 40,
            amountUomId: "USD",
            transactionDate: sentDate,
            resultUnknown: "Y",
            idempotencyKey: "boss-spec-" + asked
        })
        const read = id =>
            app.call("ironstone.accounting.PaymentScreenServices.get#PaymentContext", {
                organizationPartyId: org,
                paymentId: id
            }).financePayment
        const reader = app.asUser("finance.ar", () => read(paymentId))
        const story = app.asUser("finance.treasury", () => {
            const before = read(paymentId)
            const other = read(asked)
            const tab = app.page("Payments/PaymentDetail/Gateway", {paymentId})
            const record = value =>
                app.page("Payments/PaymentDetail/Gateway/recordGatewayOutcome", {
                    ...value,
                    outcome: "done",
                    reason: "Seen in the gateway's portal"
                })
            const recorded = record({...before.outcomeValue, referenceNum: "BOSS-REF"})
            const after = read(paymentId)
            // this gateway captures nothing either: the capture is recorded too
            const captured = record(after.outcomeValue)
            return {reader, before, other, tab, recorded, after, captured, delivered: read(paymentId)}
        })
        // what a person says of a release or a refund is its own
        const texts = ["PgoRelease", "PgoRefund"].map(paymentOperationEnumId => {
            const send = app.call("create#mantle.account.method.PaymentGatewaySend", {
                paymentGatewayConfigId,
                paymentOperationEnumId,
                paymentId,
                amount: 40,
                amountUomId: "USD",
                idempotencyKey: "boss-spec-" + paymentOperationEnumId,
                sentDate
            })
            const {done, notDone} = app.asUser("finance.treasury", () => read(paymentId)).outcomeTexts
            app.call("delete#mantle.account.method.PaymentGatewaySend", {paymentGatewaySendId: send.paymentGatewaySendId})
            return [done, notDone]
        })
        return {...story, texts}
    },
    then({reader, before, other, tab, recorded, after, captured, delivered, texts}) {
        [before, after].map(row => row.outcomeTexts.done) == ["Approved it", "Captured it"]
        tab.output.includes("Did not approve it")
        texts == [["Released it", "Did not release it"], ["Refunded it", "Did not refund it"]]
        reader.canRecordGatewayOutcome == false
        before.canRecordGatewayOutcome == true
        before.canGatewayLookup == false
        before.gatewayActionRows.length == 0
        other.canRecordGatewayOutcome == false
        other.canGatewayLookup == true
        other.gatewayRows.map(row => row.outcomeText) == ["No answer yet"]
        tab.status == 200
        tab.errors == []
        tab.output.includes("Gateway answers")
        tab.output.includes("Record what the gateway did")
        tab.output.includes("Sent, not answered")
        tab.output.includes("answer to the last operation is not known")
        recorded.errors == []
        after.statusId == "PmntAuthorized"
        after.canRecordGatewayOutcome == true
        after.openOperation.authorized == true
        after.gatewayRows.some(row => String(row.reasonCode).endsWith(": Seen in the gateway's portal"))
        captured.errors == []
        delivered.statusId == "PmntDelivered"
        delivered.canRecordGatewayOutcome == false
        delivered.openOperation == null
    }
})

feature("a payment held for review is asked of its gateway, and recorded by hand once a lookup a day later could not tell", {
    when() {
        const paymentId = promised("40")
        const {paymentGatewayResponseId} = app.call("create#mantle.account.method.PaymentGatewayResponse", {
            paymentGatewayConfigId: gatewayId,
            paymentOperationEnumId: "PgoAuthorize",
            paymentId,
            referenceNum: "BOSS-HELD",
            transactionDate: new Date(Date.now() - 90000000)
        })
        const read = () =>
            app.asUser(
                "finance.treasury",
                () =>
                    app.call("ironstone.accounting.PaymentScreenServices.get#PaymentContext", {
                        organizationPartyId: org,
                        paymentId
                    }).financePayment
            )
        const held = read()
        app.call("update#mantle.account.method.PaymentGatewayResponse", {
            paymentGatewayResponseId,
            lookupDate: ec.user.nowTimestamp
        })
        const asked = read()
        // recorded as not done, and approved by the gateway since
        app.call("update#mantle.account.method.PaymentGatewayResponse", {
            paymentGatewayResponseId,
            amount: 40,
            amountUomId: "USD",
            outcomeResolvedDate: ec.user.nowTimestamp,
            outcomeFound: "N",
            outcomeByHand: "Y",
            approvedLaterDate: ec.user.nowTimestamp
        })
        return {held, asked, late: read()}
    },
    then({held, asked, late}) {
        held.gatewayReasonRows[0].message.includes("has not decided the last operation yet")
        held.gatewayActionRows.length == 0
        held.canGatewayLookup == true
        held.canRecordGatewayOutcome == false
        asked.canGatewayLookup == true
        asked.canRecordGatewayOutcome == true
        asked.outcomeValue.referenceNum == "BOSS-HELD"
        late.gatewayReasonRows.some(row => row.message.includes("release it at the gateway") && row.message.includes("BOSS-HELD"))
        late.canGatewayLookup == true
    }
})

feature("gateway transactions list a payment's answers with their outcome and refund payment", {
    when() {
        const paymentId = promised("30")
        // sent for a payment that was never saved
        const send = {paymentGatewayConfigId: gatewayId, paymentOperationEnumId: "PgoAuthorize", amount: 35, amountUomId: "USD"}
        call("create#mantle.account.method.PaymentGatewaySend", {
            ...send,
            paymentId: "BOSS-UNSAVED",
            toPartyId: org,
            referenceNum: "BOSS-UNSAVED-REF",
            sentDate: new Date(Date.now() - 600000)
        })
        return app.asUser("finance.treasury", () => {
            act(paymentId, "authorize")
            act(paymentId, "capture")
            const refund = act(paymentId, "refund", {amount: "10"})
            // one more was sent, and the change that sent it did not finish
            const asSystem = work => {
                ec.artifactExecution.disableAuthz()
                try {
                    return work()
                } finally {
                    ec.artifactExecution.enableAuthz()
                }
            }
            const open = {
                paymentGatewaySendId: "BOSS_SPEC_OPEN_SEND",
                paymentId,
                paymentGatewayConfigId: gatewayId,
                paymentOperationEnumId: "PgoRefund",
                fromPartyId: app.ids.paymentPartyId,
                toPartyId: org,
                amount: 7,
                amountUomId: "USD",
                idempotencyKey: "spec-open-send",
                sentDate: new Date(Date.now() - 600000)
            }
            asSystem(() => app.call("create#mantle.account.method.PaymentGatewaySend", open))
            const listed = screen().execute("gatewayTransactions", {organizationPartyId: org, paymentId}),
                accepted = screen().execute("gatewayTransactions", {organizationPartyId: org, paymentId, outcome: "accepted"}),
                pages = ["qvt", "tui", "html"].map((mode, i) =>
                    app.page("Payments/GatewayTransactions", i ? {paymentId} : {}, mode)
                )
            asSystem(() => ec.entity.find("mantle.account.method.PaymentGatewaySend").condition({paymentId}).deleteAll())
            // the review of a gateway refund: its refund amounts and its answer's refund payment
            const refundReview = app.page("Payments/PaymentDetail/Review", {
                    paymentId,
                    previewId: refund.previewId,
                    previewKind: "gateway"
                }),
                providers = app.call("ironstone.accounting.AccessServices.get#Choices", {
                    organizationPartyId: org,
                    choice: "paymentGatewayProviders",
                    selected: gatewayId
                })
            return {refund, listed, accepted, pages, refundReview, providers}
        })
    },
    then({refund, listed, accepted, pages, refundReview, providers}) {
        refund.outcome == "accepted"
        listed.records.length >= 3
        listed.records.some(row => row.refundPaymentId == refund.refundPaymentId && row.refundParameters != null)
        listed.records.every(row => row.providerName == "Demonstration test gateway")
        accepted.records.every(row => row.outcomeText == "Accepted")
        listed.openSends.length == 1 &&
            listed.openSends[0].amountText == "$7.00" &&
            listed.openSends[0].outcomeText == "No answer yet"
        pages.every(page => page.status === 200 && !page.errors.length && page.output.includes(refund.refundPaymentId))
        pages.every(page => page.output.includes("spec-open-send") && page.output.includes("Sent, with no answer recorded"))
        pages[0].output.includes("BOSS-UNSAVED-REF") && pages[0].output.includes("Not saved here")
        refundReview.status == 200
        refundReview.errors == []
        refundReview.output.includes("Refund through the gateway")
        refundReview.output.includes("Available to refund")
        refundReview.output.includes("Gateway answer: Accepted")
        refundReview.output.includes(refund.refundPaymentId)
        providers.options.some(row => row.value == gatewayId && row.label == "Demonstration test gateway")
    }
})
