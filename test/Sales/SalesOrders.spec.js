// Sales' order screens (impl-sales P11; design-sales §6 Orders and OrderDetail's sales-order context): a rep's direct order placed
// for Wingtip waits for approval (Retail approves as built: ORDER_APPROVE, its net-terms order never auto-approved); OrderDetail's
// one qvt render as the sales approver shows it on the order page (the header with Approve and what it confirms, the lines, the
// delivery and the conversation and files), and Orders' one html render as the approver lists it under Awaiting approval with the
// customer's reference; follow-up 5: the order ships from Retail's default facility; the rep edits the placed order and the approver
// may not. The rules are Mantle's SalesOrderApproval, SalesOrderEdits and StorelessOrderConfirmation. Demo data: Retail East's Wingtip Traders.
// Run: ./moq test mr-boss --spec SalesOrders
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, invoke, page} = lib
const O = "mantle.order.SalesOrderServices."
const capture = ec.factory.getTool("MailCapture")
let orderId

spec({
    setupSpec() {
        capture.enable()
        const revisionOf = id =>
            Number(ec.entity.find("mantle.order.OrderHeader").condition("orderId", id).disableAuthz().one().orderRevision)
        // the rep's own calls, as Sales' screens would make them (the services check the rep's permissions and scope themselves)
        orderId = asUser(users.rep, () =>
            lib.system(() => {
                const id = invoke(O + "create#SalesOrder", {
                    organizationPartyId: ids.organizationId,
                    customerPartyId: ids.accounts.wingtip,
                    contactPartyId: ids.contacts.dana,
                    orderName: "Wingtip direct shelving",
                    otherPartyOrderId: "WT-PO-2211"
                }).orderId
                invoke(O + "store#SalesOrderLine", {
                    orderId: id,
                    orderRevision: revisionOf(id),
                    productId: "DEMO_1_1",
                    quantity: 3
                })
                invoke(O + "place#SalesOrder", {orderId: id, orderRevision: revisionOf(id)})
                return id
            })
        )
    },
    cleanupSpec() {
        capture.reset()
    }
})

feature(
    "OrderDetail shows a placed direct order on the order page with Approve for the approver; Awaiting approval lists it",
    {
        when() {
            return {
                // names the page sets itself come in the address too: they are not taken from there
                detail: asUser(users.approver, () => page("Orders/OrderDetail", {orderId, salesQuote: "x", dropShipOut: "x"})),
                awaiting: asUser(users.approver, () => page("Orders/Orders", {list: "awaiting"}, "html"))
            }
        },
        then({detail, awaiting}) {
            detail.errors.length == 0
            detail.output.includes("Order " + orderId)
            !detail.output.includes("Error rendering")
            detail.output.includes("Wingtip direct shelving")
            detail.output.includes("WT-PO-2211")
            // what the approver confirms, with the rules and the warnings of the order
            detail.output.includes("SalesOrderApproveForm") && detail.output.includes("Approved as it is now, for ")
            detail.output.includes("Demo Product One-One")
            detail.output.includes("Not shipped")
            detail.output.includes("OrderChatter")
            // View map of the ship-to (design-crosscut §3.32): Mantle's transactionAddress adapter
            detail.output.includes("View map")
            // follow-up 5: the part ships from Retail's default facility
            detail.output.includes("Ships from") && detail.output.includes("Biziwork Retail Warehouse")
            // an approver sees the order to decide it, not to change it: no line editing or copy
            !detail.output.includes("Copy as a new order")
            !detail.output.includes("Change ships from")
            !detail.output.includes("Propose") && !detail.output.includes("Add lines") && !detail.output.includes("SalesOrderEdit")
            // Big-Reviews1 E:C1-9: the ship-to in the overview, its check for one who may change the order only
            detail.output.includes("Ship to")
            !detail.output.includes("Check address")
            awaiting.errors.length == 0
            awaiting.output.includes("Wingtip direct shelving")
            awaiting.output.includes("Awaiting approval")
            awaiting.output.includes("Pre-approval warnings tell the person approving")
            awaiting.output.includes("WT-PO-2211")
        }
    }
)

