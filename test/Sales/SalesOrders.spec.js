// Sales' order screens (impl-sales P11; design-sales §6 Orders and OrderDetail's sales-order context): a rep's direct order placed
// for Wingtip waits for approval (Retail approves as built: ORDER_APPROVE, its net-terms order never auto-approved); OrderDetail's
// one qvt render as the sales approver shows it in the order context (the header with Approve, the approval box, the lines, the
// fulfillment and the conversation and files), and Orders' one html render as the approver lists it under Awaiting approval with the
// customer's reference; follow-up 5: the order ships from Retail's default facility. The rules are Mantle's SalesOrderApproval and StorelessOrderConfirmation. Demo data: Retail East's Wingtip Traders.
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
    "OrderDetail shows a placed direct order in the order context with Approve for the approver; Awaiting approval lists it",
    {
        when() {
            return {
                detail: asUser(users.approver, () => page("Orders/OrderDetail", {orderId})),
                awaiting: asUser(users.approver, () => page("Orders/Orders", {list: "awaiting"}, "html"))
            }
        },
        then({detail, awaiting}) {
            detail.errors.length == 0
            detail.output.includes("Order " + orderId)
            detail.output.includes("Wingtip direct shelving")
            detail.output.includes("PO WT-PO-2211")
            detail.output.includes("Approve")
            detail.output.includes("Approval")
            detail.output.includes("Demo Product One-One")
            detail.output.includes("Nothing shipped yet")
            detail.output.includes("SalesOrderChatter")
            detail.output.includes("SalesOrderFiles")
            // View map of the ship-to (design-crosscut §3.32): Mantle's transactionAddress adapter
            detail.output.includes("View map")
            // follow-up 5: the part ships from Retail's default facility
            detail.output.includes("Ships from") && detail.output.includes("Biziwork Retail Warehouse")
            // an approver sees the order to decide it, not to change it: no line editing or copy
            !detail.output.includes("Copy as a new order")
            !detail.output.includes("Change ships from")
            !detail.output.includes("Propose")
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
        approver.includes("PERMISSION_DENIED")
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
        const post = user =>
            asUser(user, () =>
                page("Orders/OrderDetail/salesConfirmAddress", {orderId, contactMechId: corrected}).errors.join(" | ")
            )
        try {
            const approver = post(users.approver)
            const unchanged = partOf().postalContactMechId
            const rep = post(users.rep)
            return {before, corrected, approver, unchanged, rep, after: partOf().postalContactMechId}
        } finally {
            // The order keeps its corrected address. Later quotes for Wingtip must still use its demo ship-to.
            lib.system(() => call("delete#mantle.party.contact.PartyContactMech", {partyContactMechId}))
        }
    },
    then(r) {
        r.approver.includes("not authorized for AT_SERVICE [mantle.order.SalesOrderServices.confirm#SalesOrderAddress]")
        r.unchanged == r.before
        r.rep == ""
        r.after == r.corrected
    }
})
