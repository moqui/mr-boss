// Purchasing's purchase orders (impl-purchasing P3; design-purchasing §6): the PurchaseOrders list's views with ordered,
// received, billed and balance kept apart and amounts withheld from a reader (its one html render); OrderDetail's Purchasing
// context with the actions a buyer's draft offers (its one html render) and none for a reader; the bulk approval naming the
// order it refuses; Home's draft and unsent counts. The Mantle rules (the verbs, the approval gate, the hold, the send and
// the print) are mr-mantle's PurchaseOrders spec; the walk is the acceptance PurchasingOrdersWalk and the client
// PurchasingOrdersWalk. Run: ./moq test mr-boss --spec PurchasingOrders
const lib = ec.resource.script("component://mr-boss/test/Purchasing/PurchasingSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const P = "mantle.order.PurchaseServices.",
    O = "ironstone.purchasing.OrderServices."
const state = {}

// a placed purchase order of Retail's from Ziddleman (DEMO_1_1 at its supplier price), made by the buyer through the Mantle
// services (which the screens call; their own permission checks hold with artifact authorization off)
function placedOrder(name) {
    return asUser(
        users.buyer,
        () => {
            const orderId = invoke(P + "create#PurchaseOrder", {
                organizationPartyId: ids.organizationId,
                vendorPartyId: ids.sharedSupplierId,
                orderName: name
            }).orderId
            invoke(P + "store#PurchaseOrderItem", {orderId, productId: "DEMO_1_1", quantity: 2})
            invoke(P + "place#PurchaseOrder", {orderId})
            return orderId
        },
        false
    )
}

spec({
    setupSpec() {
        state.placedId = placedOrder("Spec placed order")
        state.secondId = placedOrder("Spec second order")
    }
})

feature("the list shows a view's orders with ordered, received, billed and balance apart; a reader sees amounts withheld", {
    when() {
        const find = user =>
            asUser(user, () => invoke(O + "find#PurchaseOrders", {appRoot: "Purchasing", view: "approval", text: "spec placed"}))
        const buyer = find(users.buyer)
        const reader = find(users.read)
        const drafts = asUser(users.buyer, () => invoke(O + "find#PurchaseOrders", {appRoot: "Purchasing", view: "draft"}))
        const requester = asUser(users.requester, () => refusal(O + "find#PurchaseOrders", {appRoot: "Purchasing"}))
        const render = asUser(users.buyer, () => page("Orders/PurchaseOrders", {view: "approval", text: "spec placed"}, "html"))
        const row = list => Array.from(list.orderRows || []).find(each => each.orderId === state.placedId) || {}
        return {buyerRow: row(buyer), readerRow: row(reader), drafts, requester, render}
    },
    then({buyerRow, readerRow, drafts, requester, render}) {
        buyerRow.statusId == "OrderPlaced"
        buyerRow.orderRevision >= 1
        buyerRow.supplierName.startsWith("Ziddleman")
        buyerRow.orderedText == "2"
        buyerRow.receivedText == "0"
        buyerRow.totalText.includes("18")
        buyerRow.billedText.includes("0")
        buyerRow.balanceText.includes("18")
        readerRow.totalText == "Withheld"
        readerRow.balanceText == "Withheld"
        drafts.orderRows.some(row => row.orderId == ids.orderId)
        !drafts.orderRows.some(row => row.orderId == state.placedId)
        requester.includes("PERMISSION_DENIED") || requester.includes("is not authorized")
        render.status == 200
        render.errors == []
        render.output.includes(state.placedId)
        render.output.includes("Spec placed order")
        render.output.includes("New purchase order")
        render.output.includes("Awaiting approval")
    }
})

feature("a fully billed order has no balance: each part billed counts as it was rounded, or as it was kept", {
    when() {
        const S = "mantle.order.OrderServices."
        const orderId = system(() => {
            const {orderId, orderPartSeqId} = invoke(S + "create#Order", {
                customerPartyId: ids.organizationId,
                vendorPartyId: ids.sharedSupplierId,
                currencyUomId: "USD"
            })
            const line = (quantity, unitAmount) =>
                invoke(S + "create#OrderItem", {
                    ...{orderId, orderPartSeqId, productId: "DEMO_1_1", itemTypeEnumId: "ItemInventory"},
                    ...{quantity, unitAmount}
                }).orderItemSeqId
            const billed = (orderItemSeqId, quantity, amount, partAmount = null) =>
                invoke("create#mantle.order.OrderItemBilling", {orderId, orderItemSeqId, quantity, amount, partAmount})
            for (const seqId of [line(3, 0.125), line(3, 0.125)]) billed(seqId, 3, 0.125)
            // a line billed in thirds, the second a cent more than its quantity at the price
            const thirds = line(1, 10)
            for (const [quantity, partAmount] of [[0.333333], [0.333334, 3.34], [0.333333]])
                billed(thirds, quantity, 10, partAmount)
            return orderId
        })
        return asUser(users.buyer, () => invoke(O + "find#PurchaseOrders", {appRoot: "Purchasing", text: orderId}).orderRows[0])
    },
    then({totalText, billedText, balanceText}) {
        totalText == "$10.76"
        billedText == "$10.76"
        balanceText == "$0.00"
    }
})

feature("each view's count is of the rows it has, within the rest of the find", {
    when() {
        const counted = more =>
            asUser(users.buyer, () => {
                const find = values => invoke(O + "find#PurchaseOrders", {appRoot: "Purchasing", ...more, ...values})
                const {counts} = find({withCounts: true, pageSize: 1})
                return Object.entries(counts)
                    .map(([view, count]) => [view, count, find({view, pageSize: 1000}).orderRows.length])
                    .filter(([, count, rows]) => count !== rows)
                    .concat(counts[""] > 0 ? [] : ["nothing"])
            })
        return {wrong: JSON.stringify([...counted({}), ...counted({text: "spec"})])}
    },
    then({wrong}) {
        wrong == "[]"
    }
})

feature("tax, discounts and charges of a purchase order are not ordered or received goods, in the list or on its page", {
    when() {
        const S = "mantle.order.OrderServices."
        const orderId = system(() => {
            const {orderId, orderPartSeqId} = invoke(S + "create#Order", {
                customerPartyId: ids.organizationId,
                vendorPartyId: ids.sharedSupplierId,
                currencyUomId: "USD"
            })
            const line = values => invoke(S + "create#OrderItem", {orderId, orderPartSeqId, ...values})
            const {orderItemSeqId} = line({itemTypeEnumId: "ItemInventory", productId: "DEMO_1_1", quantity: 3, unitAmount: 5})
            const others = {ItemSalesTax: 1.2, ItemDiscount: -2, ItemShipping: 9, ItemExpHosting: 4}
            for (const [itemTypeEnumId, unitAmount] of Object.entries(others))
                line({itemTypeEnumId, itemDescription: itemTypeEnumId, quantity: 1, unitAmount})
            invoke("mantle.product.AssetServices.receive#Asset", {
                ...{orderId, orderItemSeqId, productId: "DEMO_1_1", quantity: 3, facilityId: ids.facilityId},
                ...{ownerPartyId: ids.organizationId, acquireCost: 5, acquireCostUomId: "USD"}
            })
            return orderId
        })
        return asUser(users.buyer, () => {
            const [row] = invoke(O + "find#PurchaseOrders", {appRoot: "Purchasing", text: orderId}).orderRows
            const {itemRows, facts} = invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId}).purchaseOrder
            return {
                listed: [row.orderedText, row.receivedText].join("/"),
                lines: itemRows.map(item => item.receivedText || "-").join(" "),
                received: facts.find(fact => fact.label === "Received")?.text
            }
        })
    },
    then({listed, lines, received}) {
        listed == "3/3"
        lines == "3 - - - -"
        received == "All"
    }
})