feature("each saved list's count is of the rows it has, for who sees some of the orders; a rep holds and releases several, an unknown list is the first", {
    when() {
        const F = "mantle.sales.SalesWorkspaceServices.find#SalesOrders"
        const counted = (username, more = {}) =>
            asUser(username, () =>
                lib.system(() => {
                    const {counts} = invoke(F, {withCounts: true, pageSize: 5, ...more})
                    const rows = list => Array.from(invoke(F, {list, pageSize: 1000, ...more}).orderList).length
                    return Object.entries(counts)
                        .filter(([list, count]) => count !== rows(list))
                        .map(([list, count]) => [list, count, rows(list)].join(" "))
                        .concat(counts.recent > 0 ? [] : "nothing")
                })
            )
        const wrong = [counted(users.rep), counted(users.approver), counted(users.rep, {text: "Wingtip"})].flat().join(", ")
        const holdsOf = () =>
            Array.from(ec.entity.find("mantle.order.OrderHoldReason").condition({orderId}).disableAuthz().list()).filter(
                row => !row.releasedDate
            ).length
        const batch = (username, name) =>
            asUser(username, () => page("Orders/Orders/applyOrderBatch", {batch: name, selectedKeys: [orderId], reason: "Spec"}))
        const refused = batch(users.reader, "hold")
        const notHeld = holdsOf()
        // an order changed since the list was shown is refused
        const stale = asUser(users.approver, () =>
            page("Orders/Orders/applyOrderBatch", {
                ...{batch: "hold", selectedKeys: [orderId], reason: "Spec"},
                orderRevisionsText: JSON.stringify({[orderId]: 1})
            })
        )
        const kept = holdsOf()
        batch(users.approver, "hold")
        const held = holdsOf()
        batch(users.approver, "release")
        const seen = asUser(users.approver, () => page("Orders/Orders", {list: "nonsense"}, "csv"))
        // what is packed has not shipped, in the list and in the order
        const shipped = asUser(users.manager, () =>
            lib.system(() =>
                ["BOSS_CS_SO_PACKED", "BOSS_CS_SO_DELIVERED"].flatMap(id => [
                    invoke(F, {text: id}).orderList[0].shippedText,
                    Array.from(invoke("mantle.order.SalesOrderServices.get#SalesOrder", {orderId: id}).lines)[0].shippedText
                ])
            )
        )
        return {
            shipped,
            ...{wrong, notHeld, held, kept, released: holdsOf(), said: refused.errors.concat(refused.said).join("|")},
            offers: [users.reader, users.rep, users.manager, users.approver, users.change].map(username => {
                const {canHold, canRelease} = asUser(username, () => lib.system(() => invoke(F, {pageSize: 1})))
                return [canHold ? "hold" : "", canRelease ? "release" : ""].join(" ").trim() || "none"
            }),
            ...{stale: stale.said.join(" "), unknown: [seen.errors.length, seen.output.includes(orderId)].join(" ")}
        }
    },
    then({shipped, offers, wrong, notHeld, held, kept, released, said, stale, unknown}) {
        kept == 0 && stale.includes("Not done")
        unknown == "0 true"
        shipped[0] == "0 / 2" && shipped[1] == "" && shipped[2] == "3 / 3" && shipped[3] != ""
        wrong == ""
        notHeld == 0 && said == "You may not hold orders"
        offers == ["none", "none", "none", "hold release", "hold release"]
        held == 1 && released == 0
    }
})

