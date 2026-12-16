// Manufacturing's work orders (impl-manufacturing P5a's "usable when"; design-manufacturing WorkOrders, NewWorkOrder,
// WorkOrderDetail): a planner reviews a draft of DEMO_1_1 from the released demo BOM with what is producible now, creates and
// releases it; a short run waits for a supervisor's staged release, a board move runs the same guard and a bulk release names
// the blocked run; Product360's Open runs link, the palette and record links open the work order. Hold and resume, an
// unrelease after an issue and a cancel are mr-mantle's ProductionOrders spec. The screens render as the demo users with
// artifact authorization enabled; the Mantle verbs run as the screens run them, after the record check, with the screens'
// inherited authorization (artifact authorization off, F-P3-2).
// Run: ./moq test mr-boss --spec ManufacturingWorkOrders
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = lib
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const P = "mantle.work.ProductionServices."
const asService = (user, action) => asUser(user, action, false)
const state = {}
let keySeq = 0
const key = () => "spec-wo-" + Date.now() + "-" + ++keySeq
const runOf = workEffortId => system(() => ec.entity.find("mantle.work.effort.WorkEffort").condition({workEffortId}).one())
const revisionOf = workEffortId => Number(runOf(workEffortId).productionRevision || 0)
function draft(quantity) {
    return asService(users.plan, () =>
        invoke(P + "create#ProductionOrder", {
            operationKey: key(),
            organizationPartyId: "ORG_ZIZI_RETAIL",
            productId: ids.productId,
            // the demo method (other specs may release more methods of DEMO_1_1)
            productBomId: ids.methodId,
            quantity,
            facilityId: ids.lineId
        })
    ).workEffortId
}
// an action as the Lifecycle dialog posts it; "" when it succeeds, else the refusal
const act = (user, workEffortId, action, extra = {}) =>
    asService(user, () =>
        refusal(
            P + "transition#ProductionOrder",
            Object.assign({operationKey: key(), workEffortId, action, expectedRevision: revisionOf(workEffortId)}, extra)
        )
    )
// a board move as the WorkOrders board's moveCard posts it, after the run's record check
const move = (user, workEffortId, toStatusId) =>
    asService(user, () => {
        const checked = refusal("ironstone.manufacturing.AccessServices.check#Record", {
            recordType: "run",
            recordId: workEffortId
        })
        if (checked) return checked
        return refusal(P + "transition#ProductionOrder", {
            operationKey: key(),
            workEffortId,
            toStatusId,
            expectedRevision: revisionOf(workEffortId)
        })
    })