// Big-Reviews1 (Easy-Wins A1-6): the list's export (its CSV, pageNoLimit) holds every matching order, not the page, with its
// amounts (a display, which CSV writes, where a label wrote nothing), and a reader's export withholds them as their list does
// (the list's one csv render)
feature("the list's CSV export holds every matching order past the page, with a reader's amounts withheld", {
    when() {
        return asUser(users.read, () =>
            page("Orders/PurchaseOrders", {view: "approval", text: "spec", pageSize: 1, pageNoLimit: "true"}, "csv")
        )
    },
    then(r) {
        r.status == 200
        r.errors == []
        r.output.includes(state.placedId)
        r.output.includes(state.secondId)
        r.output.includes("Withheld")
    }
})

feature(
    "OrderDetail shows a buyer's draft with its lines and draft actions; a reader gets no action and amounts withheld, in the history too",
    {
        when() {
            // the supplier's freight on the draft: the buyer's, and a reader's try is refused
            const charge = username =>
                asUser(username, () => {
                    const posted = page(
                        "Orders/OrderDetail/storeLine",
                        {
                            orderId: ids.orderId,
                            itemTypeEnumId: "ItemShipping",
                            unitAmount: "12.50",
                            itemDescription: "Freight of the spec"
                        },
                        "post"
                    )
                    ec.message.clearErrors()
                    return posted
                })
            charge(users.read)
            charge(users.buyer)
            // a carton of twelve converts to the unit of a product counted in each
            const counted = system(() => {
                call("create#moqui.basic.UomConversion", {
                    uomId: "OTH_ct",
                    toUomId: "OTH_ea",
                    conversionFactor: 12,
                    fromDate: 0
                })
                return call("create#mantle.product.Product", {
                    productTypeEnumId: "PtAsset",
                    productName: "Spec counted product",
                    amountUomId: "OTH_ea"
                }).productId
            })
            const unitOptions = asUser(users.buyer, () =>
                invoke("ironstone.purchasing.AccessServices.get#Choices", {
                    appRoot: "Purchasing",
                    choice: "lineUnits",
                    productId: counted
                })
            ).options.map(({value}) => value)
            const listed = asUser(users.buyer, () =>
                invoke(O + "find#PurchaseOrders", {appRoot: "Purchasing", view: "draft"})
            ).orderRows.find(row => row.orderId === ids.orderId)
            const render = asUser(users.buyer, () => page("Orders/OrderDetail", {orderId: ids.orderId}, "html"))
            const reader = asUser(users.read, () =>
                invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId: ids.orderId})
            ).purchaseOrder
            const placed = asUser(users.approve, () =>
                invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId: state.placedId})
            ).purchaseOrder
            const readerPlaced = asUser(users.read, () =>
                invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId: state.placedId})
            ).purchaseOrder
            const prices = order => order.historyRows.filter(row => row.whatText.endsWith("Price"))
            return {
                listed,
                unitOptions,
                render,
                reader,
                placed,
                approverPrices: prices(placed),
                readerPrices: prices(readerPlaced)
            }
        },
        then({listed, unitOptions, render, reader, placed, approverPrices, readerPrices}) {
            render.status == 200
            render.errors == []
            render.output.includes("Purchase order " + ids.orderId)
            render.output.includes("Brightline")
            render.output.includes("Add line")
            render.output.includes("Place")
            render.output.includes("Lines · 2")
            render.output.includes("Freight of the spec")
            // the charge is no quantity ordered
            listed.orderedText == reader.itemRows[0].quantityText
            render.output.includes("EditCharge_")
            unitOptions.includes("OTH_ea") && unitOptions.includes("OTH_ct") && !unitOptions.includes("TF_hr")
            reader.itemRows
                .filter(row => row.isCharge)
                .map(row => row.kindText)
                .join() == "Shipping and Handling"
            reader.itemRows[1].receivedText == ""
            // the status-bar's stages in Purchasing's words (mr-mantle StatusLabels.js purchaseOrder)
            render.output.includes('data-stage="OrderOpen" aria-current="step">Draft</span>')
            render.output.includes('data-stage="OrderPlaced">Awaiting approval</span>')
            // the draft has no ship-to address: no View map (design-crosscut §3.32; MapLinks.js placeShown)
            !render.output.includes("View map")
            // the approvals section (template/PurchasingOrderApprovals.xml) of a draft, with no empty box and no alert
            render.output.includes("Approvals") && !render.output.includes("Supplier acknowledgement")
            !render.output.includes("Bills and match") && !render.output.includes("Linked records")
            !render.output.includes("m-box-warning") && !render.output.includes("Waiting for approval")
            Object.values(reader.actions).every(allowed => !allowed)
            reader.totalText == "Withheld"
            reader.itemRows[0].priceText == "Withheld"
            placed.actions.approve == true
            // P4: the approver may refuse the step waiting of Retail's policy (one step up to $5,000); a reader gets no preview
            placed.actions.refuse == true
            placed.approval.stepRows.length == 1
            placed.approval.canDecide == true
            reader.approval == null
            placed.actions.place == false
            placed.actions.edit == false
            // the history's price changes are withheld from the reader too
            approverPrices.length > 0
            approverPrices[0].toText.includes("9")
            readerPrices.length == approverPrices.length
            readerPrices.every(row => row.toText == "Withheld" && row.fromText == "Withheld")
        }
    }
)