// Copy as a new order by the rep, whose reads are limited to the orders assigned to them or their team: the copy is theirs, whole.
// It and a new order sent twice, as a browser that lost the answer sends them, make one.
feature("a rep copies an order of theirs as a new one, and it or a new order sent twice makes one", {
    when() {
        const twice = (path, parameters) =>
            [1, 2].map(() => asUser(users.rep, () => page(path, {...parameters, operationKey: "spec-" + parameters.orderName})))
        const [copied, copiedAgain] = twice("Orders/OrderDetail/salesCloneOrder", {orderId, orderName: "copy twice"})
        const made = twice("Orders/Orders/createSalesOrder", {
            orderName: "made twice",
            organizationPartyId: ids.organizationId,
            customerPartyId: ids.accounts.wingtip
        })
        const find = (entity, values) => Array.from(ec.entity.find(entity).condition(values).disableAuthz().list())
        const copies = find("mantle.order.OrderHeader", {parentOrderId: orderId})
        const [copy] = copies
        const madeIds = find("mantle.order.OrderHeader", {orderName: "made twice"}).map(row => row.orderId)
        const partsOf = id => find("mantle.order.OrderPart", {orderId: id})
        const linesOf = id =>
            find("mantle.order.OrderItem", {orderId: id, productId: "DEMO_1_1"}).map(
                line => line.quantity.toNumber() + " at " + line.unitAmount.toNumber()
            )
        const seen = asUser(users.rep, () => lib.system(() => invoke(O + "get#SalesOrder", {orderId: copy?.orderId || "NONE"})))
        return {
            errors: [copied, copiedAgain, ...made].flatMap(row => row.errors),
            copies: copies.length,
            said: [copied, copiedAgain].map(row => row.said.join(" | ").replace(copy?.orderId, "COPY").replace(orderId, "BASE")),
            madeIds,
            madeSaid: made.map(row => row.said.join(" | ")),
            status: copy?.statusId,
            parts: copy ? partsOf(copy.orderId).length : 0,
            total: copy ? partsOf(copy.orderId)[0].partTotal.toNumber() : 0,
            lines: copy ? linesOf(copy.orderId) : [],
            baseLines: linesOf(orderId),
            found: seen.orderFound
        }
    },
    then(r) {
        r.errors == []
        r.copies == 1
        r.said == Array(2).fill("Order COPY copied from BASE")
        r.madeIds.length == 1
        r.madeSaid == Array(2).fill("Order " + r.madeIds[0] + " created")
        r.status == "OrderOpen"
        r.parts == 1
        r.total > 0
        r.lines.length == 1 && r.lines == r.baseLines
        r.found == true
    }
})

