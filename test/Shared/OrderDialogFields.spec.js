// The fields of the sales order page's dialogs and its proposed changes (Shared/OrderDetail; OrderDialogs.js) in Sales, on orders of a
// rep's: a field emptied is cleared or refused, one left as it was is not sent, numbers are read as the user writes them, and what is
// wrong is said in words with its field or its row; another team's rep changes nothing; a proposed change waits or is applied as the
// dialog said. OrderDialogs has what each dialog shows and the order changed meanwhile. The rules of the edits are Mantle's SalesOrderParts and SalesOrderEdits.
// Run: ./moq test mr-boss --spec OrderDialogFields
const {users, invoke, system} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {product, one, rows, revisionOf, partOf, repOrder, open, post} = ec.resource.script(
    "component://mr-boss/test/Shared/OrderDialogsSpecLib.js"
)
const capture = ec.factory.getTool("MailCapture")

spec({
    setupSpec() {
        capture.enable()
    },
    cleanupSpec() {
        capture.reset()
    }
})

feature("a field emptied is cleared where it may be empty, one left as it was is not sent, and a wrong one is refused in words", {
    when() {
        const orderId = repOrder("Dialogs spec cleared order")
        const send = (dialog, transition, values, parameters = {}) =>
            post(dialog + "/" + transition, Object.assign(open(dialog, Object.assign({orderId}, parameters)).values, values))
        const deliver = values => send("Delivery", "saveDelivery", values)
        const line = values => send("Line", "saveLine", values, {orderItemSeqId: "01"})
        const name = values => send("Edit", "saveOrder", values)
        const item = () => one("mantle.order.OrderItem", {orderId, orderItemSeqId: "01"})
        const filled = [
            deliver({
                shipAfterDate: "2031-03-01",
                shipBeforeDate: "2031-03-05",
                estimatedShipDate: "2031-03-04",
                shippingInstructions: "Ring twice\nGate 4"
            }),
            line({requiredByDate: "2031-03-05", quantity: "1,200"}),
            name({otherPartyOrderId: "007"})
        ]
        const quantity = item().quantity.toNumber()
        const shown = open("Line", {orderId, orderItemSeqId: "01"}).values.quantity
        const same = [deliver({shippingInstructions: "Ring twice\r\nGate 4"}), line({quantity: "1200.0"})]
        const renamed = name({otherPartyOrderId: "7"})
        const cleared = [
            deliver({shipAfterDate: "", shipBeforeDate: "", estimatedShipDate: "", carrierAndShipmentMethod: ""}),
            line({requiredByDate: ""})
        ]
        const refused = [
            line({quantity: ""}),
            line({quantity: "1,5"}),
            line({requiredByDate: "soon"}),
            deliver({postalContactMechId: ""}),
            deliver({shipBeforeDate: "31/31/2031"})
        ]
        const add = values => send("AddLines", "saveLines", values)
        const lineCount = () => rows("mantle.order.OrderItem", {orderId}).length
        const before = lineCount()
        const wrongLines = [
            add({}),
            add({quantity2: "4"}),
            add({productId1: product, quantity1: "many"}),
            add({pasted: product + ", 2\n" + product + ", 1,5"}),
            add({pasted: Array.from({length: 101}, () => "NOT_A_PRODUCT").join("\n")}),
            send("AddLines", "saveCharge", {unitAmount: "abc"})
        ]
        const after = lineCount()
        const grouped = add({pasted: product + "\t1,000\n" + product + ", 2,000\n" + product})
        return {
            filled,
            quantity,
            shown,
            same,
            renamed,
            cleared,
            refused,
            wrongLines,
            added: after - before,
            grouped,
            quantities: rows("mantle.order.OrderItem", {orderId, itemTypeEnumId: "ItemProduct"}).map(row => row.quantity.toNumber()),
            part: partOf(orderId),
            item: item()
        }
    },
    then(r) {
        r.filled.map(row => row.errors) == ["", "", ""]
        r.quantity == 1200 && r.shown == "1200"
        // the browser ends a line with CR LF
        r.same.every(row => row.errors == "" && row.said == "Nothing was changed")
        r.renamed.said.includes("Order saved") && r.part.otherPartyOrderId == "7"
        r.cleared.map(row => row.errors) == ["", ""]
        r.cleared[0].said.includes("Delivery saved") && r.cleared[1].said.includes("Line saved")
        r.part.shipAfterDate == null && r.part.shipBeforeDate == null && r.part.estimatedShipDate == null
        r.part.shipmentMethodEnumId == null
        r.item.requiredByDate == null
        r.refused.every(row => row.said == "")
        r.refused[0].errors.startsWith("Give a quantity")
        r.refused[1].errors == "Quantity: 1,5 is not a number"
        r.refused[2].errors == "Required by: soon is not a date"
        r.refused[3].errors == "Choose the new ship-to address"
        r.refused[4].errors == "Ship by: 31/31/2031 is not a date"
        r.item.quantity.toNumber() == 1200
        r.wrongLines.map(row => row.errors) ==
            [
                "Enter a product, or paste a list",
                "Row 2: enter the product",
                "Row 1: many is not a quantity",
                "Line 2 of the list: 1,5 is not a quantity",
                "Add at most 100 lines at a time; this has 101",
                "Price: abc is not a number"
            ]
        r.added == 0
        r.grouped.errors == ""
        r.quantities.toSorted((a, b) => a - b) == [1, 1000, 1200, 2000]
    }
})