// Big-Reviews1 6.4 (Joins A1-1): the order's Files panel lists and reads its issued PDF and a supplier's quote, which show the
// prices, only for a user who sees the order's amounts, as the Documents box and QuoteDetail withhold them, and the records drive
// the quote's file
feature("the Files panel keeps an order's issued PDF and a supplier's quote from who sees no amounts; a buyer reads them", {
    when() {
        const add = (orderContentTypeEnumId, contentLocation) =>
            system(() =>
                ec.service
                    .sync()
                    .name("create#mantle.order.OrderContent")
                    .parameters({
                        orderId: ids.orderId,
                        orderContentTypeEnumId,
                        contentLocation,
                        contentDate: ec.user.nowTimestamp,
                        description: "Spec " + orderContentTypeEnumId
                    })
                    .call()
            ).orderContentId
        const issuedId = add("OctPurchaseOrderIssued", "dbresource://mantle/content/order-issued/spec/issued.pdf")
        const quoteId = add("OctSupplierQuote", "dbresource://mantle/content/order/" + ids.orderId + "/content_spec/quote.pdf")
        system(() => ec.resource.getLocationReference("dbresource://mantle/content/order/" + ids.orderId + "/content_spec/quote.pdf").putText("quote"))
        const panel = {recordEntity: "mantle.order.OrderHeader", recordId: ids.orderId}
        const transition = (user, name, parameters) =>
            asUser(user, () => {
                const result = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Purchasing.xml")
                    .render("RecordFiles/" + name, Object.assign({}, panel, parameters), null)
                let json = {}
                try {
                    json = JSON.parse(String(result.output))
                } catch (error) {
                    json = {}
                }
                const errors = Array.from(result.errorMessages || []).join(" | ")
                ec.message.clearErrors()
                return {json, errors}
            })
        const listed = data =>
            (data.json.fileList || [])
                .map(file => file.fileName)
                .filter(name => ["issued.pdf", "quote.pdf"].includes(name))
                .sort()
                .join()
        const read = (user, orderContentId) => transition(user, "download", {contentKey: JSON.stringify({orderContentId})}).errors
        // the quote's file as the records drive asks for it, and the record's timeline
        const drive = user =>
            asUser(
                user,
                () =>
                    invoke("mantle.party.CommunicationServices.get#RecordLinkInfo", {
                        recordEntityName: "mantle.order.OrderHeader",
                        recordId: ids.orderId,
                        checkOnly: true,
                        recordFile: "content_" + quoteId
                    }),
                false
            )
        const buyerList = transition(users.buyer, "filesData", {})
        const readerList = transition(users.read, "filesData", {})
        return {
            buyerList,
            readerList,
            buyerFiles: listed(buyerList),
            readerFiles: listed(readerList),
            readerIssued: read(users.read, issuedId),
            readerQuote: read(users.read, quoteId),
            buyerQuote: read(users.buyer, quoteId),
            buyerDrive: drive(users.buyer),
            readerDrive: drive(users.read)
        }
    },
    then({buyerList, readerList, buyerFiles, readerFiles, readerIssued, readerQuote, buyerQuote, buyerDrive, readerDrive}) {
        buyerList.json.visible && readerList.json.visible
        buyerFiles == "issued.pdf,quote.pdf"
        readerFiles == ""
        readerIssued.includes("withheld from you")
        readerQuote.includes("The supplier's quote shows its prices")
        buyerQuote == ""
        buyerDrive.fileRule == true && buyerDrive.recordVisible == true
        readerDrive.recordVisible == false
    }
})

