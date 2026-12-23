// The dialogs of the sales order page (the screens in Shared/OrderDetail): what each shows and chooses from (open, the service
// get#OrderDialog) and its save (save, called by the transitions of the dialogs and of the page).
//
// - What may be changed, and why not, is the record's can (OrderPages.js recordOf); Mantle's services decide again at the save, under
//   the order's revision as the dialog read it. An app without an order page saves nothing.
// - Every edit moves the revision, so a dialog opened before someone else's is refused as stale. A dialog also posts back its values
//   as it read them (asRead), and only what the user changed is sent, so a field that may no longer change does not stop the rest.
// - A refusal is an error in words for the reader, and the client keeps the dialog open with what was typed. A save that did what it
//   could and has more to say (a declined card, a proposal that waits) is not an error: the dialog closes and the page says it.
// - A payment is saved and committed before anything is sent to its gateway, each in a transaction of its own (savePayment).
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
// as many as the record reads (SalesQuotes.js history)
const recordedHistory = 50
const usualPriority = 5

// ===== what a dialog shows =====
const dayValue = date => (date ? ec.l10n.format(date, "yyyy-MM-dd") : "")
const flagValue = value => (value ? "Y" : "N")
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
        line.listText && L("list") + " " + line.listText,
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
        const part = record.parts[0]
        const line = part?.lines[0]
        if (!line) return {available: false}
        const quantityRefused = refusedOf(line.can.edit)
        const values = Object.assign(baseValues(record), {
            orderItemSeqId: line.orderItemSeqId,
            quantity: line.quantity,
            unitAmount: line.unitAmount ?? "",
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
            partOptions: parts.length > 1 ? parts.map(part => optionOf(part.orderPartSeqId, partLabel(part))) : [],
            // a store's rules work the shipping charge out
            chargeShown: !record.order.productStoreId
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
        // The methods on file are a list, then the other ways to pay. A new card's choice belongs between the two, as Another address
        // does after the addresses.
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
            amount: payment ? payment.amount : order.unpaidAmount || "",
            comments: "",
            // one try of this dialog: pressed again, it answers the payment made and sends nothing more
            // a key is at most 40 characters, with the "-send" its authorization adds
            operationKey: "opay-" + ec.user.randomString(24)
        })
        return {
            refusedText,
            payment,
            values: formOf(values),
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
        const lines = record.parts.flatMap(part => part.lines).filter(line => line.kind === "product" || line.productId)
        const line = lines.find(row => row.orderItemSeqId === String(p.orderItemSeqId || "")) || null
        const part = partIn(record, p.orderPartSeqId || line?.orderPartSeqId)
        const options = refusedText
            ? {}
            : lib.call("mantle.order.OrderChangeServices.get#OrderChangeOptions", {
                  orderId: order.orderId,
                  orderPartSeqId: part?.orderPartSeqId || null
              })
        const asked = kinds.find(row => row.value === p.orderChangeKindEnumId) || kinds[0]
        const values = Object.assign(baseValues(record), {
            orderChangeKindEnumId: asked?.value || "",
            orderItemSeqId: line?.orderItemSeqId || "",
            orderPartSeqId: part?.orderPartSeqId || "",
            quantity: line ? line.quantity : "",
            proposedUnitAmount: line?.unitAmount ?? "",
            requiredByDate: dayValue(line?.requiredByDate),
            productId: "",
            addressContactMechId: "",
            shipmentMethodEnumId: part?.shipmentMethodEnumId || "",
            carrierPartyId: part?.carrierPartyId || "",
            reason: "",
            customerConsentRef: "",
            operationKey: "order-change-" + ec.user.randomString(24)
        })
        return {
            refusedText,
            line,
            values,
            kindOptions: kinds.map(row => optionOf(row.value, row.label)),
            lineOptions: lines.map(row =>
                optionOf(row.orderItemSeqId, [row.orderItemSeqId, row.description, row.quantityText].filter(Boolean).join(" · "))
            ),
            partOptions: record.parts.length > 1 ? record.parts.map(row => optionOf(row.orderPartSeqId, partLabel(row))) : [],
            addressOptions: Array.from(options.addressOptions || []),
            methodOptions: Array.from(options.methodOptions || []),
            carrierOptions: Array.from(options.carrierOptions || []),
            // the kinds that go through at once for this user, and those that wait
            oneStepKinds: kinds.filter(row => row.oneStep).map(row => row.value),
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
const editSignatures = (options, part) =>
    withPresent(Array.from(options.signatureOptions || []), part.signatureRequiredEnumId, part.signatureText)
// What a dialog shows: available false for an order, a line or a payment that is not there for the user, and for an app without an
// order page, all alike; refusedText why nothing can be saved in it now.
function open(p) {
    const unavailable = {available: false, unavailableText: L("This is not available")}
    const reader = Object.hasOwn(readers, String(p.dialog)) ? readers[p.dialog] : null
    if (!reader) throw new Error("Unknown order dialog " + p.dialog)
    if (p.dialog === "Line" && blank(p.orderItemSeqId)) return unavailable
    const record = recordOf(p.appRoot, p.orderId, p.dialog === "Line" ? p.orderItemSeqId : null)
    if (!record.orderFound) return unavailable
    const found = Object.assign({available: true, order: record.order}, reader(p, record))
    return found.available ? found : unavailable
}

// ===== saves =====
// Words for the refusals whose own would not tell this reader what to do; the others are Mantle's own sentences.
const staleText =
    "Not saved: someone changed this order while this was open. What you entered is still here; close this and open it again to see the order as it is now"
const wordsOf = {
    REVISION_CHANGED: staleText,
    REVISION_REQUIRED: staleText,
    STALE_ORDER: staleText,
    PERMISSION_DENIED: "You may not do this",
    CAPTURE_DENIED: "This payment's gateway takes the money at once, which Accounting does",
    CONSENT_REQUIRED: "Enter how the customer agreed"
}
// Calls a save in a transaction of its own: {out}, or {code, message} of its refusal in the reader's words. A fault, and a sign-in or
// an authorization the server asks for, stay the errors they are.
function attempt(service, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call() || {}
        if (!ec.message.hasError()) return {out}
        const said = ec.message.getErrorsString().replace(/^(?:Error: )+/, "")
        const code = /^([A-Z][A-Z0-9_]+): /.exec(said)?.[1] || ""
        const errorClass = ec.message.errorClass()
        if (errorClass === "fault") return {code: "FAULT", message: said, errorClass}
        const words = Object.hasOwn(wordsOf, code) ? L(wordsOf[code]) : said.slice(code ? code.length + 2 : 0)
        return {code: code || "REFUSED", message: words, errorClass}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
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
// One call of an order service: its answer after saying what was saved and what became of the order's status, or null, refused.
function run(p, service, parameters, saidText) {
    const before = statusOf(p.orderId)
    const {out, ...refused} = attempt(service, Object.assign({orderId: p.orderId, orderRevision: p.orderRevision}, parameters))
    if (!out) return refuse(refused)
    say(L(saidText))
    if (out.statusId && before && out.statusId !== before && movedTexts[out.statusId]) say(L(movedTexts[out.statusId]), "warning")
    return out
}
const sameValue = (a, b) =>
    text(a) === text(b) ||
    (/^-?\d+(\.\d+)?$/.test(text(a)) && /^-?\d+(\.\d+)?$/.test(text(b)) && toDecimal(a).compare(toDecimal(b)) === 0)
// The fields a dialog posted that differ from the values it was opened with: those the user changed.
function changedIn(p, names) {
    let read = {}
    try {
        read = JSON.parse(text(p.asRead) || "{}")
    } catch (error) {
        read = {}
    }
    return Object.fromEntries(
        names.filter(name => p[name] !== undefined && !sameValue(p[name], read[name])).map(name => [name, text(p[name])])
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
// "product, quantity" on each line of a pasted list, also split by a tab, a semicolon or the last space; a quantity left out is 1.
function pastedLines(pasted) {
    return text(pasted)
        .split(/\r?\n/)
        .map(row => row.trim())
        .filter(Boolean)
        .map(row => {
            const [, product, quantity] = /^(.*?)(?:\s*[,;\t]\s*|\s+)(\d[\d.]*)$/.exec(row) || [null, row, "1"]
            return {productId: product.trim(), quantity}
        })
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
const stampOf = paymentId => lib.one("mantle.account.payment.Payment", {paymentId: String(paymentId)})?.lastUpdatedStamp
function authorizePayment(p) {
    const {out, ...refused} = attempt(S + "authorize#SalesOrderPayment", {
        orderId: p.orderId,
        orderRevision: p.orderRevision,
        paymentId: p.paymentId,
        lastUpdated: p.lastUpdated,
        operationKey: p.operationKey || null
    })
    if (!out) return refuse(refused)
    const answer = answered(p.paymentId, out)
    say(answer.text, answer.type)
    return out
}
// Save, and with authorize Save and authorize: the payment first, in a transaction that ends before the gateway is asked, so whatever
// the gateway does, or its adapter, the payment stays. What went wrong with it then is said, never an error: the save is done, and an
// error would leave the dialog open to make a second one. The same dialog posted again finds the same payment and the same answer.
function savePayment(p) {
    const other = text(p.payBy) === otherWay
    const {paymentMethodId, paymentInstrumentEnumId} = payFields(other ? p.payInstrument : p.payBy)
    if (other && !paymentInstrumentEnumId) return refuse({message: L("Choose how it is paid")})
    let out
    if (blank(p.paymentId)) {
        out = run(
            p,
            S + "add#SalesOrderPayment",
            {
                orderPartSeqId: p.orderPartSeqId || null,
                paymentMethodId,
                paymentInstrumentEnumId,
                amount: blank(p.amount) ? null : p.amount,
                comments: p.comments || null,
                operationKey: p.operationKey || null
            },
            "Payment saved"
        )
    } else {
        const changed = changedIn(p, ["payBy", "amount"].concat(other ? "payInstrument" : []))
        const values = {paymentId: p.paymentId, lastUpdated: p.lastUpdated}
        if (changed.payBy || changed.payInstrument)
            Object.assign(values, {
                paymentMethodId: paymentMethodId || "",
                paymentInstrumentEnumId: paymentInstrumentEnumId || ""
            })
        if (changed.amount) values.amount = p.amount
        out = Object.keys(changed).length
            ? run(p, S + "update#SalesOrderPayment", values, "Payment saved")
            : {paymentId: p.paymentId, orderRevision: p.orderRevision, unchanged: true}
        if (out?.unchanged && !p.authorize) return nothingChanged()
    }
    if (!out || !p.authorize) return out
    const sent = attempt(S + "authorize#SalesOrderPayment", {
        orderId: p.orderId,
        orderRevision: out.orderRevision,
        paymentId: out.paymentId,
        lastUpdated: out.unchanged ? p.lastUpdated : stampOf(out.paymentId),
        operationKey: blank(p.operationKey) ? null : p.operationKey + "-send"
    })
    const at = said => L("Payment") + " " + out.paymentId + " " + L(said)
    const unknown = sent.code === "GATEWAY_OUTCOME_UNKNOWN"
    const answer = sent.out
        ? answered(out.paymentId, sent.out)
        : unknown
          ? {
                text: at("was sent to its gateway and the answer is not known; nothing more is sent until the gateway is asked"),
                type: "warning"
            }
          : {text: at("was not authorized") + ": " + sent.message, type: "warning"}
    say(answer.text, answer.type)
    return out
}
function proposeChange(p) {
    const kind = text(p.orderChangeKindEnumId)
    const record = recordOf(p.appRoot, p.orderId)
    const found = record.can?.proposeChange.kinds.find(row => row.value === kind)
    const isNewLine = kind === "OckQuantity" && blank(p.orderItemSeqId)
    const lineKinds = ["OckCancel", "OckPrice", "OckQuantity", "OckShipDate"]
    const line = {
        orderItemSeqId: p.orderItemSeqId || null,
        productId: isNewLine ? p.productId || null : null,
        quantity: ["OckCancel", "OckQuantity"].includes(kind) ? p.quantity || null : null,
        proposedUnitAmount: kind === "OckPrice" ? (p.proposedUnitAmount ?? null) : null,
        requiredByDate: kind === "OckShipDate" ? p.requiredByDate || null : null
    }
    const {out, ...refused} = attempt("mantle.order.OrderChangeServices.propose#OrderChange", {
        orderId: p.orderId,
        orderChangeKindEnumId: kind || null,
        expectedOrderRevision: p.orderRevision,
        // applied at once for who may, as the dialog said it would be
        applyNow: !!found?.oneStep,
        reason: p.reason || null,
        cancellationReason: kind === "OckCancel" ? p.reason || null : null,
        customerConsentRef: p.customerConsentRef || null,
        orderPartSeqId: lineKinds.includes(kind) ? null : p.orderPartSeqId || null,
        addressContactMechId: kind === "OckAddress" ? p.addressContactMechId || null : null,
        shipmentMethodEnumId: kind === "OckShipMethod" ? p.shipmentMethodEnumId || null : null,
        carrierPartyId: kind === "OckCarrier" ? p.carrierPartyId || null : null,
        lines: lineKinds.includes(kind) && (line.orderItemSeqId || line.productId) ? [line] : [],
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

const saves = {
    order(p) {
        const changed = changedIn(p, ["orderName", "otherPartyOrderId", "settlementTermId"])
        if (!Object.keys(changed).length) return nothingChanged()
        return run(p, S + "update#SalesOrder", Object.assign({orderPartSeqId: p.orderPartSeqId || null}, changed), "Order saved")
    },
    delivery(p) {
        const changed = changedIn(p, deliveryFields)
        if (changed.postalContactMechId === newAddress) {
            delete changed.postalContactMechId
            changed.address = Object.fromEntries(addressFields.filter(name => !blank(p[name])).map(name => [name, text(p[name])]))
            if (blank(changed.address.address1) || blank(changed.address.city))
                return refuse({message: L("Give the address and city")})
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
        if (yes(p.useCalculatedPrice)) {
            delete changed.unitAmount
            changed.useCalculatedPrice = "Y"
        } else if (changed.unitAmount) changed.overrideReason = p.overrideReason || null
        else if (changed.unitAmount === "") return refuse({message: L("Enter a price, or take the customer's price")})
        if (!Object.keys(changed).length) return nothingChanged()
        return run(p, S + "store#SalesOrderLine", Object.assign({orderItemSeqId: p.orderItemSeqId}, changed), "Line saved")
    },
    lines(p) {
        const entered = entryRows
            .map(row => ({productId: text(p["productId" + row]), quantity: text(p["quantity" + row]) || "1"}))
            .concat(pastedLines(p.pasted))
            .filter(row => row.productId)
            .map(row => ({productId: productIdOf(row.productId), quantity: row.quantity}))
        return run(
            p,
            S + "add#SalesOrderLines",
            {orderPartSeqId: p.orderPartSeqId || null, lines: entered},
            entered.length === 1 ? "Line added" : "Lines added"
        )
    },
    charge: p =>
        run(
            p,
            S + "store#SalesOrderLine",
            {
                orderPartSeqId: p.orderPartSeqId || null,
                itemTypeEnumId: "ItemShipping",
                quantity: 1,
                unitAmount: p.unitAmount || null,
                overrideReason: L("Shipping charge"),
                itemDescription: p.itemDescription || null
            },
            "Shipping charge added"
        ),
    payment: savePayment,
    proposeChange,
    authorize: authorizePayment,
    cancelOrder: p =>
        blank(p.reason)
            ? refuse({message: L("Give the reason the order is cancelled")})
            : run(p, S + "cancel#SalesOrder", {reason: p.reason}, "Order cancelled"),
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

// The products of an app's own choice (get#Choices), those of the order's seller first asked for where the app takes one.
function products(p) {
    const choices = appOf(p.appRoot)?.choices
    if (!choices) return []
    const seller = blank(p.orderId) ? null : lib.one("mantle.order.OrderPart", {orderId: String(p.orderId), orderPartSeqId: "01"})
    const found = lib.call(choices, {
        appRoot: p.appRoot,
        choice: "products",
        term: p.term || null,
        selected: p.selected || null,
        organizationPartyId: seller?.vendorPartyId || null
    })
    return found.options || []
}

;({open, save, products, pastedLines})