// The rep's direct edits of the placed order and its record, with artifact authorization on, so by the Sales groups' own grants; the
// approver, who sees the order only to decide it, is refused the same edit. The rules are Mantle's SalesOrderEdits.
feature("the rep edits the placed order's part and lines; the approver reads the order record and may not", {
    when() {
        const revision = () =>
            Number(ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).disableAuthz().one().orderRevision)
        const update = {shippingInstructions: "Ring at the dock", orderPartSeqId: "01"}
        const edit = (user, service, parameters) =>
            asUser(user, () => lib.refusal(O + service, Object.assign({orderId, orderRevision: revision()}, parameters)))
        const record = user =>
            asUser(user, () => lib.system(() => invoke("mantle.order.OrderRecordServices.get#OrderRecord", {orderId})))
        const refused = edit(users.approver, "update#SalesOrderPart", update)
        const updated = edit(users.rep, "update#SalesOrderPart", update)
        const added = edit(users.rep, "add#SalesOrderLines", {lines: [{productId: "DEMO_1_1", quantity: 1}]})
        const lines = record(users.rep).parts[0].lines
        const closed = edit(users.rep, "close#SalesOrderLine", {orderItemSeqId: lines[1].orderItemSeqId})
        // the page and the copy to print (OrderPages.js), as Sales' screens call them
        const S = "ironstone.shared.OrderPageServices."
        const open = (user, service, parameters = {}) =>
            asUser(user, () => lib.system(() => invoke(S + service, Object.assign({orderId, appRoot: "Sales"}, parameters))))
        const printed = open(users.rep, "get#OrderPrint")
        const opened = (user, id = orderId) => asUser(user, () => page("Orders/OrderDetail/salesPrintOrder", {orderId: id}, "html"))
        // the confirmation, by who may approve or confirm orders: the rep is refused before anything is sent
        const resend = user =>
            asUser(user, () =>
                page(
                    "Orders/OrderDetail/resendConfirmation",
                    {orderId, toAddress: "nobody@example.com", operationKey: "spec-resend-" + user},
                    "html"
                )
            ).errors.join(" | ")
        return {
            refused,
            updated,
            added,
            closed,
            rep: record(users.rep),
            approver: record(users.approver),
            pages: {
                rep: open(users.rep, "get#OrderPage"),
                approver: open(users.approver, "get#OrderPage"),
                reader: open(users.reader, "get#OrderPage"),
                // rep2 has neither the account nor the order
                hidden: open(users.rep2, "get#OrderPage"),
                missing: open(users.rep2, "get#OrderPage", {orderId: "BOSS_SAL_NONE"}),
                line: open(users.rep, "get#OrderRecord", {orderItemSeqId: lines[1].orderItemSeqId})
            },
            opened: {rep: opened(users.rep), other: opened(users.rep2), missing: opened(users.rep2, "BOSS_SAL_NONE")},
            resend: {rep: resend(users.rep), approver: resend(users.approver)},
            printed: {fileName: printed.fileName, start: String.fromCharCode(...Array.from(printed.pdfBytes).slice(0, 4))}
        }
    },
    then(r) {
        r.refused.includes("PERMISSION_DENIED") || r.refused.includes("not authorized")
        r.updated == ""
        r.added == ""
        r.closed == ""
        r.rep.can.edit.allowed == true
        r.rep.can.clone.allowed == true
        r.rep.parts[0].shippingInstructions == "Ring at the dock"
        r.rep.parts[0].lines.length == 2
        r.rep.parts[0].lines[1].cancelledText == "1"
        r.rep.history.some(row => row.fieldName == "quantity")
        r.approver.can.edit.allowed == false
        r.approver.can.approve.allowed == true
        r.approver.parts[0].facilityName == "Biziwork Retail Warehouse"
        r.pages.rep.primary == "edit"
        r.pages.rep.can.changeFacility.shown == true && r.pages.rep.can.changeFacility.reason.includes("reserved")
        r.pages.rep.can.newCase.shown == false
        r.pages.rep.can.return.shown == false
        r.pages.rep.can.recurring.shown == false
        r.pages.rep.order.customerUrl.startsWith("/qapps/Sales/Accounts/Customer360?customerPartyId=")
        r.pages.rep.facts.some(row => row.key == "reference" && row.text == "WT-PO-2211")
        r.pages.approver.primary == "approve"
        r.pages.approver.can.edit.allowed == false
        r.pages.reader.orderFound == false || r.pages.reader.primary == ""
        r.pages.hidden.orderFound == false
        JSON.stringify(r.pages.hidden) == JSON.stringify(r.pages.missing)
        r.pages.line.parts[0].lines.length == 1
        r.printed.start == "%PDF"
        r.printed.fileName.includes(orderId)
        r.opened.rep.status == 200 && r.opened.rep.errors.length == 0
        r.opened.other.errors.length > 0
        r.opened.other.errors.join().replaceAll(orderId, "") == r.opened.missing.errors.join().replaceAll("BOSS_SAL_NONE", "")
        r.resend.rep == "You may not do this"
        r.resend.approver.includes("nobody@example.com")
    }
})

// Big-Reviews1 E:C1-9: the rep checks the placed order's ship-to with Retail's carrier gateway (the test carrier) from
// OrderDetail; the approver, who sees the order only to decide it, is refused the same request by Mantle's
// check#SalesOrderAddress. Its rules are Mantle's SalesOrderAddress.
feature("the rep checks the order's ship-to with the seller's carrier gateway; the approver is refused", {
    when() {
        const post = user => asUser(user, () => page("Orders/OrderDetail/salesCheckAddress", {orderId}).errors.join(" | "))
        const rep = post(users.rep)
        const approver = post(users.approver)
        const shipTo = asUser(users.rep, () => lib.system(() => invoke(O + "get#SalesOrder", {orderId}).order.shipTo))
        return {rep, approver, shipTo}
    },
    then({rep, approver, shipTo}) {
        rep == ""
        approver == "You may not do this"
        shipTo.trustLevelEnumId == "CmtlValid"
    }
})