feature("an order cancelled straight from draft shows only Draft reached and Cancelled at the end (PUR-UI-003)", {
    when() {
        const orderId = asUser(
            users.buyer,
            () => {
                const created = invoke(P + "create#PurchaseOrder", {
                    organizationPartyId: ids.organizationId,
                    vendorPartyId: ids.sharedSupplierId,
                    orderName: "Spec cancelled draft"
                }).orderId
                invoke(P + "cancel#PurchaseOrder", {orderId: created, reason: "Not needed"})
                return created
            },
            false
        )
        const stagesOf = id =>
            asUser(users.buyer, () => invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId: id})).purchaseOrder
                .stageStatusIds
        // one placed, then cancelled: the stage its history reached stays checked
        const placedThenCancelled = placedOrder("Spec placed then cancelled")
        asUser(users.buyer, () => invoke(P + "cancel#PurchaseOrder", {orderId: placedThenCancelled, reason: "Not needed"}), false)
        return {cancelled: stagesOf(orderId), placed: stagesOf(state.placedId), placedCancelled: stagesOf(placedThenCancelled)}
    },
    then({cancelled, placed, placedCancelled}) {
        cancelled == "OrderOpen,OrderCancelled"
        placedCancelled == "OrderOpen,OrderPlaced,OrderCancelled"
        placed == "OrderOpen,OrderPlaced,OrderApproved,OrderSent,OrderCompleted"
    }
})

