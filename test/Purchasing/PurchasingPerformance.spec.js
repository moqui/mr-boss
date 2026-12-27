// Purchasing's performance reads (impl-purchasing P15; ReportServices, Reports.js): Commitments counts a request reservation,
// its purchase order and its actual once, and withholds the amounts from a buyer without financial read; Spend keeps
// committed and billed apart and withholds the supplier prices from a reader; the procurement tracker shows a buyer the bill's
// payment withheld and a payables reader its state; an evaluation's detail (one qvt render of ScorecardDetail) and the
// scorecards' export with its filters, snapshot time and what it left out, a supplier name a spreadsheet would read as a
// formula guarded. Amounts are rounded to their currency line by line (Big-Reviews1 3.6). The scorecard rules are Mantle's
// (mr-mantle test/party/SupplierScorecards); access is PurchasingRecordAccess's
// P15 feature; the usable-when walk is the acceptance PurchasingPerformanceWalk.
// Run: ./moq test mr-boss --spec PurchasingPerformance
const lib = ec.resource.script("component://mr-boss/test/Purchasing/PurchasingSpecLib.js")
const {ids, users, asUser, system, invoke, page, billFixture} = lib
const R = "ironstone.purchasing.ReportServices."
const prefix = "BOSS_PUR_PERF_SPEC"
// a supplier of Retail's whose name a spreadsheet would read as a formula
const formulaSupplier = prefix + "_SUP"
// a supplier with an order, receipts and a bill of two lines of 3 at 0.125
const centSupplier = prefix + "_CENT"

