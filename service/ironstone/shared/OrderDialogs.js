// The dialogs of the sales order page (the screens in Shared/OrderDetail): what each shows and chooses from (open, the service
// get#OrderDialog) and its save (save, called by the transitions of the dialogs and of the page).
//
// - What may be changed, and why not, is the record's can (OrderPages.js recordOf); Mantle's services decide again at the save, under
//   the order's revision as the dialog read it. An app without an order page saves nothing.
// - An edit of the order, its parts or its lines moves the revision, so a dialog opened before someone else's is refused as stale. A
//   payment does not move it: one that is changed or sent is named with its own stamp (lastUpdated), and a new one with what the order
//   still needed when its dialog opened (unpaidAmount), so two people do not pay the same amount.
// - A dialog posts back its values as it read them (asRead), and only what the user changed is sent, so a field that may no longer
//   change does not stop the rest. A field emptied is sent empty: Mantle clears it, or says that it may not be empty.
// - Numbers are shown and read in the user's number format, amounts with their currency's digits.
// - A refusal is an error in words for the reader, and the client keeps the dialog open with what was typed. A save that did what it
//   could and has more to say (a declined card, a proposal that waits) is not an error: the dialog closes and the page says it.
// - A payment is saved and committed before anything is sent to its gateway, each in a transaction of its own (savePayment). When the
//   gateway was not asked, the payment is read again and what is true of it now is said (sendPayment).
// hemp: mr-boss:outline/OrderRecord
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {recordOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPages.js")
const {appOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPageApps.js")
const {blank, text, yes} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const L = message => ec.l10n.localize(message)
const S = "mantle.order.SalesOrderServices."

const newAddress = "_NEW_"
// a payment that is not by a method on file: by the instrument chosen beside it
const otherWay = "_OTHER_"
// as many addresses or payment methods as are shown as a list to click on; more are in a drop-down
const listedChoices = 5
const addressFields = [
    "toName",
    "attnName",
    "address1",
    "address2",
    "city",
    "stateProvinceGeoId",
    "postalCode",
    "countryGeoId",
    "contactNumber"
]
// rows of Add lines, beside its pasted list
const entryRows = [1, 2, 3, 4, 5]
// as many lines as Mantle adds at a time (SalesOrderEdits.js addLines)
const lineCap = 100
// as many as the record reads (SalesQuotes.js history)
const recordedHistory = 50
const usualPriority = 5
// the kinds of change that may meet an approval rule: by a line, or by the total once shipping and tax are worked out again
const ruledKinds = ["OckPrice", "OckQuantity", "OckCharge", "OckAddress", "OckShipMethod", "OckCarrier"]

// ===== what a dialog shows =====
const dayValue = date => (date ? ec.l10n.format(date, "yyyy-MM-dd") : "")
const flagValue = value => (value ? "Y" : "N")
// How the user's number format groups digits and starts a fraction.
function separators() {
    const [, group, point] = /^1(\D*)234\D*567(\D)5$/.exec(ec.l10n.format(1234567.5, "#,##0.0")) || [null, ",", "."]
    return {group, point}
}
const escaped = separator => separator.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
// A number as the user's number format writes it, grouped or not, or null for text that is none: with a comma for thousands 1,000 is
// a thousand and 1,5 is no number.
function numberOf(said) {
    const {group, point} = separators()
    const between = /^\s$/.test(group) ? "\\s" : escaped(group)
    const grouped = between ? "|\\d{1,3}(?:" + between + "\\d{2,3})*" + between + "\\d{3}" : ""
    const [, sign, whole, fraction] =
        new RegExp("^(-?)(\\d+" + grouped + ")?(?:" + escaped(point) + "(\\d+))?$").exec(text(said)) || []
    if (!whole && !fraction) return null
    return toDecimal(sign + (whole || "0").replace(/\D/g, "") + (fraction ? "." + fraction : ""))
}
const numberValue = (value, pattern) => (blank(value) ? "" : ec.l10n.format(toDecimal(value), pattern))
const quantityValue = value => numberValue(value, "0.######")
// an amount with its currency's digits, and more where a unit price has them
function amountValue(value, currencyUomId) {
    const digits = (/\D(\d+)$/.exec(ec.l10n.formatCurrencyNoSymbol(0, currencyUomId)) || [null, ""])[1].length
    return numberValue(value, "0." + "0".repeat(digits) + "######")
}
const optionOf = (value, label) => ({value, label})
const withPresent = (options, value, label) =>
    !value || options.some(row => row.value === value) ? options : options.concat(optionOf(value, label || value))
const partLabel = part => [L("Part") + " " + part.orderPartSeqId, part.shipTo?.text].filter(Boolean).join(" · ")
// the part a dialog is about: the one named, else the order's only one
const partIn = (record, orderPartSeqId) =>
    blank(orderPartSeqId)
        ? record.parts.length === 1
            ? record.parts[0]
            : null
        : record.parts.find(part => part.orderPartSeqId === String(orderPartSeqId)) || null
// why something is not open to the user now, "" when it is
const refusedOf = can => (can.allowed ? "" : can.reason || L("You may not change this order"))
const editOptions = (orderId, orderPartSeqId, more) =>
    lib.call(S + "get#SalesOrderEditOptions", Object.assign({orderId, orderPartSeqId}, more))
const baseValues = record => ({orderId: record.order.orderId, orderRevision: record.order.orderRevision})
// the form's first values, with themselves as they were read
const formOf = values => Object.assign({asRead: JSON.stringify(values)}, values)

const priorityOptions = () =>
    Array.from({length: 9}, (row, index) => index + 1).map(priority =>
        optionOf(
            String(priority),
            priority +
                " · " +
                L(
                    priority === 1
                        ? "First in line for short stock"
                        : priority < usualPriority
                          ? "Ahead of the usual"
                          : priority === usualPriority
                            ? "The usual place"
                            : "Behind the usual"
                )
        )
    )
// what became of a line and where its price is from, each {label, text}
function lineFacts(line) {
    const unit = line.uomText ? " " + line.uomText : ""
    const price = [
        [line.priceSourceText, line.priceListName].filter(Boolean).join(" "),
        line.listText && L("list##Price") + " " + line.listText,
        line.calculatedText && line.calculatedText !== line.unitText && L("worked out") + " " + line.calculatedText
    ]
    const entered = [line.priceReason, line.priceByName, line.priceDateText]
    const quantities = [
        ["Reserved", line.reservedText],
        ["Picked", line.pickedText],
        ["Packed", line.packedText],
        ["Shipped", line.shippedText],
        ["Short", line.shortText],
        ["Returned", line.returnedText],
        ["Cancelled", line.cancelledText],
        ["Billed", line.billedText],
        ["On a draft invoice", line.draftBilledText]
    ]
    return [
        ["Pricing", price.filter(Boolean).join(" · ")],
        ["Price entered", entered.filter(Boolean).join(" · ")]
    ]
        .concat(quantities.map(([label, quantity]) => [label, quantity ? quantity + unit : ""]))
        .filter(row => row[1])
        .map(([label, said]) => ({label: L(label), text: said}))
}
const readers = {
    Edit(p, record) {
        const {order, can} = record
        const part = partIn(record, p.orderPartSeqId)
        const refusedText = refusedOf(can.edit)
        const values = Object.assign(baseValues(record), {orderName: order.orderName || ""})
        if (part)
            Object.assign(values, {
                orderPartSeqId: part.orderPartSeqId,
                otherPartyOrderId: part.otherPartyOrderId,
                settlementTermId: part.settlementTermId || ""
            })
        const termOptions = part && !refusedText ? editOptions(order.orderId, part.orderPartSeqId).termOptions : []
        return {
            refusedText,
            part,
            values: formOf(values),
            termsRefused: part ? refusedOf(part.can.terms) : "",
            termOptions: withPresent(termOptions, part?.settlementTermId, part?.termText),
            // set by whoever sent the order, who matches it by them
            facts: [
                [L("Placed"), order.placedText],
                [L("Sales channel"), order.salesChannelText],
                [L("External ID"), order.externalId]
            ]
                .filter(row => row[1])
                .map(row => row.join(" "))
                .join(" · ")
        }
    },
    Delivery(p, record) {
        const {order} = record
        const part = partIn(record, p.orderPartSeqId)
        if (!part) return {refusedText: L("Choose the part of the order"), values: baseValues(record)}
        const refusedText = refusedOf(part.can.edit)
        const deliveryRefused = refusedOf(part.can.delivery)
        const options =
            refusedText || deliveryRefused ? {} : editOptions(order.orderId, part.orderPartSeqId, {getRates: yes(p.rates)})
        const method = part.shipmentMethodEnumId ? (part.carrierPartyId || "_NA_") + ":" + part.shipmentMethodEnumId : ""
        const values = Object.assign(baseValues(record), {
            orderPartSeqId: part.orderPartSeqId,
            postalContactMechId: part.shipTo?.contactMechId || "",
            telecomContactMechId: part.telecomContactMechId || "",
            carrierAndShipmentMethod: method,
            shipAfterDate: dayValue(part.shipAfterDate),
            shipBeforeDate: dayValue(part.shipBeforeDate),
            estimatedShipDate: dayValue(part.estimatedShipDate),
            estimatedDeliveryDate: dayValue(part.estimatedDeliveryDate),
            priority: String(part.priority),
            shippingInstructions: part.shippingInstructions,
            isGift: flagValue(part.isGift),
            giftMessage: part.giftMessage,
            maySplit: part.maySplit || "",
            signatureRequiredEnumId: part.signatureRequiredEnumId || ""
        })
        const signatures = editSignatures(options, part)
        const addresses = withPresent(Array.from(options.addressOptions || []), values.postalContactMechId, part.shipTo?.text)
        return {
            refusedText,
            deliveryRefused,
            part,
            partLabel: record.parts.length > 1 ? partLabel(part) : "",
            values: formOf(values),
            newAddress,
            addressOptions: addresses.concat(optionOf(newAddress, L("Another address"))),
            addressListed: addresses.length <= listedChoices,
            phoneOptions: withPresent(Array.from(options.phoneOptions || []), values.telecomContactMechId, part.phoneText),
            deliveryOptions: withPresent(
                Array.from(options.deliveryOptions || []),
                method,
                [part.carrierName, part.methodText].filter(Boolean).join(" - ")
            ),
            rates: Array.from(options.deliveryOptions || []).filter(row => row.shippingTotal != null),
            signatureOptions: signatures,
            priorityOptions: priorityOptions()
        }
    },
    Line(p, record) {
        const {currencyUomId} = record.order
        const part = record.parts[0]
        const line = part?.lines[0]
        if (!line) return {available: false}
        const quantityRefused = refusedOf(line.can.edit)
        const values = Object.assign(baseValues(record), {
            orderItemSeqId: line.orderItemSeqId,
            quantity: quantityValue(line.quantity),
            unitAmount: amountValue(line.unitAmount, currencyUomId),
            useCalculatedPrice: "",
            overrideReason: "",
            itemDescription: line.description,
            requiredByDate: dayValue(line.requiredByDate)
        })
        return {
            refusedText: refusedOf(line.can.details),
            quantityRefused,
            part,
            line,
            facts: lineFacts(line),
            values: formOf(values)
        }
    },
    AddLines(p, record) {
        const parts = record.parts.filter(part => part.can.addLine.allowed)
        const refusedText = parts.length ? "" : refusedOf(record.parts[0].can.addLine)
        const asked = partIn(record, p.orderPartSeqId)
        const values = Object.assign(baseValues(record), {
            orderPartSeqId: (parts.includes(asked) ? asked : parts[0])?.orderPartSeqId || "",
            pasted: "",
            unitAmount: "",
            itemDescription: ""
        })
        for (const row of entryRows) Object.assign(values, {["productId" + row]: "", ["quantity" + row]: ""})
        return {
            refusedText,
            values,
            organizationPartyId: record.order.organizationPartyId,
            partOptions: parts.length > 1 ? parts.map(part => optionOf(part.orderPartSeqId, partLabel(part))) : [],
            // a store's rules work the shipping charge out
            chargeShown: !record.order.productStoreId
        }
    },
    // Send lines to another address, or with to=part Move lines to another part
    MoveLines(p, record) {
        const {order} = record
        const part = partIn(record, p.orderPartSeqId)
        if (!part) return {refusedText: L("Choose the part of the order"), values: baseValues(record)}
        const toPart = text(p.to) === "part"
        const lines = part.lines.filter(line => line.can.move.allowed)
        const others = toPart ? record.parts.filter(row => row !== part && row.can.moveLines.allowed) : []
        const refusedText =
            refusedOf(part.can.moveLines) ||
            (lines.length ? "" : L("No line of this part can move")) ||
            (toPart && !others.length ? L("The order has no other part that takes a line now") : "")
        const options = refusedText || toPart ? {} : editOptions(order.orderId, part.orderPartSeqId)
        const addresses = Array.from(options.addressOptions || [])
        const method = part.shipmentMethodEnumId ? (part.carrierPartyId || "_NA_") + ":" + part.shipmentMethodEnumId : ""
        const values = Object.assign(baseValues(record), {
            orderPartSeqId: part.orderPartSeqId,
            to: toPart ? "part" : "",
            toOrderPartSeqId: others[0]?.orderPartSeqId || "",
            postalContactMechId: addresses.length > 1 ? "" : newAddress,
            carrierAndShipmentMethod: method,
            shipAfterDate: dayValue(part.shipAfterDate),
            shipBeforeDate: dayValue(part.shipBeforeDate)
        })
        return {
            refusedText,
            toPart,
            partLabel: record.parts.length > 1 ? partLabel(part) : "",
            values: formOf(values),
            lineOptions: lines.map(line =>
                optionOf(
                    line.orderItemSeqId,
                    [line.description, [line.quantityText, line.uomText].filter(Boolean).join(" ")].filter(Boolean).join(" · ")
                )
            ),
            partOptions: others.map(row => optionOf(row.orderPartSeqId, partLabel(row))),
            newAddress,
            addressOptions: addresses.concat(optionOf(newAddress, L("Another address"))),
            addressListed: addresses.length <= listedChoices,
            deliveryOptions: withPresent(
                Array.from(options.deliveryOptions || []),
                method,
                [part.carrierName, part.methodText].filter(Boolean).join(" - ")
            )
        }
    },
    Payment(p, record) {
        const {order, can} = record
        const payment = blank(p.paymentId) ? null : record.payments.find(row => row.paymentId === String(p.paymentId))
        if (!blank(p.paymentId) && !payment) return {available: false}
        const refusedText = refusedOf(payment ? payment.can.change : can.addPayment)
        const part = payment || blank(p.orderPartSeqId) ? null : partIn(record, p.orderPartSeqId)
        const orderPartSeqId = payment?.orderPartSeqId || part?.orderPartSeqId || record.parts[0].orderPartSeqId
        const options = refusedText ? {} : editOptions(order.orderId, orderPartSeqId)
        const optionsOf = (kind, rows, id, label) =>
            withPresent(
                Array.from(rows || []).map(row => optionOf(kind + row.value, row.label)),
                id ? kind + id : "",
                label
            )
        const methods = optionsOf("method:", options.paymentMethodOptions, payment?.paymentMethodId, payment?.methodText)
        const instrumentId = payment && !payment.paymentMethodId ? payment.paymentInstrumentEnumId : ""
        const instruments = optionsOf("instrument:", options.instrumentOptions, instrumentId, payment?.instrumentText)
        // The methods on file are a list, then the other ways to pay; a new card is added below the form (NewCard.xml).
        const payByListed = methods.length > 0 && methods.length <= listedChoices
        const payInstrument = instrumentId ? "instrument:" + instrumentId : ""
        const payMethod = payment?.paymentMethodId ? "method:" + payment.paymentMethodId : ""
        const payBy = payment ? payMethod || (payByListed && payInstrument ? otherWay : payInstrument) : methods[0]?.value || ""
        const values = Object.assign(baseValues(record), {
            orderPartSeqId,
            paymentId: payment?.paymentId || "",
            lastUpdated: payment?.lastUpdated ?? "",
            payBy,
            payInstrument,
            amount: amountValue(payment ? payment.amount : order.unpaidAmount, order.currencyUomId),
            comments: "",
            // of a new payment: what the order still needs, and the payments there are, as they are now
            unpaidAmount: payment ? "" : (can.addPayment.unpaidAmount ?? ""),
            paymentsRead: payment ? "" : record.payments.map(stampedPayment).join(","),
            // one try of this dialog: pressed again, it answers the payment made and sends nothing more
            // a key is at most 40 characters, with the "-send" its authorization adds
            operationKey: "opay-" + ec.user.randomString(24)
        })
        // a card added from this dialog is chosen, over what the payment was read with; the order may have changed meanwhile
        const added = blank(p.paymentMethodId) ? null : methods.find(row => row.value === "method:" + p.paymentMethodId)
        // the same card typed again is a second one at the gateway: said, for the user to choose the one that was there
        const onFile =
            !!added &&
            methods.some(row => row !== added && [row.label, row.label + ", " + L("this order only")].includes(added.label))
        return {
            refusedText,
            payment,
            values: Object.assign(formOf(values), added ? {payBy: added.value} : {}),
            addedText: added
                ? L("Added") +
                  ": " +
                  added.label +
                  (onFile ? ". " + L("A card with the same last digits and expiry is on file already") : "")
                : "",
            addedGone: !blank(p.paymentMethodId) && !added,
            payByListed,
            payByOptions: methods.concat(payByListed ? optionOf(otherWay, L("Another way")) : instruments),
            otherWay,
            instrumentOptions: payByListed ? instruments : [],
            // only a method on file has a gateway
            methodValues: methods.map(row => row.value),
            mayAuthorize: !refusedText && !order.draft,
            unpaidText: order.unpaidText
        }
    },
    ProposeChange(p, record) {
        const {order, can} = record
        // a substitute is for a line that was found short, chosen on the changes' own page
        const kinds = can.proposeChange.kinds.filter(row => row.value !== "OckSubstitute")
        const refusedText = kinds.length ? refusedOf(can.proposeChange) : L("You may not change this order")
        const lines = record.parts
            .flatMap(part => part.lines)
            .filter(line => (line.kind === "product" || line.productId) && !line.workedOut)
        const line = lines.find(row => row.orderItemSeqId === String(p.orderItemSeqId || "")) || null
        // with none named the first part that takes no edit of its own
        const settled = record.parts.find(
            row => !row.can.edit.allowed && !["OrderCancelled", "OrderRejected"].includes(row.statusId)
        )
        const part = partIn(record, p.orderPartSeqId || line?.orderPartSeqId || settled?.orderPartSeqId)
        const options = refusedText
            ? {}
            : lib.call("mantle.order.OrderChangeServices.get#OrderChangeOptions", {
                  orderId: order.orderId,
                  orderPartSeqId: part?.orderPartSeqId || null
              })
        const chargeOptions = Array.from(options.chargeOptions || [])
        const asked = kinds.find(row => row.value === p.orderChangeKindEnumId) || kinds[0]
        const oneStepKinds = kinds.filter(row => row.oneStep).map(row => row.value)
        // the seller's rules a change that may raise the total or lower a price may meet: one that does waits for the rule's approver
        const approvalRules = Array.from(options.approvalRules || [])
        const ruled = value => approvalRules.length > 0 && ruledKinds.includes(value)
        const values = Object.assign(baseValues(record), {
            orderChangeKindEnumId: asked?.value || "",
            orderItemSeqId: line?.orderItemSeqId || "",
            orderPartSeqId: part?.orderPartSeqId || "",
            quantity: quantityValue(line?.quantity),
            proposedUnitAmount: amountValue(line?.unitAmount, order.currencyUomId),
            requiredByDate: dayValue(line?.requiredByDate),
            productId: "",
            itemTypeEnumId: chargeOptions[0]?.value || "",
            amount: "",
            itemDescription: "",
            addressContactMechId: "",
            shipmentMethodEnumId: part?.shipmentMethodEnumId || "",
            carrierPartyId: part?.carrierPartyId || "",
            reason: "",
            customerConsentRef: "",
            operationKey: "order-change-" + ec.user.randomString(24),
            // the kinds the dialog says are applied at once
            atOnceKinds: oneStepKinds.join(",")
        })
        return {
            refusedText,
            line,
            values,
            organizationPartyId: order.organizationPartyId,
            kindOptions: kinds.map(row => optionOf(row.value, row.label)),
            lineOptions: lines.map(row =>
                optionOf(row.orderItemSeqId, [row.orderItemSeqId, row.description, row.quantityText].filter(Boolean).join(" · "))
            ),
            partOptions: record.parts.length > 1 ? record.parts.map(row => optionOf(row.orderPartSeqId, partLabel(row))) : [],
            addressOptions: Array.from(options.addressOptions || []),
            methodOptions: Array.from(options.methodOptions || []),
            carrierOptions: Array.from(options.carrierOptions || []),
            chargeOptions,
            // the kinds that go through at once for this user, those that do unless they meet a rule, and those that wait
            atOnceKinds: oneStepKinds.filter(value => !ruled(value)),
            ruledAtOnceKinds: oneStepKinds.filter(ruled),
            ruledKinds: kinds.map(row => row.value).filter(ruled),
            rulesText: approvalRules.map(row => row.ruleText + ": " + row.approverText).join("; "),
            waitingKinds: kinds.filter(row => !row.oneStep).map(row => row.value)
        }
    },
    ChangesLog(p, record) {
        const history = Array.from(record.history || []).map(row =>
            Object.assign(
                {
                    // the change in one text, which a phone shows beside its date
                    changeText:
                        [row.fieldText, row.lineText ? L("line") + " " + row.lineText : ""].filter(Boolean).join(" · ") +
                        ": " +
                        [row.oldText || "-", row.newText || "-"].join(" → ")
                },
                row
            )
        )
        return {refusedText: "", history, cut: history.length >= recordedHistory}
    }
}
const stampedPayment = payment => payment.paymentId + ":" + payment.lastUpdated
const editSignatures = (options, part) =>
    withPresent(Array.from(options.signatureOptions || []), part.signatureRequiredEnumId, part.signatureText)
// The order's record without the approval's warnings, which the page alone shows.
const readRecord = (p, more = {}) => recordOf(p.appRoot, p.orderId, Object.assign({approvalWarnings: false}, more))
// What a dialog shows: available false for an order, a line or a payment that is not there for the user, and for an app without an
// order page, all alike; refusedText why nothing can be saved in it now.
function open(p) {
    const unavailable = {available: false, unavailableText: L("This is not available")}
    const reader = Object.hasOwn(readers, String(p.dialog)) ? readers[p.dialog] : null
    if (!reader) throw new Error("Unknown order dialog " + p.dialog)
    if (p.dialog === "Line" && blank(p.orderItemSeqId)) return unavailable
    const record = readRecord(p, p.dialog === "Line" ? {orderItemSeqId: p.orderItemSeqId} : {})
    if (!record.orderFound) return unavailable
    const found = Object.assign({available: true, order: record.order}, reader(p, record))
    return found.available ? found : unavailable
}

// ===== saves =====
// Words for the refusals whose own would not tell this reader what to do; the others are Mantle's own sentences, which name the state,
// the shipment or the invoice in the way and what may be done instead.
const staleText =
    "Not saved: someone changed this order while this was open. What you entered is still here; close this and open it again to see the order as it is now"
const staleCodes = ["REVISION_CHANGED", "REVISION_REQUIRED", "STALE_ORDER", "STALE_REVISION"]
const wordsOf = Object.assign(Object.fromEntries(staleCodes.map(code => [code, staleText])), {
    PERMISSION_DENIED: "You may not do this",
    PROMOTION_LINE: "A promotion made this line and changes it by itself",
    CAPTURE_DENIED: "This payment's gateway takes the money at once, which Accounting does",
    CONSENT_REQUIRED: "Enter how the customer agreed",
    KIND_INVALID: "Choose what is to change",
    LINES_REQUIRED: "Choose the line",
    OPERATION_KEY_CONFLICT: "This was already saved with other values. Close this and open it again to see what was saved"
})
// what the reader may do next, after Mantle's sentence
const nextOf = {
    PAYMENT_NOT_EDITABLE: "Accounting changes it",
    GROUP_PAYMENT: "Accounting changes it",
    PAYMENT_UNAVAILABLE: "Close this to see the order's payments"
}
const faultText = "Something went wrong on the server. Try again, and tell your administrator if it happens again"
// Calls a save in a transaction of its own: {out}, or {code, message} of its refusal in the reader's words, of several the first. A
// fault, and a sign-in or an authorization the server asks for, stay the errors they are; what a fault says goes to the log.
function attemptOnce(service, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call() || {}
        if (!ec.message.hasError()) return {out}
        const [said] = ec.message
            .getErrorsString()
            .replace(/^(?:Error: )+/, "")
            .split("\n")
        const code = /^([A-Z][A-Z0-9_]+): /.exec(said)?.[1] || ""
        const errorClass = ec.message.errorClass()
        if (errorClass === "fault") {
            ec.logger.error("An action of the order page failed in " + service + ": " + ec.message.getErrorsString())
            return {code: "FAULT", message: L(faultText), errorClass}
        }
        const own = said.slice(code ? code.length + 2 : 0).trim()
        const words = Object.hasOwn(nextOf, code) ? own + ". " + L(nextOf[code]) : own
        return {code: code || "REFUSED", message: Object.hasOwn(wordsOf, code) ? L(wordsOf[code]) : words, errorClass}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
// Two equal posts at the same moment, which the operation's key tells: the one that waited for the other finds the order or its
// payments changed, by the other. Asked again it has the other's answer, or the same refusal when someone else made the change.
const overtakenCodes = staleCodes.concat("PAYMENTS_CHANGED", "OPERATION_KEY_CONFLICT")
function attempt(service, parameters) {
    const first = attemptOnce(service, parameters)
    return parameters.operationKey && overtakenCodes.includes(first.code) ? attemptOnce(service, parameters) : first
}
const refuse = refused => {
    if (refused.errorClass) ec.message.addError(refused.message, refused.errorClass)
    else ec.message.addError(refused.message)
    return null
}
const say = (message, type = "success") => ec.message.addMessage(message, type)
// what the save did to the order's status, which the reader did not ask for
const movedTexts = {
    OrderHold: "The order is on hold now; the page says why",
    OrderPlaced: "The order waits for approval again",
    OrderCancelled: "Nothing of the order is left open, so it is cancelled"
}
const statusOf = orderId => (blank(orderId) ? null : lib.one("mantle.order.OrderHeader", {orderId: String(orderId)})?.statusId)
// One call of an order service: its answer after saying what was saved and what became of the order's status, or null, refused, in the
// words made for its code when words has any.
function run(p, service, parameters, saidText, words = {}) {
    const before = statusOf(p.orderId)
    const {out, ...refused} = attempt(service, Object.assign({orderId: p.orderId, orderRevision: p.orderRevision}, parameters))
    if (!out) return refuse(words[refused.code] ? Object.assign(refused, {message: words[refused.code]()}) : refused)
    say(L(saidText))
    if (out.statusId && before && out.statusId !== before && movedTexts[out.statusId]) say(L(movedTexts[out.statusId]), "warning")
    return out
}
// One of the page's own actions, which has no dialog to fill in or only a reason: its answer, after saying what saidOf makes of it
// ([text, type]), or null, refused.
const pageStaleText = "Nothing was done: someone changed this order since you opened it. Load the page again to see it as it is now"
function act(service, parameters, saidOf, words = {}) {
    const {out, ...refused} = attempt(service, parameters)
    const own = staleCodes.includes(refused.code) ? pageStaleText : words[refused.code]
    if (!out) return refuse(own ? Object.assign(refused, {message: L(own)}) : refused)
    say(...saidOf(out))
    return out
}
const revised = p => ({orderId: p.orderId, orderRevision: p.orderRevision || null})
const heldText = "it is on hold now, the page says why"
const isDate = said => ec.l10n.parseTimestamp(said) != null
// the fields that hold a number or a date, with the words for one that holds something else
const numberFields = {quantity: "Quantity", unitAmount: "Price", amount: "Amount", proposedUnitAmount: "New price"}
const dateFields = {
    requiredByDate: "Required by",
    shipAfterDate: "Ship after",
    shipBeforeDate: "Ship by",
    estimatedShipDate: "Expected to ship",
    estimatedDeliveryDate: "Expected to arrive"
}
// The number and date fields among these that a form posts, the numbers as Decimals and an empty one "", or null, refused in words.
function typedIn(p, names) {
    const typed = {}
    for (const name of names.filter(key => p[key] !== undefined)) {
        const said = text(p[name])
        const number = Object.hasOwn(numberFields, name)
        if (!number && !Object.hasOwn(dateFields, name)) continue
        typed[name] = number && said ? numberOf(said) : said
        if (typed[name] == null || (!number && said && !isDate(said)))
            return refuse({
                message: L((number ? numberFields : dateFields)[name]) + ": " + said + " " + L(number ? "is not a number" : "is not a date")
            })
    }
    return typed
}
// text as it is stored: a browser posts the end of a line as CR LF
const plainText = value => text(value).replace(/\r\n?/g, "\n")
function sameValue(name, a, b) {
    if (plainText(a) === plainText(b)) return true
    if (!Object.hasOwn(numberFields, name)) return false
    const [first, second] = [numberOf(a), numberOf(b)]
    return !!first && !!second && first.compare(second) === 0
}
// the values a dialog was opened with, as it posts them back
function readValues(p) {
    try {
        return JSON.parse(text(p.asRead) || "{}")
    } catch (error) {
        return {}
    }
}
// The fields a dialog posted that differ from the values it was opened with: those the user changed, null when one is refused.
function changedIn(p, names) {
    const typed = typedIn(p, names)
    if (!typed) return null
    const read = readValues(p)
    return Object.fromEntries(
        names
            .filter(name => p[name] !== undefined && !sameValue(name, p[name], read[name]))
            .map(name => [name, typed[name] ?? plainText(p[name])])
    )
}
const nothingChanged = () => {
    say(L("Nothing was changed"), "info")
    return {}
}

const deliveryFields = [
    "postalContactMechId",
    "telecomContactMechId",
    "carrierAndShipmentMethod",
    "shipAfterDate",
    "shipBeforeDate",
    "estimatedShipDate",
    "estimatedDeliveryDate",
    "priority",
    "shippingInstructions",
    "isGift",
    "giftMessage",
    "maySplit",
    "signatureRequiredEnumId"
]
// the address typed for Another address, or null, refused in words
function typedAddress(p) {
    const address = Object.fromEntries(addressFields.filter(name => !blank(p[name])).map(name => [name, text(p[name])]))
    return blank(address.address1) || blank(address.city) ? refuse({message: L("Give the address and city")}) : address
}
// "product, quantity" on each line of a pasted list, as they are written: split by a tab or a semicolon, else by the comma or the space
// before a number at its end; a quantity left out is "".
function pastedLines(pasted) {
    return text(pasted)
        .split(/\r\n?|\n/)
        .filter(row => row.trim())
        .map(row => {
            const cells = row.split(/[\t;]/)
            const [, product, quantity] =
                cells.length > 1 ? [null, ...cells] : /^(.*?)\s*[,\s]\s*(\d[\d.,'\u00a0\u202f]*)$/.exec(row.trim()) || [null, row, ""]
            return {product: product.trim(), quantity: quantity.trim()}
        })
}
// The lines entered in Add lines, its rows and its pasted list, or null, refused in words with the place of the one that is wrong.
function enteredLines(p) {
    const typed = entryRows.map(row => ({
        at: L("Row") + " " + row,
        product: text(p["productId" + row]),
        quantity: text(p["quantity" + row])
    }))
    const pasted = pastedLines(p.pasted).map((row, index) => Object.assign({at: L("Line") + " " + (index + 1) + " " + L("of the list")}, row))
    const entered = typed.concat(pasted).filter(row => row.product || row.quantity)
    if (!entered.length) return refuse({message: L("Enter a product, or paste a list")})
    // before anything is looked up
    if (entered.length > lineCap)
        return refuse({
            message: L("Add at most") + " " + lineCap + " " + L("lines at a time") + "; " + L("this has") + " " + entered.length
        })
    for (const row of entered) {
        if (!row.product) return refuse({message: row.at + ": " + L("enter the product")})
        row.number = row.quantity ? numberOf(row.quantity) : toDecimal(1)
        if (!row.number) return refuse({message: row.at + ": " + row.quantity + " " + L("is not a quantity")})
    }
    return entered.map(row => ({productId: productIdOf(row.product), quantity: row.number}))
}
// a product as people write it: its ID, or the ID it is known by when one product alone has it
function productIdOf(said) {
    if (lib.one("mantle.product.Product", {productId: said})) return said
    const known = lib.rows("mantle.product.Product", {pseudoId: said})
    return known.length === 1 ? known[0].productId : said
}
const payFields = payBy => {
    const [, kind, id] = /^(method|instrument):(.+)$/.exec(text(payBy)) || []
    return {paymentMethodId: kind === "method" ? id : null, paymentInstrumentEnumId: kind === "instrument" ? id : null}
}
// What the gateway said of a payment that was sent: {text, type}.
function answered(paymentId, out) {
    const at = L("Payment") + " " + paymentId + " "
    if (out.outcome === "authorized") return {text: at + L("is authorized"), type: "success"}
    const said = out.message ? ": " + out.message : ""
    if (out.outcome === "declined") return {text: at + L("was declined") + said, type: "warning"}
    if (out.outcome === "pending")
        return {text: at + L("was sent and has no answer yet; nothing more is sent until it has") + said, type: "warning"}
    return {text: at + L("was not authorized") + said, type: "warning"}
}
const paidStatuses = ["PmntAuthorized", "PmntDelivered", "PmntConfirmed"]
// Sends a payment to its gateway and says what became of it. When that is refused, the gateway was not asked by this try: what is true
// of the payment is read again, as another one may have sent it while this one waited. saved is whether this dialog has just saved it;
// an unchanged one that was not sent is an error, which leaves the dialog open. False for that alone.
function sendPayment(p, {paymentId, orderRevision, lastUpdated, operationKey}, saved) {
    const {out, ...refused} = attempt(S + "authorize#SalesOrderPayment", {
        orderId: p.orderId,
        orderRevision,
        paymentId,
        lastUpdated,
        operationKey
    })
    const tell = ({text: said, type}) => {
        say(said, type)
        return true
    }
    const warn = (said, more = "") => tell({text: L("Payment") + " " + paymentId + " " + L(said) + (more && ": " + more), type: "warning"})
    if (out) return tell(answered(paymentId, out))
    const stale = staleCodes.includes(refused.code)
    const now = readRecord(p).payments?.find(row => row.paymentId === String(paymentId))
    if (paidStatuses.includes(now?.statusId)) return tell(answered(paymentId, {outcome: "authorized"}))
    if (refused.code === "GATEWAY_OUTCOME_UNKNOWN" || now?.outcomeUnknown)
        return warn("was sent to its gateway and the answer is not known; nothing more is sent until the gateway is asked")
    if (now?.gatewayHeld) return tell(answered(paymentId, {outcome: "pending"}))
    // the answer to the try that was first
    if (stale && saved && now?.gatewayText) return warn("was not authorized", now.gatewayText)
    if (saved)
        return warn("is saved, and was not sent to its gateway", stale ? L("the order changed meanwhile; open the payment to send it") : refused.message)
    return !!refuse(
        stale
            ? {message: L("Payment") + " " + paymentId + " " + L("was not sent: the order or the payment changed since you opened this. Close this to see it as it is now")}
            : refused
    )
}
const authorizePayment = p =>
    sendPayment(
        p,
        {paymentId: p.paymentId, orderRevision: p.orderRevision, lastUpdated: p.lastUpdated, operationKey: p.operationKey || null},
        false
    )
// Who made a payment, by its first recorded status.
function madeBy(paymentId) {
    const made = lib
        .find("moqui.entity.EntityAuditLog", {
            changedEntityName: "mantle.account.payment.Payment",
            changedFieldName: "statusId",
            pkPrimaryValue: String(paymentId)
        })
        .orderBy("changedDate")
        .limit(1)
        .list()[0]
    const account = made?.changedByUserId ? lib.one("moqui.security.UserAccount", {userId: made.changedByUserId}) : null
    return account?.userFullName || account?.username || ""
}
// Why a new payment is refused after the order's payments changed: those made or changed since the dialog opened, and what is open now.
function paymentsChangedText(p) {
    const {order, payments = []} = readRecord(p)
    const read = text(p.paymentsRead).split(",")
    const since = payments
        .filter(payment => !read.includes(stampedPayment(payment)))
        .map(payment => {
            const isNew = !read.some(row => row.startsWith(payment.paymentId + ":"))
            const what = [payment.amountText, payment.methodText || payment.instrumentText].filter(Boolean).join(", ")
            const by = isNew ? madeBy(payment.paymentId) : ""
            return L(isNew ? "payment" : "changed payment") + " " + payment.paymentId + " (" + what + ")" + (by && " " + L("by") + " " + by)
        })
    return [
        L("Not saved: the order's payments changed since you opened this"),
        since.length ? since.join("; ") : "",
        order?.unpaidText ? L("still open now") + ": " + order.unpaidText : L("nothing more is to be paid")
    ]
        .filter(Boolean)
        .join(". ")
}
// Save, and with authorize Save and authorize: the payment first, in a transaction that ends before the gateway is asked, so whatever
// the gateway does, or its adapter, the payment stays. What went wrong with it then is said, never an error: the save is done, and an
// error would leave the dialog open to make a second one. The same dialog posted again finds the same payment and the same answer.
function savePayment(p) {
    const other = text(p.payBy) === otherWay
    const {paymentMethodId, paymentInstrumentEnumId} = payFields(other ? p.payInstrument : p.payBy)
    if (!paymentMethodId && !paymentInstrumentEnumId) return refuse({message: L("Choose how it is paid")})
    const out = blank(p.paymentId)
        ? newPayment(p, {paymentMethodId, paymentInstrumentEnumId})
        : changedPayment(p, {paymentMethodId: paymentMethodId || "", paymentInstrumentEnumId: paymentInstrumentEnumId || ""})
    if (!out || !p.authorize) return out
    const {paymentId, orderRevision, lastUpdated, unchanged} = out
    const operationKey = blank(p.operationKey) ? null : p.operationKey + "-send"
    return sendPayment(p, {paymentId, orderRevision, lastUpdated, operationKey}, !unchanged) ? out : null
}
function newPayment(p, payBy) {
    const typed = typedIn(p, ["amount"])
    if (!typed) return null
    // the dialog fills in what is open where the user may see it; left empty elsewhere, the payment is for all of it
    if (typed.amount === "" && readValues(p).amount) return refuse({message: L("Enter the amount")})
    return run(
        p,
        S + "add#SalesOrderPayment",
        Object.assign(
            {
                orderPartSeqId: p.orderPartSeqId || null,
                amount: typed.amount || null,
                comments: p.comments || null,
                unpaidAmount: blank(p.unpaidAmount) ? null : toDecimal(p.unpaidAmount),
                operationKey: p.operationKey || null
            },
            payBy
        ),
        "Payment saved",
        {PAYMENTS_CHANGED: () => paymentsChangedText(p)}
    )
}
function changedPayment(p, payBy) {
    const changed = changedIn(p, ["payBy", "amount"].concat(text(p.payBy) === otherWay ? "payInstrument" : []))
    if (!changed) return null
    const {paymentId, lastUpdated} = p
    if (!Object.keys(changed).length)
        return p.authorize ? {paymentId, orderRevision: p.orderRevision, lastUpdated, unchanged: true} : nothingChanged()
    const values = Object.assign({paymentId, lastUpdated}, "amount" in changed ? {amount: changed.amount} : {})
    if ("payBy" in changed || "payInstrument" in changed) Object.assign(values, payBy)
    return run(p, S + "update#SalesOrderPayment", values, "Payment saved")
}
function proposeChange(p) {
    const kind = text(p.orderChangeKindEnumId)
    if (!kind) return refuse({message: L("Choose what is to change")})
    const typed = typedIn(
        p,
        {
            OckCancel: ["quantity"],
            OckQuantity: ["quantity"],
            OckPrice: ["proposedUnitAmount"],
            OckShipDate: ["requiredByDate"],
            OckCharge: ["amount"]
        }[kind] || []
    )
    if (!typed) return null
    // applied at once only where the dialog said so and it is so now: a change that waited when it was read still waits
    const applyNow =
        text(p.atOnceKinds).split(",").includes(kind) &&
        !!readRecord(p).can?.proposeChange.kinds.some(row => row.value === kind && row.oneStep)
    const isNewLine = kind === "OckQuantity" && blank(p.orderItemSeqId)
    const lineKinds = ["OckCancel", "OckPrice", "OckQuantity", "OckShipDate"]
    const charge = {
        itemTypeEnumId: p.itemTypeEnumId || null,
        itemDescription: p.itemDescription || null,
        proposedUnitAmount: typed.amount || null
    }
    const line = {
        orderItemSeqId: p.orderItemSeqId || null,
        productId: isNewLine ? p.productId || null : null,
        quantity: typed.quantity || null,
        proposedUnitAmount: typed.proposedUnitAmount || null,
        requiredByDate: typed.requiredByDate || null
    }
    const {out, ...refused} = attempt("mantle.order.OrderChangeServices.propose#OrderChange", {
        orderId: p.orderId,
        orderChangeKindEnumId: kind || null,
        expectedOrderRevision: p.orderRevision,
        applyNow,
        reason: p.reason || null,
        cancellationReason: kind === "OckCancel" ? p.reason || null : null,
        customerConsentRef: p.customerConsentRef || null,
        orderPartSeqId: lineKinds.includes(kind) ? null : p.orderPartSeqId || null,
        addressContactMechId: kind === "OckAddress" ? p.addressContactMechId || null : null,
        shipmentMethodEnumId: kind === "OckShipMethod" ? p.shipmentMethodEnumId || null : null,
        carrierPartyId: kind === "OckCarrier" ? p.carrierPartyId || null : null,
        lines:
            kind === "OckCharge" ? [charge] : lineKinds.includes(kind) && (line.orderItemSeqId || line.productId) ? [line] : [],
        operationKey: p.operationKey || null
    })
    if (!out) return refuse(refused)
    const at = L("Change") + " " + out.requestId + " "
    if (out.outcome === "applied") say(at + L("is applied"))
    else {
        const why = [out.reason].concat(Array.from(out.conflicts || []).map(row => row.message)).filter(Boolean)
        say(at + L("waits for an approver") + (why.length ? ": " + why.join("; ") : ""), why.length ? "warning" : "success")
    }
    return out
}

// A part's shipment and its invoice are Warehouse's and Accounting's own services, which ask for their permissions; a second press
// of the same try is answered with the first one's.
const partTry = (p, kind) => ({
    orderId: p.orderId,
    orderPartSeqId: p.orderPartSeqId || "01",
    operationKey: p.operationKey || kind + "-" + ec.user.randomString(20)
})
const shipPart = p =>
    act(
        "mantle.shipment.WarehouseTaskServices.create#OutgoingShipment",
        partTry(p, "ship"),
        out => [L("Shipment") + " " + out.result.shipmentId + " " + L("is created; Warehouse picks and packs it")],
        {RECORD_UNAVAILABLE: "No shipment was created: this part has no facility, or one you do not ship from"}
    )
const invoicePart = p =>
    act(
        "mantle.account.InvoiceServices.create#InvoiceFromSource",
        partTry(p, "invoice"),
        out => [L("Invoice") + " " + out.invoiceId + " " + L("is created; Accounting finalizes it")],
        {
            ORDER_UNAVAILABLE: wordsOf.PERMISSION_DENIED,
            ORGANIZATION_DENIED: wordsOf.PERMISSION_DENIED,
            NOTHING_TO_BILL: "Nothing is left to invoice of this part, so no invoice was created"
        }
    )

// The lines chosen, one or a list, to another part or to an address, which makes a part. What the split did to the money, and what a
// part still needs of an order that has payments, is said to who sees its amounts.
function moveLines(p) {
    const orderItemSeqIds = (Array.isArray(p.lineIds) ? p.lineIds : [p.lineIds]).map(text).filter(Boolean)
    if (!orderItemSeqIds.length) return refuse({message: L("Choose the lines to move")})
    const values = {orderItemSeqIds}
    if (text(p.to) === "part") {
        if (blank(p.toOrderPartSeqId)) return refuse({message: L("Choose the part they move to")})
        values.toOrderPartSeqId = p.toOrderPartSeqId
    } else {
        if (blank(p.postalContactMechId)) return refuse({message: L("Choose where they ship to")})
        const changed = changedIn(p, ["carrierAndShipmentMethod", "shipAfterDate", "shipBeforeDate"])
        if (!changed) return null
        Object.assign(values, changed)
        if (text(p.postalContactMechId) === newAddress) values.address = typedAddress(p)
        else values.postalContactMechId = p.postalContactMechId
        if (values.address === null) return null
    }
    const out = run(p, S + "move#SalesOrderLines", values, "Lines moved")
    if (!out) return null
    if (out.cancelledPartSeqId) say(L("Part") + " " + out.cancelledPartSeqId + " " + L("has no line left and is closed"))
    const {order, payments, amountsShown} = readRecord(p)
    if (!amountsShown) return out
    const money = value => ec.l10n.formatCurrency(value, order.currencyUomId)
    if (toDecimal(out.previousTotal).compare(out.grandTotal) !== 0)
        say(
            ec.resource.expand("The order's total was ${before} and is ${after} now", "", {
                before: money(out.previousTotal),
                after: money(out.grandTotal)
            }),
            "warning"
        )
    for (const part of payments.length ? Array.from(out.parts) : [])
        if (toDecimal(part.unpaidAmount).compare(0) > 0)
            say(
                L("Part") + " " + part.orderPartSeqId + " " + L("still needs a payment of") + " " + money(part.unpaidAmount),
                "warning"
            )
    return out
}

const saves = {
    order(p) {
        const changed = changedIn(p, ["orderName", "otherPartyOrderId", "settlementTermId"])
        if (!changed) return null
        if (!Object.keys(changed).length) return nothingChanged()
        return run(p, S + "update#SalesOrder", Object.assign({orderPartSeqId: p.orderPartSeqId || null}, changed), "Order saved")
    },
    delivery(p) {
        const changed = changedIn(p, deliveryFields)
        if (!changed) return null
        if (changed.postalContactMechId === newAddress) {
            delete changed.postalContactMechId
            changed.address = typedAddress(p)
            if (!changed.address) return null
        }
        if (!Object.keys(changed).length) return nothingChanged()
        return run(
            p,
            S + "update#SalesOrderPart",
            Object.assign({orderPartSeqId: p.orderPartSeqId || null}, changed),
            "Delivery saved"
        )
    },
    line(p) {
        const changed = changedIn(p, ["quantity", "unitAmount", "itemDescription", "requiredByDate"])
        if (!changed) return null
        if (yes(p.useCalculatedPrice)) {
            delete changed.unitAmount
            changed.useCalculatedPrice = "Y"
        } else if (changed.unitAmount) changed.overrideReason = p.overrideReason || null
        else if (changed.unitAmount === "") return refuse({message: L("Enter a price, or take the customer's price")})
        if (!Object.keys(changed).length) return nothingChanged()
        return run(p, S + "store#SalesOrderLine", Object.assign({orderItemSeqId: p.orderItemSeqId}, changed), "Line saved")
    },
    lines(p) {
        const lines = enteredLines(p)
        if (!lines) return null
        const saidText = lines.length === 1 ? "Line added" : "Lines added"
        return run(p, S + "add#SalesOrderLines", {orderPartSeqId: p.orderPartSeqId || null, lines}, saidText)
    },
    charge(p) {
        const typed = typedIn(p, ["unitAmount"])
        if (!typed) return null
        if (!typed.unitAmount) return refuse({message: L("Enter the amount")})
        return run(
            p,
            S + "store#SalesOrderLine",
            {
                orderPartSeqId: p.orderPartSeqId || null,
                itemTypeEnumId: "ItemShipping",
                quantity: 1,
                unitAmount: typed.unitAmount,
                overrideReason: L("Shipping charge"),
                itemDescription: p.itemDescription || null
            },
            "Shipping charge added"
        )
    },
    moveLines,
    payment: savePayment,
    proposeChange,
    shipPart,
    invoicePart,
    authorize: authorizePayment,
    place: p =>
        act(
            S + "place#SalesOrder",
            revised(p),
            out =>
                out.outcome === "held"
                    ? [L("Order placed") + "; " + L(heldText), "warning"]
                    : [L(out.outcome === "approved" ? "Order placed and approved" : "Order placed; it waits for approval")],
            {LINES_REQUIRED: "Add a product first"}
        ),
    approve: p =>
        act(S + "approve#SalesOrder", Object.assign({operationKey: p.operationKey || null}, revised(p)), out =>
            out.creditHeld
                ? [L("Not approved: the order is over the customer's credit limit, so it is on hold"), "warning"]
                : out.outcome === "held"
                  ? [L("Approval saved") + "; " + L(heldText), "warning"]
                  : [L(out.outcome === "approved" ? "Order approved" : "Approval saved; another approver has to approve it too")]
        ),
    hold: p =>
        blank(p.holdComment)
            ? refuse({message: L("Give the reason for the hold")})
            : act(
                  S + "hold#SalesOrder",
                  {orderId: p.orderId, holdTypeEnumId: p.holdTypeEnumId || "OhtManual", holdComment: p.holdComment},
                  () => [L("The order is on hold")]
              ),
    release: p =>
        blank(p.releaseComment)
            ? refuse({message: L("Give the reason for the release")})
            : act(
                  S + "release#SalesOrderHold",
                  {orderHoldReasonId: p.orderHoldReasonId, releaseComment: p.releaseComment},
                  out => (out.outcome === "held" ? [L("Hold released; another one is open"), "warning"] : [L("Hold released")])
              ),
    cancelOrder: p =>
        blank(p.reason)
            ? refuse({message: L("Give the reason the order is cancelled")})
            : act(S + "cancel#SalesOrder", Object.assign({reason: p.reason}, revised(p)), () => [L("Order cancelled")]),
    cancelRemainder: p =>
        act(S + "cancel#SalesOrderRemainder", revised(p), out => [
            ec.resource.expand("Cancelled what was left of ${count} line(s)", "", {count: out.cancelledCount})
        ]),
    clone: p =>
        act(S + "clone#SalesOrder", {orderId: p.orderId, operationKey: p.operationKey || null}, out => [
            ec.resource.expand("Order ${copy} copied from ${orderId}", "", {copy: out.orderId, orderId: p.orderId})
        ]),
    reorder: p =>
        act(
            "mantle.order.StoreOperationsServices.reorder#StoreOrder",
            Object.assign({operationKey: p.operationKey || null}, revised(p)),
            out => [out.message]
        ),
    resend: p =>
        act(
            "ironstone.shared.OrderPageServices.resend#Confirmation",
            {
                appRoot: p.appRoot,
                orderId: p.orderId,
                toAddress: p.toAddress,
                emailAccountId: p.emailAccountId || null,
                note: p.note || null,
                operationKey: p.operationKey
            },
            ({status, recipient}) => {
                const values = {orderId: p.orderId, recipient}
                const said = message => ec.resource.expand(message, "", values)
                if (status === "sent") return [said("The confirmation of order ${orderId} is sent to ${recipient}")]
                if (status === "failed")
                    return [said("The confirmation of order ${orderId} is not sent to ${recipient}"), "warning"]
                return [said("The confirmation of order ${orderId} is on its way to ${recipient}")]
            }
        ),
    facility: p =>
        act(S + "update#SalesOrderFacility", Object.assign({facilityId: p.facilityId || null}, revised(p)), () => [
            ec.resource.expand("${orderId} ships from the facility chosen", "", {orderId: p.orderId})
        ]),
    checkAddress: p =>
        act(S + "check#SalesOrderAddress", {orderId: p.orderId}, out => [
            [
                L("Ship-to") + ": " + out.trustText,
                out.validateMessage,
                out.correction &&
                    L("the carrier suggests") +
                        " " +
                        out.correction.text +
                        "; " +
                        L("the order keeps its address until you confirm it")
            ]
                .filter(Boolean)
                .join(" · "),
            ["CmtlValid", "CmtlVerified"].includes(out.trustLevelEnumId) && !out.correction ? "success" : "warning"
        ]),
    confirmAddress: p =>
        act(
            S + "confirm#SalesOrderAddress",
            {orderId: p.orderId, orderPartSeqId: p.orderPartSeqId, contactMechId: p.contactMechId},
            out => [
                L("The order ships to the corrected address") +
                    (out.shipmentIds.length ? "; " + L("so does shipment") + " " + out.shipmentIds.join(", ") : "")
            ]
        ),
    deleteLine: p =>
        act(S + "delete#SalesOrderLine", Object.assign({orderItemSeqId: p.orderItemSeqId}, revised(p)), () => [L("Line removed")]),
    closeLine: p =>
        run(p, S + "close#SalesOrderLine", {orderItemSeqId: p.orderItemSeqId}, "What was left of the line is cancelled"),
    addPromoCode: p => run(p, S + "add#SalesOrderPromoCode", {promoCode: p.promoCode || ""}, "Promotion code added"),
    removePromoCode: p => run(p, S + "remove#SalesOrderPromoCode", {promoCodeId: p.promoCodeId}, "Promotion code removed")
}
// A save of the order page, by its name; p is the transition's context. An app without an order page has none.
function save(name, p) {
    if (!Object.hasOwn(saves, name)) throw new Error("Unknown save of the order page " + name)
    if (!appOf(p.appRoot)) return refuse({message: L("This is not available")})
    return saves[name](p)
}

// The products of an app's own choice (get#Choices), those of the seller the dialog names, which that choice checks as it does for its
// own screens; the order itself is not read here.
function products(p) {
    const choices = appOf(p.appRoot)?.choices
    if (!choices) return []
    const found = lib.call(choices, {
        appRoot: p.appRoot,
        choice: "products",
        term: p.term || null,
        selected: p.selected || null,
        organizationPartyId: p.organizationPartyId || null
    })
    return found.options || []
}

;({open, save, products, pastedLines, attempt})