// A rep of another team, who may change orders of their own: nothing the page or its dialogs save is done to this one, and each answer
// is that of an order that does not exist. Nobody reads from it that the order is there.
feature("another team's rep changes nothing of the order: every save answers as for one that does not exist", {
    when() {
        const orderId = repOrder("Dialogs spec order of another team")
        const orderRevision = revisionOf(orderId)
        const part = {orderPartSeqId: "01"}
        const line = {orderItemSeqId: "01"}
        const saves = [
            ["Edit/saveOrder", {orderName: "Taken over"}],
            ["Delivery/saveDelivery", Object.assign({shippingInstructions: "Leave it outside"}, part)],
            ["Line/saveLine", Object.assign({quantity: "9"}, line)],
            ["AddLines/saveLines", {productId1: product, quantity1: "1"}],
            ["Payment/savePayment", {payBy: "PiPersonalCheck", amount: "5", operationKey: "other-team"}],
            ["salesPlaceOrder", {}],
            ["salesApproveOrder", {operationKey: "other-team-approve"}],
            ["salesHoldOrder", {holdTypeEnumId: "OhtManual", holdComment: "Mine"}],
            ["salesCancelOrder", {reason: "Mine"}],
            ["salesCancelRemainder", {}],
            ["salesCloneOrder", {}],
            ["salesDeleteOrderLine", line],
            ["salesCloseOrderLine", line],
            ["salesPromoCode", {promoCode: "SAVE"}],
            ["salesCheckAddress", {}],
            ["salesUpdateOrderFacility", Object.assign({facilityId: "ZIRET_WH"}, part)],
            ["salesShipPart", Object.assign({operationKey: "other-team-ship"}, part)],
            ["salesInvoicePart", Object.assign({operationKey: "other-team-invoice"}, part)],
            ["resendConfirmation", {toAddress: "dana.morales@wingtip.example", operationKey: "other-team-send"}]
        ]
        const missing = "ODL_NONE"
        const answers = saves.map(([transition, values]) => {
            const answer = id =>
                post(transition, Object.assign({}, values, {orderId: id, orderRevision}), users.rep2).errors.replaceAll(id, "ID")
            return {transition, hidden: answer(orderId), missing: answer(missing)}
        })
        return {answers, orderRevision, after: revisionOf(orderId)}
    },
    then(r) {
        const wrong = r.answers.filter(row => !row.hidden || row.hidden != row.missing)
        JSON.stringify(wrong) == "[]"
        r.after == r.orderRevision
    }
})