spec({
    setupSpec() {
        system(() => {
            invoke("create#mantle.party.Party", {
                partyId: formulaSupplier,
                partyTypeEnumId: "PtyOrganization",
                ownerPartyId: ids.organizationId
            })
            invoke("create#mantle.party.Organization", {partyId: formulaSupplier, organizationName: "=SUM(1+1)"})
            invoke("create#mantle.party.PartyRole", {partyId: formulaSupplier, roleTypeId: "Supplier"})
            // a request line's reservation of 100, its purchase order line converting all of it and the bill's actual
            // converting the order's, and another request line's open reservation of 40, all in January 2001; an open
            // reservation of 5 on its last day and one of 7 on the first day after it
            const commitment = (
                id,
                stageEnumId,
                statusId,
                amount,
                convertedFromId,
                recordEntityName,
                recordId,
                commitmentDate,
                currencyUomId = "USD"
            ) =>
                invoke("create#mantle.other.budget.BudgetCommitment", {
                    budgetCommitmentId: prefix + "_" + id,
                    organizationPartyId: ids.organizationId,
                    glAccountId: "510000",
                    commitmentDate: commitmentDate || "2001-01-10",
                    recordEntityName,
                    recordId,
                    recordItemId: "01",
                    recordRevision: "1",
                    stageEnumId,
                    statusId,
                    amount,
                    currencyUomId,
                    convertedFromId,
                    createdDate: ec.user.nowTimestamp
                })
            commitment("REQ", "BcsRequest", "BcConverted", 100, null, "mantle.request.Request", prefix + "_REQ")
            commitment("PO", "BcsOrder", "BcConverted", 100, prefix + "_REQ", "mantle.order.OrderHeader", prefix + "_PO")
            commitment("ACT", "BcsExpense", "BcActual", 100, prefix + "_PO", "mantle.account.invoice.Invoice", prefix + "_BILL")
            commitment("OPEN", "BcsRequest", "BcReserved", 40, null, "mantle.request.Request", prefix + "_REQ2")
            commitment("LAST", "BcsRequest", "BcReserved", 5, null, "mantle.request.Request", prefix + "_REQ3", "2001-01-31")
            commitment("AFTER", "BcsRequest", "BcReserved", 7, null, "mantle.request.Request", prefix + "_REQ4", "2001-02-01")
            // in March, one of a currency with three digits
            commitment(
                "KWD",
                "BcsRequest",
                "BcReserved",
                1.125,
                null,
                "mantle.request.Request",
                prefix + "_REQ5",
                "2001-03-10",
                "KWD"
            )
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature("Commitments counts a reservation, its order and its actual once; a buyer sees the amounts withheld", {
    when() {
        // January 2001: the thru day is the first one after it
        const options = {organizationPartyId: ids.organizationId, fromDate: "2001-01-01", thruDate: "2001-02-01"}
        const finance = asUser("john.doe", () => invoke(R + "get#PurchaseCommitments", options).answer)
        const all = asUser("john.doe", () => invoke(R + "get#PurchaseCommitments", Object.assign({view: "all"}, options)).answer)
        const buyer = asUser(users.buyer, () => invoke(R + "get#PurchaseCommitments", options).answer)
        return {finance, all, buyer}
    },
    then({finance, all, buyer}) {
        finance.totalRows.length == 1
        // the reservation on the last day is in, the one on the thru day is not
        finance.totalRows[0].reserved == "45.00"
        finance.totalRows[0].ordered == "0.00"
        finance.totalRows[0].actual == "100.00"
        // open view: the open reservation and the actual; every commitment: the converted ones too, open nothing
        finance.commitmentRows.length == 3
        all.commitmentRows.length == 5
        all.totalRows[0].actual == "100.00"
        buyer.commitmentRows.length == 3
        buyer.commitmentRows.every(row => row.openText == "Withheld" && row.openAmount == null)
        buyer.totalRows[0].actualText == "Withheld"
        buyer.omittedText.includes("Commitment amounts are withheld")
        buyer.complete == false
    }
})

feature("a commitment's amounts have its currency's digits", {
    when() {
        const options = {organizationPartyId: ids.organizationId, fromDate: "2001-03-01", thruDate: "2001-04-01"}
        return asUser("john.doe", () => invoke(R + "get#PurchaseCommitments", options).answer)
    },
    then({commitmentRows, totalRows}) {
        commitmentRows.map(row => [row.amount, row.openAmount, row.actualAmount].join(" ")) == ["1.125 1.125 0.000"]
        totalRows.map(row => [row.reserved, row.ordered].join(" ")) == ["1.125 0.000"]
    }
})

feature("Spend adds the lines as they are rounded: two of 3 at 0.125 are 0.76 ordered, received and billed", {
    when() {
        system(() => {
            const orderId = centSupplier,
                invoiceId = centSupplier,
                now = ec.user.nowTimestamp
            const make = (entity, values) => invoke("create#" + entity, values)
            make("mantle.party.Party", {
                partyId: centSupplier,
                partyTypeEnumId: "PtyOrganization",
                ownerPartyId: ids.organizationId
            })
            make("mantle.party.Organization", {partyId: centSupplier, organizationName: "Cent supplies"})
            make("mantle.party.PartyRole", {partyId: centSupplier, roleTypeId: "Supplier"})
            make("mantle.order.OrderHeader", {
                orderId,
                statusId: "OrderApproved",
                currencyUomId: "USD",
                entryDate: now,
                placedDate: now
            })
            make("mantle.order.OrderPart", {
                orderId,
                orderPartSeqId: "01",
                statusId: "OrderApproved",
                vendorPartyId: centSupplier,
                customerPartyId: ids.organizationId
            })
            make("mantle.account.invoice.Invoice", {
                invoiceId,
                invoiceTypeEnumId: "InvoiceSales",
                statusId: "InvoiceIncoming",
                fromPartyId: centSupplier,
                toPartyId: ids.organizationId,
                invoiceDate: now,
                currencyUomId: "USD"
            })
            for (const seqId of ["01", "02"]) {
                const line = {itemTypeEnumId: "ItemInventory", productId: "DEMO_1_1", quantity: 3}
                make("mantle.order.OrderItem", {
                    orderId,
                    orderItemSeqId: seqId,
                    orderPartSeqId: "01",
                    unitAmount: 0.125,
                    ...line
                })
                invoke("mantle.product.AssetServices.receive#Asset", {
                    ...{orderId, orderItemSeqId: seqId, productId: "DEMO_1_1", quantity: 3, facilityId: ids.facilityId},
                    ...{ownerPartyId: ids.organizationId, acquireCost: 0.125, acquireCostUomId: "USD"}
                })
                make("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: seqId, amount: 0.125, ...line})
            }
        })
        const spendBy = groupBy =>
            invoke(R + "get#PurchaseSpend", {supplierPartyId: centSupplier, groupBy}).answer.spendRows.map(row =>
                [row.committed, row.received, row.billed].join(" ")
            )
        return asUser("john.doe", () => ({bySupplier: spendBy("supplier"), byProduct: spendBy("product")}))
    },
    then({bySupplier, byProduct}) {
        bySupplier == ["0.76 0.76 0.76"]
        byProduct == ["0.76 0.76 0.76"]
    }
})

feature(
    "Spend keeps committed and billed apart; the tracker withholds a bill's payment from a buyer and shows it a payables reader",
    {
        when() {
            const fixture = billFixture("Performance spec spend")
            const spend = user =>
                asUser(
                    user,
                    () => invoke(R + "get#PurchaseSpend", {supplierPartyId: ids.sharedSupplierId, groupBy: "supplier"}).answer
                )
            const tracker = user => asUser(user, () => invoke(R + "get#ProcurementTracker", {orderId: fixture.orderId}).answer)
            // one of the ten ordered at 9.00 cancelled: 9.00 less is committed, and 9 are ordered
            const before = spend(users.buyer)
            system(() =>
                invoke("mantle.order.OrderServices.cancel#OrderItem", {
                    orderId: fixture.orderId,
                    orderItemSeqId: fixture.orderItemSeqId,
                    cancelQuantity: 1
                })
            )
            const shown = {
                fixture,
                before,
                buyerSpend: spend(users.buyer),
                readerSpend: spend(users.read),
                buyerTracker: tracker(users.buyer),
                matchTracker: tracker(users.buyMatch)
            }
            // the same line bought by the box of four: the eight pieces received are two boxes
            system(() => {
                const productId = prefix + "_PIECE",
                    quantityUomId = prefix + "_BX4"
                invoke("create#mantle.product.Product", {productId, productTypeEnumId: "PtAsset", amountUomId: "OTH_ea"})
                invoke("create#moqui.basic.Uom", {uomId: quantityUomId, abbreviation: "bx4", uomTypeEnumId: "UT_OTHER_MEASURE"})
                invoke("create#moqui.basic.UomConversion", {uomId: quantityUomId, toUomId: "OTH_ea", conversionFactor: 4})
                invoke("update#mantle.order.OrderItem", {
                    orderId: fixture.orderId,
                    orderItemSeqId: fixture.orderItemSeqId,
                    productId,
                    quantityUomId
                })
            })
            return Object.assign(shown, {boxSpend: spend(users.buyer)})
        },
        then({fixture, before, buyerSpend, readerSpend, boxSpend, buyerTracker, matchTracker}) {
            toDecimal(buyerSpend.spendRows[0].received).subtract(boxSpend.spendRows[0].received).toNumber() == 54
            buyerSpend.spendRows.length == 1
            toDecimal(before.spendRows[0].committed).subtract(buyerSpend.spendRows[0].committed).compare(9) == 0
            buyerSpend.spendRows[0].committed != null
            buyerSpend.spendRows[0].billed != null
            toDecimal(buyerSpend.spendRows[0].billed).compare(toDecimal("76.00")) >= 0
            buyerSpend.spendRows[0].committed != buyerSpend.spendRows[0].billed
            readerSpend.spendRows[0].committed == null
            readerSpend.spendRows[0].committedText == "Withheld"
            readerSpend.spendRows[0].billedText == "Withheld"
            readerSpend.omittedText.includes("Committed and received amounts are withheld")
            buyerTracker.trackerRows.length == 1
            buyerTracker.trackerRows[0].orderedText == "9"
            buyerTracker.trackerRows[0].receiptText.startsWith("8 in 1 receipt")
            buyerTracker.trackerRows[0].billText.includes(fixture.invoiceId)
            buyerTracker.trackerRows[0].paymentText == "Withheld"
            matchTracker.trackerRows[0].paymentText.startsWith(fixture.invoiceId + ": Not paid")
        }
    }
)

feature("an evaluation's detail shows its measures and why the data is insufficient; the export guards formula text", {
    when() {
        const evaluated = asUser(
            users.buyer,
            () =>
                invoke("mantle.party.SupplierServices.evaluate#SupplierScorecard", {
                    organizationPartyId: ids.organizationId,
                    supplierPartyId: formulaSupplier
                }),
            false
        )
        const scorecardId = evaluated.resultRows[0].supplierScorecardId
        const detail = asUser(users.read, () => page("Performance/ScorecardDetail", {supplierScorecardId: scorecardId}))
        const exported = asUser(
            users.read,
            () => invoke(R + "find#SupplierScorecards", {supplierPartyId: formulaSupplier, output: "csv"}).answer
        )
        return {evaluated, detail, csvText: exported.csvText, fileName: exported.fileName}
    },
    then({evaluated, detail, csvText, fileName}) {
        evaluated.resultRows[0].resultEnumId == "SsrInsufficient"
        detail.status == 200
        detail.errors == []
        detail.output.includes("Insufficient data")
        detail.output.includes("0 eligible receipts of the 5")
        detail.output.includes("On-time delivery")
        csvText.startsWith("Supplier scorecards\r\n")
        csvText.includes("As of,")
        csvText.includes("'=SUM(1+1)")
        !csvText.includes(",=SUM")
        fileName.startsWith("Supplier-scorecards-")
    }
})