feature("v5.0.0-2.3.1: the bulk approval approves each order at the revision shown and names the one it refuses", {
    when() {
        // the list's Approve posts the revisions shown: one changed since is refused, not approved (P4 review, F-P4-6)
        const revision = asUser(users.approve, () =>
            invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId: state.secondId})
        ).purchaseOrder.orderRevision
        const stalePost = asUser(users.approve, () =>
            ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Purchasing.xml")
                .render(
                    "Orders/PurchaseOrders/bulkAction",
                    {
                        action: "approve",
                        selectedIds: [state.secondId],
                        orderRevisionsText: JSON.stringify({[state.secondId]: Number(revision) - 1})
                    },
                    "post"
                )
        )
        ec.message.clearErrors()
        const staleStatus = ec.entity
            .find("mantle.order.OrderHeader")
            .condition("orderId", state.secondId)
            .disableAuthz()
            .one().statusId
        const approve = orderRevisions =>
            asUser(users.approve, () =>
                invoke(O + "bulk#PurchaseOrderActions", {
                    appRoot: "Purchasing",
                    action: "approve",
                    orderIds: [state.secondId, ids.orderId],
                    orderRevisions
                })
            )
        // one that names no revision approves nothing
        const blind = approve(null)
        const out = approve({[state.secondId]: revision, [ids.orderId]: 1})
        const status = asUser(users.approve, () =>
            invoke(O + "get#OrderDetail", {appRoot: "Purchasing", orderId: state.secondId})
        ).purchaseOrder.statusId
        return {revision, stalePost, staleStatus, blind, out, status}
    },
    then({revision, stalePost, staleStatus, blind, out, status}) {
        Number(revision) >= 1
        stalePost.status < 400
        staleStatus == "OrderPlaced"
        blind.results.find(row => row.orderId == state.secondId).resultCode == "REVISION_REQUIRED"
        out.results.find(row => row.orderId == ids.orderId).resultCode == "ORDER_NOT_PLACED"
        out.results.find(row => row.orderId == state.secondId).resultCode == "DONE"
        out.summary.startsWith("1 of 2 approved")
        status == "OrderApproved"
    }
})