feature("a change proposed from an approved order says whether it waits, and does as it said; an order is cancelled with its reason", {
    when() {
        const orderId = repOrder("Dialogs spec changed order")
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
        const second = requests().length
        const otherValues = post(
            "ProposeChange/proposeChange",
            Object.assign({}, values, {proposedUnitAmount: "9.5", reason: "Agreed", customerConsentRef: "Call"})
        )
        const noKind = post("ProposeChange/proposeChange", Object.assign({}, values, {orderChangeKindEnumId: ""}))
        const [hidden, missing] = [orderId, "ODL_NONE"].map(
            id => post("ProposeChange/proposeChange", Object.assign({}, values, {orderId: id, reason: "Agreed"}), users.rep2).errors
        )
        // while the dialog that says "waits" is open, the seller lets the rep apply a change alone
        const waiting = open("ProposeChange", {orderId, orderItemSeqId: "01", orderChangeKindEnumId: "OckPrice"}).values
        const policy = {servicePolicyId: "BOSS_CS_POLICY_RETAIL"}
        const {orderChangeSelfApproval} = one("mantle.request.support.ServicePolicy", policy)
        const member = {userGroupId: "ODL_ONE_STEP", userId: "BOSS_SAL_REP", fromDate: "2026-01-01 00:00:00"}
        system(() => {
            invoke("update#mantle.request.support.ServicePolicy", Object.assign({orderChangeSelfApproval: "Y"}, policy))
            invoke("create#moqui.security.UserGroup", {userGroupId: member.userGroupId})
            for (const userPermissionId of ["SALES_APPROVE", "SALES_ORDER_CHANGE", "ORDER_CHANGE_HOLD_RELEASE"])
                invoke("create#moqui.security.UserGroupPermission", {
                    userGroupId: member.userGroupId,
                    userPermissionId,
                    fromDate: member.fromDate
                })
            invoke("create#moqui.security.UserGroupMember", member)
        })
        const price = (from, proposedUnitAmount) =>
            post("ProposeChange/proposeChange", Object.assign({}, from, {proposedUnitAmount, reason: "Agreed"}))
        const waited = price(waiting, "8.5")
        const atOnce = open("ProposeChange", {orderId, orderItemSeqId: "01", orderChangeKindEnumId: "OckPrice"}).values
        // a rule of the seller for its sales orders is told before the change is saved, and stops a change that meets it
        const rule = system(() =>
            invoke("mantle.order.SalesApprovalServices.store#SalesApprovalPolicy", {
                organizationPartyId: partOf(orderId).vendorPartyId,
                purposeEnumId: "SapOrder",
                ruleTypeEnumId: "SarDiscount",
                discountPercent: 90,
                changeReason: "Spec"
            })
        )
        const ruled = open("ProposeChange", {orderId, orderItemSeqId: "01", orderChangeKindEnumId: "OckPrice"})
        const stopped = price(ruled.values, "0.01")
        system(() =>
            invoke("update#mantle.approval.ApprovalPolicy", {
                approvalPolicyId: rule.approvalPolicyId,
                thruDate: ec.user.nowTimestamp
            })
        )
        const applied = price(atOnce, "7.5")
        const appliedPrice = one("mantle.order.OrderItem", {orderId, orderItemSeqId: "01"}).unitAmount.toNumber()
        system(() => {
            ec.entity.find("moqui.security.UserGroupMember").condition({userGroupId: member.userGroupId}).deleteAll()
            invoke("update#mantle.request.support.ServicePolicy", Object.assign({orderChangeSelfApproval}, policy))
        })
        // a charge is proposed with its amount and what it is for
        const chargeValues = open("ProposeChange", {orderId, orderChangeKindEnumId: "OckCharge"})
        const charge = values =>
            post(
                "ProposeChange/proposeChange",
                Object.assign({}, chargeValues.values, {itemTypeEnumId: "ItemFee", reason: "Agreed"}, values)
            )
        const noText = charge({amount: "12.5"})
        const charged = charge({amount: "12.5", itemDescription: "Crating"})
        const chargeItem = rows("mantle.order.OrderChangeRequestItem", {changeActionEnumId: "OclCharge"}).find(
            row => one("mantle.order.OrderChangeRequest", {requestId: row.requestId}).orderId === orderId
        )
        const cancelId = repOrder("Dialogs spec cancelled order")
        const cancelled = post("salesCancelOrder", {
            orderId: cancelId,
            orderRevision: revisionOf(cancelId),
            reason: "Ordered twice"
        })
        // the page's own actions refuse in words, without a code
        const line = {orderId: cancelId, orderItemSeqId: "01"}
        const stale = post("salesDeleteOrderLine", Object.assign({orderRevision: 1}, line)).errors
        const ended = post("salesDeleteOrderLine", Object.assign({orderRevision: revisionOf(cancelId)}, line)).errors
        return {
            reason,
            edit,
            values,
            proposed,
            first,
            again,
            second,
            otherValues,
            noKind,
            hidden,
            missing,
            orderId,
            waiting,
            waited,
            atOnce,
            ruled,
            stopped,
            applied,
            appliedPrice,
            chargeOptions: chargeValues.chargeOptions.map(row => row.value),
            noText,
            charged,
            chargedAmount: chargeItem?.proposedUnitAmount?.toNumber(),
            cancelled,
            stale,
            ended,
            cancelId
        }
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
        r.otherValues.errors.startsWith("This was already saved with other values")
        r.noKind.errors == "Choose what is to change"
        // an order the user does not see reads as one that does not exist
        r.hidden.includes("is not available") && r.hidden.replace(r.orderId, "ODL_NONE") == r.missing
        r.waiting.atOnceKinds == ""
        r.waited.errors == "" && r.waited.said.includes("waits for an approver")
        r.atOnce.atOnceKinds.split(",").includes("OckPrice")
        r.ruled.ruledAtOnceKinds == ["OckPrice", "OckQuantity", "OckAddress", "OckShipMethod", "OckCarrier", "OckCharge"]
        !r.ruled.atOnceKinds.includes("OckPrice")
        r.ruled.rulesText.startsWith("Discount at or beyond 90 %: ")
        r.stopped.errors == "" && r.stopped.said.includes("waits for an approver: Discount at or beyond 90 %")
        r.applied.errors == "" && r.applied.said.includes("is applied")
        r.appliedPrice == 7.5
        r.chargeOptions.includes("ItemFee")
        r.noText.errors == "Say what the charge is for"
        r.charged.errors == "" && r.charged.said.includes("waits for an approver")
        r.chargedAmount == 12.5
        r.cancelled.errors == "" && r.cancelled.said == "Order cancelled"
        r.stale.startsWith("Nothing was done: someone changed this order")
        r.ended == "Order " + r.cancelId + " is Cancelled and takes no change"
        one("mantle.order.OrderHeader", {orderId: r.cancelId}).statusId == "OrderCancelled"
    }
})