// Big-Reviews1 E:C1-9: a carrier's correction (written here as a gateway's validate writes one: the customer's address
// replacing the ship-to; the test carrier corrects nothing) waits for a person: the approver is refused its confirmation,
// and the rep's confirmation puts it on the order. Its rules, the shipment's included, are Mantle's SalesOrderAddress.
feature("the rep confirms the carrier's correction of the ship-to; the approver may not", {
    when() {
        const partOf = () =>
            lib.system(() =>
                ec.entity.find("mantle.order.OrderPart").condition({orderId, orderPartSeqId: "01"}).useCache(false).one()
            )
        const before = partOf().postalContactMechId
        const {corrected, partyContactMechId} = lib.system(() => {
            const mech = ec.entity.makeValue("mantle.party.contact.ContactMech")
            mech.setFields({contactMechTypeEnumId: "CmtPostalAddress", replacesContactMechId: before}, true, null, null)
            mech.setSequencedIdPrimary()
            mech.create()
            const id = mech.contactMechId
            ec.service
                .sync()
                .name("create#mantle.party.contact.PostalAddress")
                .parameters({
                    contactMechId: id,
                    address1: "9 Corrected Way",
                    city: "Springfield",
                    postalCode: "11111",
                    countryGeoId: "USA"
                })
                .call()
            const link = call("create#mantle.party.contact.PartyContactMech", {
                partyId: ids.accounts.wingtip,
                contactMechId: id,
                contactMechPurposeId: "PostalShippingDest",
                fromDate: ec.user.nowTimestamp
            })
            return {corrected: id, partyContactMechId: link.partyContactMechId}
        })
        // the page of the order as if it were approved: the correction with why it takes a proposed change; and completed
        const statusOf = statusId =>
            lib.system(() => {
                for (const entity of ["mantle.order.OrderHeader", "mantle.order.OrderPart"])
                    ec.entity.find(entity).condition({orderId}).updateAll({statusId})
            })
        const [shown, completed] = ["OrderApproved", "OrderCompleted"].map(statusId => {
            statusOf(statusId)
            return asUser(users.rep, () =>
                lib.system(() => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Sales"}))
            )
        })
        statusOf("OrderPlaced")
        const post = user =>
            asUser(user, () =>
                page("Orders/OrderDetail/salesConfirmAddress", {orderId, contactMechId: corrected}).errors.join(" | ")
            )
        try {
            const approver = post(users.approver)
            const unchanged = partOf().postalContactMechId
            const rep = post(users.rep)
            return {
                before,
                corrected,
                approver,
                unchanged,
                rep,
                after: partOf().postalContactMechId,
                alert: shown.alerts.find(row => row.key == "address"),
                proposes: [shown, completed].map(row => [row.can.proposeChange.allowed, row.primary, row.second])
            }
        } finally {
            // The order keeps its corrected address. Later quotes for Wingtip must still use its demo ship-to.
            lib.system(() => call("delete#mantle.party.contact.PartyContactMech", {partyContactMechId}))
        }
    },
    then(r) {
        r.approver.includes("not authorized for AT_SERVICE [mantle.order.SalesOrderServices.confirm#SalesOrderAddress]")
        r.unchanged == r.before
        r.alert.text.includes("9 Corrected Way") && r.alert.action == null && r.alert.note.includes("propose a change")
        // an approved order is changed by a proposal, a completed one not at all
        r.proposes[0][0] == true && r.proposes[0].includes("proposeChange")
        r.proposes[1][0] == false && !r.proposes[1].includes("proposeChange")
        r.rep == ""
        r.after == r.corrected
    }
})