feature("Home counts the drafts and the approved orders not sent, and a buyer's work lists the orders to send", {
    when() {
        const home = user => asUser(user, () => invoke("ironstone.purchasing.BuyerServices.get#Home", {appRoot: "Purchasing"}))
        const work = asUser(users.buyer, () =>
            invoke("ironstone.purchasing.BuyerServices.find#BuyerWork", {appRoot: "Purchasing"})
        )
        return {
            buyer: home(users.buyer).counters,
            requester: home(users.requester).counters,
            approver: home(users.approve).counters,
            work
        }
    },
    then({buyer, requester, approver, work}) {
        // P4: the approvals waiting for the approver (the placed order's PurchaseOrderApproval), none counted for a buyer
        approver.approvalCount >= 1
        buyer.approvalCount == null
        buyer.draftCount >= 1
        buyer.unsentCount >= 1
        requester.draftCount == null
        work.workRows.some(row => row.documentText.includes(state.secondId) && row.nextAction.startsWith("Send to the supplier"))
    }
})

// Big-Reviews1 6.3 (Easy-Wins D-10): Purchasing's call context, when Brightline or its contact rings: the buyer is shown Retail's
// open order from Brightline (sent, not acknowledged) and not its draft; a user of Biziwork Services sees none of Retail's
feature(
    "a supplier's call shows the buyer its open purchase orders, through a contact too, and nothing to another organization",
    {
        when() {
            system(() => {
                const phone = (partyId, contactNumber) =>
                    call("mantle.party.ContactServices.create#TelecomNumber", {
                        partyId,
                        countryCode: "1",
                        areaCode: "801",
                        contactNumber,
                        contactMechPurposeId: "PhoneWork"
                    })
                phone(ids.supplierId, "777-0281")
                call("create#mantle.party.Party", {partyId: "PUR_CALL_SPEC_CONTACT", partyTypeEnumId: "PtyPerson"})
                call("create#mantle.party.Person", {partyId: "PUR_CALL_SPEC_CONTACT", firstName: "Bea", lastName: "Brightline"})
                call("create#mantle.party.PartyRelationship", {
                    relationshipTypeEnumId: "PrtContact",
                    fromPartyId: "PUR_CALL_SPEC_CONTACT",
                    toPartyId: ids.supplierId,
                    fromDate: 0
                })
                phone("PUR_CALL_SPEC_CONTACT", "777-0282")
            })
            const context = (user, number) =>
                asUser(user, () => invoke("ironstone.purchasing.OrderServices.get#CallContext", {number}).recordList || [])
            return {
                supplier: context(users.buyer, "+18017770281"),
                contact: context(users.buyer, "+18017770282"),
                other: context(users.services, "+18017770281"),
                unknown: context(users.buyer, "+18017770289")
            }
        },
        then({supplier, contact, other, unknown}) {
            const has = (list, id) => list.some(row => row.url == "/qapps/Purchasing/Orders/OrderDetail?orderId=" + id)
            has(supplier, ids.ackOrderId)
            !has(supplier, ids.orderId)
            has(contact, ids.ackOrderId)
            !has(other, ids.ackOrderId)
            unknown == []
            // no amount in what the ring bar shows
            !supplier.some(row => /\$|USD/.test(row.title + row.status))
        }
    }
)
