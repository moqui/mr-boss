// Manufacturing's work orders (impl-manufacturing P5a; design-manufacturing WorkOrders, WorkOrderDetail, Disassembly): a draft's
// labels, traveler and pick sheet are links to their print documents in a new window (MFG-UI-003, MFG-UI-006); the board's
// columns are in Manufacturing's words (b705a4df), and a card that may not be moved answers why; Product360's Open runs link, the palette and record links open the work
// order, the Manufacturing groups reading the catalog (F-P5a-3);
// Disassembly takes a German user's half kit as 0,5 and reverses it, and opens without the kit after its last unit (MFG-UI-004,
// MFG-UI-007). P5a's "usable when" (review, create and release; the staged release) is the acceptance
// ManufacturingWorkOrdersUsable; hold and resume, an unrelease after an issue and a cancel are mr-mantle's ProductionOrders spec.
// The screens render as the demo users with artifact authorization enabled; the Mantle verbs run as the screens run them
// (artifact authorization off, F-P3-2).
// Run: ./moq test mr-boss --spec ManufacturingWorkOrders
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, invoke} = lib
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const P = "mantle.work.ProductionServices."
const asService = (user, action) => asUser(user, action, false)
let keySeq = 0
const key = () => "spec-wo-" + Date.now() + "-" + ++keySeq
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

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("a draft's labels, traveler and pick sheet are links to their print documents in a new window", {
    when() {
        const workEffortId = draft(1)
        const labels = asUser(users.plan, () => [
            lib.page("WorkOrders/WorkOrderDetail/Quantities", {workEffortId, lastStandalone: "true"}, "qvt"),
            lib.page("WorkOrders/WorkOrderDetail/ByProducts", {workEffortId, lastStandalone: "true"}, "qvt")
        ])
        const detail = asUser(users.plan, () => lib.page("WorkOrders/WorkOrderDetail", {workEffortId}, "html"))
        return {labels, detail}
    },
    then({labels, detail}) {
        labels.every(result => result.errors.length == 0)
        detail.errors.length == 0
        // MFG-UI-003, MFG-UI-006
        const printLinks = labels
            .map(result => linkTo(result.output, "WorkOrders/WorkOrderDetail/OutputLabels"))
            .concat(["Traveler", "PickSheet"].map(name => linkTo(detail.output, "WorkOrders/WorkOrderDetail/" + name)))
        printLinks.every(link => link.includes("renderMode=html-print") && link.includes('target="_blank"'))
        printLinks[1].includes("kind=secondary")
    }
})

// a card that may not be moved says why, and nothing else
feature("a card dropped where its work order may not go answers with the reason", {
    when() {
        const workEffortId = draft(1)
        const run = () =>
            system(() => ec.entity.find("mantle.work.production.WorkEffortAndProduction").condition({workEffortId}).one())
        const revision = String(run().productionRevision || 0)
        const move = user => asUser(user, () => lib.page("WorkOrders/Find/moveCard", {workEffortId, statusId: "WeInProgress", revision}))
        return {reader: move(users.read), statusId: run().statusId, draftStatusId: "WeInPlanning"}
    },
    then({reader, statusId, draftStatusId}) {
        reader.errors.length == 1 && reader.errors[0].includes("PERMISSION_DENIED")
        statusId == draftStatusId
    }
})

const columns = ["Draft", "Released", "Running", "On hold", "Completed"]
feature("the board's columns are in Manufacturing's words", {
    when() {
        // the board's column-labels from StatusLabels.js productionRun, the qvt template's check
        const board = asUser(users.read, () => lib.page("WorkOrders/Find", {}, "qvt"))
        return {board, boardData: (/:board="([^"]*)"/.exec(board.output) || [])[1] || ""}
    },
    then({board, boardData}) {
        board.errors.length == 0
        columns.every(title => boardData.includes(title))
        !boardData.includes("In Planning") && !boardData.includes("In Progress")
    }
})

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
                        // as the browser that draws the page in place: the answer names what goes from the address
                        const last = lib.page(
                            "WorkOrders/Disassembly/reverseKit",
                            {assetId: kitId, quantity: "0,5", previewKey: lastKey, operationKey: key(), reason: "Returned"},
                            "tui"
                        )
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
        last.errors.length == 0
        const ended = JSON.parse(last.output).screenParameters
        ended.assetId === ""
        ended.operationKey === ""
        ended.quantity === ""
        ended.reason === ""
    }
})

feature("the quality work order's Quality tab and its inspection's certificate show the requirement of its product it tests", {
    when() {
        const quality = asUser(users.inspect, () =>
            lib.page("WorkOrders/WorkOrderDetail/Quality", {workEffortId: ids.qualityRunId, lastStandalone: "true"}, "html")
        )
        const certificate = asUser(users.inspect, () =>
            lib.page("Quality/QualityCertificate", {qualityInspectionId: ids.inspectionId}, "html")
        )
        return {quality, certificate}
    },
    then({quality, certificate}) {
        quality.errors.length == 0
        quality.output.includes("Welds meet quality level B")
        quality.output.includes("ISO 5817")
        quality.output.includes("Tests")
        quality.output.includes("Add requirement")
        certificate.errors.length == 0
        certificate.output.includes("Welds meet quality level B")
        certificate.output.includes("ISO 5817")
    }
})