spec({
    setupSpec() {
        // stock of the demo method's components at Retail's plant, so a small run is covered and a large one short
        system(() => {
            for (const productId of ["DEMO_SA_1", "DEMO_SA_2", "DEMO_RM_1"])
                state[productId] = ec.service
                    .sync()
                    .name("mantle.product.AssetServices.receive#Asset")
                    .parameters({
                        productId,
                        quantity: 40,
                        facilityId: ids.plantId,
                        ownerPartyId: "ORG_ZIZI_RETAIL",
                        assetTypeEnumId: "AstTpInventory",
                        statusId: "AstAvailable",
                        acquireCost: 1
                    })
                    .call().assetId
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("a planner reviews a draft of DEMO_1_1 with what is producible now, creates it and releases it", {
    when() {
        const review = asUser(users.plan, () =>
            lib.page(
                "WorkOrders/NewWorkOrder",
                {step: "review", productId: ids.productId, productBomId: ids.methodId, quantity: "2", facilityId: ids.lineId},
                "html"
            )
        )
        const workEffortId = draft(2)
        const labels = asUser(users.plan, () => [
            lib.page("WorkOrders/WorkOrderDetail/Quantities", {workEffortId, lastStandalone: "true"}, "qvt"),
            lib.page("WorkOrders/WorkOrderDetail/ByProducts", {workEffortId, lastStandalone: "true"}, "qvt")
        ])
        const detail = asUser(users.plan, () => lib.page("WorkOrders/WorkOrderDetail", {workEffortId}, "html"))
        const released = act(users.plan, workEffortId, "release")
        const operations = asUser(users.read, () =>
            lib.page("WorkOrders/WorkOrderDetail/Operations", {workEffortId, lastStandalone: "true"}, "html")
        )
        const list = asUser(users.read, () => lib.page("WorkOrders/Find", {ready: "Y"}, "html"))
        // the board's columns in Manufacturing's words (column-labels from StatusLabels.js productionRun), the qvt template's check
        const board = asUser(users.read, () => lib.page("WorkOrders/Find", {}, "qvt"))
        const traveler = asUser(users.read, () =>
            lib.page("WorkOrders/WorkOrderDetail/Traveler", {workEffortId, lastStandalone: "true"}, "html")
        )
        const picks = asUser(users.read, () =>
            lib.page("WorkOrders/WorkOrderDetail/PickSheet", {workEffortId, lastStandalone: "true"}, "html")
        )
        const notices = system(() =>
            Array.from(
                ec.entity
                    .find("moqui.security.user.NotificationMessage")
                    .condition({topic: "ProductionRelease", recordId: workEffortId})
                    .list()
            )
        )
        const boardData = (/:board="([^"]*)"/.exec(board.output) || [])[1] || ""
        const boardMissing = ["Draft", "Released", "Running", "On hold", "Completed"].filter(title => !boardData.includes(title))
        return {
            review,
            workEffortId,
            detail,
            labels,
            released,
            operations,
            list,
            board,
            boardData,
            boardMissing,
            traveler,
            picks,
            notices
        }
    },
    then({
        review,
        workEffortId,
        detail,
        labels,
        released,
        operations,
        list,
        board,
        boardData,
        boardMissing,
        traveler,
        picks,
        notices
    }) {
        review.errors.length == 0
        review.output.includes("Producible now")
        review.output.includes("BOSS_MFG_BOM_PILOT")
        review.output.includes("Create draft")
        !!workEffortId
        labels.every(result => result.errors.length == 0)
        // the labels and the traveler and pick sheet are links to their print documents in a new window (MFG-UI-003, MFG-UI-006)
        const printLinks = labels
            .map(result => linkTo(result.output, "WorkOrders/WorkOrderDetail/OutputLabels"))
            .concat(["Traveler", "PickSheet"].map(name => linkTo(detail.output, "WorkOrders/WorkOrderDetail/" + name)))
        printLinks.every(link => link.includes("renderMode=html-print") && link.includes('target="_blank"'))
        printLinks[1].includes("kind=secondary")
        detail.errors.length == 0
        detail.output.includes("Release")
        detail.output.includes("Lifecycle")
        released == ""
        runOf(workEffortId).statusId == "WeApproved"
        operations.errors.length == 0
        operations.output.includes("Ready")
        operations.output.includes("Waiting for")
        list.output.includes(workEffortId)
        board.errors.length == 0
        boardMissing.length == 0
        !boardData.includes("In Planning") && !boardData.includes("In Progress")
        traveler.output.includes("Traveler: work order " + workEffortId)
        traveler.output.includes("<svg")
        picks.output.includes("Pick sheet: work order " + workEffortId)
        notices.length == 1
    }
})

feature(
    "a short run waits for a supervisor's staged release; a board move runs the same guard; a bulk release names the blocked run",
    {
        when() {
            const short = draft(5000)
            const boardRefused = move(users.plan, short, "WeApproved")
            const generic = move(users.plan, short, "WeComplete")
            // the planner asks and a supervisor approves (the one approval model: who asks does not approve it)
            const asked = act(users.plan, short, "requestStaged")
            const approved = act(users.supervise, short, "approveStaged")
            const boardReleased = move(users.plan, short, "WeApproved")
            const runs = [draft(1), draft(5000), draft(1)]
            const bulk = asService(users.plan, () =>
                invoke(P + "batch#ProductionAction", {operationKey: key(), action: "release", workEffortIds: runs})
            )
            return {short, boardRefused, generic, asked, approved, boardReleased, runs, bulk}
        },
        then({short, boardRefused, generic, asked, approved, boardReleased, runs, bulk}) {
            boardRefused.includes("SHORTAGE")
            asked == ""
            generic.includes("TRANSITION_INVALID")
            approved == ""
            boardReleased == ""
            runOf(short).statusId == "WeApproved"
            bulk.successCount == 2
            bulk.blockedCount == 1
            bulk.results.find(row => row.workEffortId === runs[1]).reasonCode == "SHORTAGE"
        }
    }
)

feature("Product360's Open runs link, the palette and record links open the work orders", {
    when() {
        const workEffortId = draft(1)
        // a production reader opens Product360 under Manufacturing: the Manufacturing groups read the catalog (F-P5a-3)
        const product = asUser(users.read, () => lib.page("BillsOfMaterials/Product360", {productId: ids.productId}, "html"))
        const catalog = asService(users.read, () => invoke("ironstone.products.CatalogServices.get#CatalogAccess", {}))
        const byProduct = asService(users.read, () =>
            invoke(P + "find#ProductionOrders", {productId: ids.productId, pageSize: 500})
        )
        const search = asUser(users.read, () =>
            invoke("ironstone.manufacturing.AccessServices.search#Records", {text: workEffortId, limit: 5}).rows.map(
                row => row.url
            )
        )
        const link = asUser(users.read, () =>
            invoke("ironstone.commons.PaletteServices.get#RecordLink", {
                recordEntityName: "mantle.work.effort.WorkEffort",
                id: workEffortId
            })
        ).url
        return {workEffortId, product, catalog, byProduct, search, link}
    },
    then({workEffortId, product, catalog, byProduct, search, link}) {
        product.errors.length == 0
        product.output.includes("Demo Product One-One")
        !product.output.includes("Catalog read access is required")
        product.output.includes("Open runs")
        catalog.capabilities.read == true
        catalog.capabilities.catalogEdit == false
        byProduct.orderRows.some(row => row.workEffortId === workEffortId)
        byProduct.orderRows.every(row => row.productId === ids.productId)
        search.includes("/qapps/Manufacturing/WorkOrders/WorkOrderDetail?workEffortId=" + workEffortId)
        link == "/qapps/Manufacturing/WorkOrders/WorkOrderDetail?workEffortId=" + workEffortId
    }
})

// one kit of the spec's own kit product (part A x1, part B x2, at 2 USD each, so the kit is received at 6) packed on a pick
// assembly in the spec's own Retail facility, so no stock or work of the demo plant's changes; with Accounting's forward
// repost flags and kit cost from components on for Retail while the action runs (a kit is reversed only with dated deltas),
// as mr-mantle's SupportedAssembly does. Its components are back in stock in that facility after the reversal.
const KIT = "BOSS_MFG_SPEC_KIT",
    KIT_FACILITY = "BOSS_MFG_SPEC_KITS"
function withKit(action) {
    // Retail's switches in effect (its AccountingPolicy and operation policy, its own else the ones it inherits: R42), set on
    // Retail and put back as they were
    const before = system(() => {
        const accounting = ec.resource
            .script("component://mr-mantle/service/mantle/ledger/OrganizationPolicies.js")
            .accounting("ORG_ZIZI_RETAIL")
        const kitCost = ec.resource.script("component://mr-mantle/service/mantle/work/KitCost.js").enabled("ORG_ZIZI_RETAIL")
        return {
            forwardIssuanceRepostEnabled: accounting.forwardIssuanceRepostEnabled,
            forwardReceiptRepostEnabled: accounting.forwardReceiptRepostEnabled,
            kitCostFromComponents: kitCost ? "Y" : "N"
        }
    })
    const flags = Object.keys(before)
    const setFlags = values =>
        system(() =>
            invoke("mantle.ledger.LedgerServices.store#OrganizationSwitches", {
                organizationPartyId: "ORG_ZIZI_RETAIL",
                settings: values,
                changeReason: "Spec kit flags"
            })
        )
    setFlags(Object.fromEntries(flags.map(flag => [flag, "Y"])))
    try {
        const kitId = system(() => {
            const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call() || {}
            call("create#mantle.facility.Facility", {
                facilityId: KIT_FACILITY,
                facilityName: "Spec kit room",
                facilityTypeEnumId: "FcTpWarehouse",
                ownerPartyId: "ORG_ZIZI_RETAIL"
            })
            const product = (productId, productTypeEnumId) =>
                call("create#mantle.product.Product", {
                    productId,
                    productName: productId,
                    productTypeEnumId,
                    assetTypeEnumId: "AstTpInventory",
                    ownerPartyId: "ORG_ZIZI_RETAIL"
                })
            product(KIT, "PtPickAssembly")
            for (const [part, quantity] of [
                [KIT + "_A", 1],
                [KIT + "_B", 2]
            ]) {
                product(part, "PtAsset")
                call("create#mantle.product.ProductAssoc", {
                    productId: KIT,
                    toProductId: part,
                    productAssocTypeEnumId: "PatMfgBom",
                    fromDate: "0",
                    quantity
                })
            }
            const effort = call("create#mantle.work.effort.WorkEffort", {
                workEffortTypeEnumId: "WetTask",
                purposeEnumId: "WepPickAssembly",
                statusId: "WeInProgress",
                ownerPartyId: "ORG_ZIZI_RETAIL",
                facilityId: KIT_FACILITY,
                workEffortName: "Spec kit assembly"
            }).workEffortId
            for (const [productId, typeEnumId, quantity] of [
                [KIT, "WeptProduce", 1],
                [KIT + "_A", "WeptConsume", 1],
                [KIT + "_B", "WeptConsume", 2]
            ]) {
                call("create#mantle.work.effort.WorkEffortProduct", {
                    workEffortId: effort,
                    productId,
                    typeEnumId,
                    fromDate: "0",
                    statusId: "WepdCreated",
                    estimatedQuantity: quantity
                })
                if (typeEnumId !== "WeptConsume") continue
                const assetId = call("mantle.product.AssetServices.receive#Asset", {
                    productId,
                    quantity,
                    facilityId: KIT_FACILITY,
                    ownerPartyId: "ORG_ZIZI_RETAIL",
                    assetTypeEnumId: "AstTpInventory",
                    statusId: "AstAvailable",
                    acquireCost: 2,
                    acquireCostUomId: "USD"
                }).assetId
                call("mantle.product.AssetServices.issue#AssetToWorkEffort", {assetId, workEffortId: effort, quantity})
            }
            call("mantle.work.ManufacturingServices.produce#AvailableAssemblies", {workEffortId: effort})
            return ec.entity.find("mantle.product.receipt.AssetReceipt").condition({workEffortId: effort, productId: KIT}).one()
                ?.assetId
        })
        return action(kitId)
    } finally {
        setFlags(before)
    }
}
// a Disassembly transition as the browser posts it: its errors and the page it sends the browser to
function postKit(parameters) {
    const result = ec.screen
        .makeTest()
        .rootScreen("component://mr-boss/screen/Manufacturing.xml")
        .render("WorkOrders/Disassembly/reverseKit", parameters, "post")
    const errors = Array.from(result.errorMessages || []).join(" | ")
    ec.message.clearErrors()
    return {errors, redirect: decodeURIComponent(String(result.header("Location") || ""))}
}

feature("Disassembly shows a German user's half kit as 0,5 and reverses it; after the last unit it does not preview it again", {
    when() {
        // the supervisor reads values too while this runs (Accounting's read group), so the preview shows the kit's value
        const finance = {userGroupId: "BOSS_ACCOUNTING_READ", userId: "BOSS_MFG_SUPERVISE", fromDate: ec.user.nowTimestamp}
        const {userGroupMemberId} = system(() => invoke("create#moqui.security.UserGroupMember", finance))
        try {
            return run()
        } finally {
            system(() => invoke("delete#moqui.security.UserGroupMember", {userGroupMemberId}))
        }
        function run() {
            return withKit(kitId =>
                asUser(users.supervise, () => {
                    const locale = ec.user.locale
                    ec.user.setLocale("de_DE")
                    try {
                        // MFG-UI-007: the heading and the confirmation's quantity are in the user's locale, which reads it back
                        const preview = lib.page("WorkOrders/Disassembly", {assetId: kitId, quantity: "0,5"}, "html")
                        const previewKey = system(() =>
                            invoke(P + "preview#SupportedAssemblyReversal", {assetId: kitId, quantity: "0,5"})
                        ).reversal?.previewKey
                        const half = postKit({
                            assetId: kitId,
                            quantity: "0,5",
                            previewKey,
                            operationKey: key(),
                            reason: "Returned"
                        })
                        const halfLeft = system(() =>
                            String(
                                ec.entity.find("mantle.product.asset.Asset").condition({assetId: kitId}).one().quantityOnHandTotal
                            )
                        )
                        // MFG-UI-004: the last unit reversed, the page opens without the kit (and a new operation key)
                        const lastKey = system(() => invoke(P + "preview#SupportedAssemblyReversal", {assetId: kitId})).reversal
                            ?.previewKey
                        const last = postKit({
                            assetId: kitId,
                            quantity: "0,5",
                            previewKey: lastKey,
                            operationKey: key(),
                            reason: "Returned"
                        })
                        return {kitId, preview, half, halfLeft, last}
                    } finally {
                        ec.user.setLocale(locale)
                    }
                })
            )
        }
    },
    then({kitId, preview, half, halfLeft, last}) {
        !!kitId
        preview.errors.length == 0
        preview.output.includes("Preview: 0,5 of")
        !preview.output.includes("Preview: 0.5 of")
        preview.output.includes('value="0,5"')
        // the half kit's value and its components', money in the user's locale: half a kit received at 6 USD
        preview.output.match(/Kit value [^<]*3,00[^<]*, components [^<]*3,00/) != null
        half.errors == ""
        Number(halfLeft) == 0.5
        half.redirect.includes("WorkOrders/Disassembly")
        !half.redirect.includes("assetId=")
        last.errors == ""
        !last.redirect.includes("assetId=")
        !last.redirect.includes("operationKey=")
        !last.redirect.includes("quantity=")
    }
})
