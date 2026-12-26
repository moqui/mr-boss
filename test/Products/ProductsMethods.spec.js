const M = "ironstone.products.MethodServices."
let resourceRoutingId
function as(user, fn) {
    login(user)
    ec.artifactExecution.disableAuthz()
    try {
        return fn()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
function invoke(n, p) {
    try {
        const out = call(n, p) || {},
            error = ec.message.getErrorsString()
        ec.message.clearErrors()
        return Object.assign({}, out, {error})
    } catch (e) {
        ec.message.clearErrors()
        return {error: String(e.message || e)}
    }
}
spec({
    dependsOn: ["ProductsMethodFixtures"],
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
feature("Products method contexts fix the product and omit money from engineer responses", {
    when() {
        return as("catalog.method", () => {
            const c = call(M + "get#MethodContext", {productId: "DEMO_1_1"}),
                e = call(M + "get#BomExplosion", {productId: "DEMO_1_1", quantity: 2}),
                r = call(M + "get#RoutingDetail", {productId: "DEMO_1_1"})
            return {
                c,
                e,
                r,
                cross: invoke(M + "get#MethodContext", {productId: "BOSS_PRD_OWN", productBomId: c.productBomId}),
                foreign: invoke(M + "get#MethodContext", {productId: "BOSS_PRD_OWN"})
            }
        })
    },
    then({c, e, r, cross, foreign}) {
        c.methodAccess.read == true
        c.methodAccess.costRead == false
        c.releaseHistory.length == 2
        e.complete == true
        e.explosionRows.length > 0
        r.releasedOperationRows.length == 1
        !JSON.stringify({c, e, r}).includes("rateAmount")
        !JSON.stringify({c, e, r}).includes("actualCost")
        cross.error.includes("does not belong")
        foreign.error.includes("not available")
    }
})
// Methods are edited in Manufacturing only: Products shows them read only, and offers the record in Manufacturing to a user who
// may change it there and open it
feature("Products shows methods read only and offers Manufacturing to who may edit there", {
    when() {
        const context = (user, appRoot, organizationPartyId) =>
            as(user, () => call(M + "get#MethodContext", {productId: "DEMO_1_1", appRoot, organizationPartyId}))
        return {
            engineer: context("catalog.method", "Products"),
            approver: context("catalog.method.approve", "Products"),
            reader: context("catalog.method.read", "Products"),
            // the administrator works in every organization: the method's is chosen
            admin: context("john.doe", "Products", "ORG_ZIZI_RETAIL"),
            manufacturing: context("manufacturing.method", "Manufacturing")
        }
    },
    then({engineer, approver, reader, admin, manufacturing}) {
        engineer.methodAccess.read == true
        engineer.methodAccess.edit == false
        engineer.methodAccess.manufacturingBom == true
        approver.methodAccess.approve == false
        approver.methodAccess.manufacturingRouting == true
        reader.methodAccess.read == true
        reader.methodAccess.manufacturingBom == false
        reader.methodAccess.manufacturingRouting == false
        admin.productBomId != null
        admin.methodAccess.edit == false
        admin.methodAccess.resources == false
        admin.methodAccess.manufacturingBom == true
        admin.methodAccess.manufacturingRouting == true
        manufacturing.methodAccess.edit == true
        manufacturing.methodAccess.manufacturingBom == null
    }
})
feature("Products administrators retain all Products grants without method, resource or stock writes", {
    when() {
        return as("catalog.admin", () => ({
            context: call(M + "get#MethodContext", {productId: "BOSS_PRD_OWN"}),
            write: invoke(M + "store#Bom", {productId: "BOSS_PRD_OWN", changeReason: "Refused"}),
            rate: invoke(M + "store#WorkCenterRate", {
                productId: "BOSS_PRD_OWN",
                facilityId: "ZIRET_WH",
                rateAmount: 999,
                changeReason: "Refused"
            })
        }))
    },
    then({context, write, rate}) {
        context.methodAccess.read == false
        context.bomRows.length == 0
        write.error.includes("Manufacturing")
        rate.error.includes("Manufacturing")
    }
})
feature("routing resource summaries distinguish current drafts from retained releases and respect time visibility", {
    when() {
        const R = "mantle.work.RoutingServices.", productId = "DEMO_1_1",
            assetProductId = "PRD_ROUTING_RESOURCE_EQUIP", hiddenProductId = "PRD_ROUTING_RESOURCE_HIDDEN",
            skillTypeEnumId = "PRD_ROUTING_RESOURCE_SKILL"
        as("john.doe", () => {
            call("create#mantle.product.Product", {productId: assetProductId, productName: "Review tooling",
                productTypeEnumId: "PtAsset", ownerPartyId: "ORG_ZIZI_RETAIL", amountUomId: "OTH_ea"})
            call("create#moqui.basic.Enumeration", {enumId: skillTypeEnumId, enumTypeId: "SkillType", description: "Review assembly skill"})
            call("create#mantle.product.Product", {productId: hiddenProductId, productName: "FOREIGN_RESOURCE_LABEL_SENTINEL",
                productTypeEnumId: "PtAsset", ownerPartyId: "ORG_ZIZI_RETAIL", amountUomId: "OTH_ea"})
        })
        const operation = as("catalog.method", () => {
            resourceRoutingId = call(R + "store#Routing", {organizationPartyId: "ORG_ZIZI_RETAIL",
                workEffortName: "Resource readback", changeReason: "Resource readback fixture"}).routing.workEffortId
            const op = call(R + "store#RoutingOperation", {workEffortId: resourceRoutingId,
                workEffortName: "Resource operation", timeUomId: "TF_min", methodBatchQuantity: 1,
                methodQuantityUomId: "OTH_ea", methodWorkCenterId: "BOSS_MFG_LINE_A",
                changeReason: "Resource operation fixture"}).operationWorkEffortId
            call(R + "store#RoutingResource", {operationWorkEffortId: op, assetProductId,
                estimatedQuantity: 2, estimatedDuration: 30, changeReason: "Released equipment requirement"})
            call(R + "store#RoutingResource", {operationWorkEffortId: op, skillTypeEnumId,
                estimatedNumPeople: 1, estimatedDuration: 12, changeReason: "Released skill requirement"})
            call(R + "store#RoutingResource", {operationWorkEffortId: op, assetProductId: hiddenProductId,
                estimatedQuantity: 1, estimatedDuration: 7, changeReason: "Reference before owner changes"})
            return op
        })
        // methods are released in Manufacturing (Products shows them read only)
        const releasedView = as("manufacturing.methodapprove", () => {
            const current = call(R + "get#RoutingDetail", {workEffortId: resourceRoutingId})
            // TUI posts its rendered snapshot date as a hidden screen parameter. After a write it must show current data.
            const saved = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("tui")
                .render("apps/Manufacturing/Routings/RoutingDetail/releaseRouting", {
                    workEffortId: resourceRoutingId, expectedRevision: current.expectedRevision,
                    asOfDate: new Date(Date.now() - 1000).toISOString(), changeReason: "Retain resource requirements"
                }, "post"), response = JSON.parse(String(saved.output))
            return {status: saved.status, asOfDate: response.screenParameters.asOfDate}
        })
        releasedView.detail = as("catalog.method.approve", () =>
            call(M + "get#RoutingDetail", {productId, workEffortId: resourceRoutingId}))
        as("catalog.method", () => call(R + "store#RoutingResource", {operationWorkEffortId: operation,
            assetProductId, estimatedQuantity: 3, estimatedDuration: 45, changeReason: "Next equipment requirement"}))
        as("john.doe", () => call("update#mantle.product.Product", {productId: hiddenProductId, ownerPartyId: "ORG_ZIZI_SERVICES"}))
        const parameters = {productId, workEffortId: resourceRoutingId}
        return {releasedView, editor: as("catalog.method", () => call(M + "get#RoutingDetail", parameters)),
            reader: as("catalog.method.read", () => call(M + "get#RoutingDetail", parameters))}
    },
    then({releasedView, editor, reader}) {
        releasedView.status == 200
        releasedView.asOfDate == ""
        releasedView.detail.releasedOperationRows.length == 1
        releasedView.detail.releasedOperationRows[0].workEffortName == "Resource operation"
        editor.operationRows[0].resourcesText.includes("Review tooling")
        editor.operationRows[0].resourcesText.includes("× 3")
        editor.operationRows[0].resourcesText.includes("Review assembly skill")
        editor.releasedOperationRows[0].resourcesText.includes("× 2")
        editor.operationRows[0].resourceDurationsText.includes("45")
        editor.releasedOperationRows[0].resourceDurationsText.includes("30")
        editor.operationRows[0].resourceDurationsText.includes("min")
        reader.operationRows[0].resourcesText.includes("Review tooling")
        reader.operationRows[0].resourceDurationsText == ""
        reader.releasedOperationRows[0].resourceDurationsText == ""
        !editor.operationRows[0].resourcesText.includes("FOREIGN_RESOURCE_LABEL_SENTINEL")
        !reader.releasedOperationRows[0].resourcesText.includes("FOREIGN_RESOURCE_LABEL_SENTINEL")
    }
})
// each screen once in qvt; in tui the two with tui templates of their own, BOM (Shared/BillOfMaterialsDetail.xml) and
// RoutingDetail, and RoutingDetail in html too, where its reader's durations are withheld; the other screens' html and tui
// renders are the acceptance ProductsMethodScreens
const paths = ["BOM", "BOM/BillOfMaterialsExplosion", "BOM/BillOfMaterialsCompare", "BOM/WhereUsed", "BOM/RoutingDetail"]
feature("Manufacturing owned #path renders in Products read only in #mode", {
    where: paths
        .map(path => ({path, mode: "qvt"}))
        .concat([{path: "BOM", mode: "tui"}, {path: "BOM/RoutingDetail", mode: "html"}, {path: "BOM/RoutingDetail", mode: "tui"}]),
    expect({path, mode}) {
        const user = path === "BOM/RoutingDetail" && mode === "html" ? "catalog.method.read" : "catalog.method.walk"
        const result = as(user, () => {
            const c = call(M + "get#MethodContext", {productId: "DEMO_1_1"})
            return ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render(
                    "Products/Product360/" + path,
                    {
                        productId: "DEMO_1_1",
                        leftDate: new Date(Number(String(c.releaseHistory[1].fromDate))).toISOString(),
                        rightDate: new Date(Number(String(c.releaseHistory[0].fromDate))).toISOString(),
                        workEffortId: path === "BOM/RoutingDetail" ? resourceRoutingId : null,
                        lastStandalone: "-2"
                    },
                    null
                )
        })
        if (result.errorMessages.length) log.warn(result.errorMessages.join(" | "))
        result.status == 200
        result.errorMessages.length == 0
        !/Error rendering|Exception in render/.test(result.output)
        !result.output.includes("actualCost")
        // read only for a method engineer and approver: methods are edited in Manufacturing, which the walk's user is offered
        // on the BOM tab, and the reader is not
        const offered = ["Import legacy components", "Approve method", "New routing", "Add operation"]
        offered.filter(action => result.output.includes(action)).join(", ") == ""
        if (user === "catalog.method.read") !result.output.includes("Edit in Manufacturing")
        if (path === "BOM" && mode === "qvt") result.output.includes("Edit in Manufacturing")
        if (path === "BOM/RoutingDetail" && resourceRoutingId) {
            result.output.includes("Review tooling")
            result.output.includes("Review assembly skill")
            if (mode === "html") !result.output.includes("Resource durations")
            else result.output.includes("Resource durations")
            // the released operations and the draft as lanes, in the browser and the terminal; read only here
            if (mode === "qvt") {
                result.output.includes("ReleasedRoutingOperations_views")
                result.output.includes("NextRoutingOperations_views")
                result.output.includes("No work center")
            } else if (mode === "html") !result.output.includes("NextRoutingOperations")
            !result.output.includes("placeOperation")
            !result.output.includes("LanesReason")
        }
    }
})
feature("parent screen actions never replace submitted BOM or routing optimistic tokens", {
    when() {
        return as("manufacturing.method", () => {
            const c = call(M + "get#MethodContext", {productId: "DEMO_1_1", appRoot: "Manufacturing"}),
                route = call(M + "get#RoutingDetail", {productId: "DEMO_1_1", appRoot: "Manufacturing"}),
                out = []
            for (const [path, parameters] of [
                ["saveHeader", {productBomId: c.productBomId, bomName: "Refused stale method"}],
                ["RoutingDetail/saveOperation", {workEffortId: route.workEffortId, workEffortName: "Refused stale operation"}]
            ]) {
                ec.message.clearErrors()
                const rendered = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Manufacturing.xml")
                    .render(
                        "BillsOfMaterials/BillOfMaterialsDetail/" + path,
                        Object.assign(
                            {
                                productId: "DEMO_1_1",
                                productBomId: c.productBomId,
                                expectedRevision: "stale",
                                changeReason: "Stale transition probe"
                            },
                            parameters
                        ),
                        "post"
                    )
                out.push(rendered.errorMessages.join(" | "))
                ec.message.clearErrors()
            }
            return {out}
        })
    },
    then({out}) {
        out.length == 2
        out.every(e => e.includes("changed"))
    }
})
feature("method files and record links keep owner permissions inside generic Commons callbacks", {
    when() {
        const c = as("catalog.method", () => call(M + "get#MethodContext", {productId: "DEMO_1_1"})),
            record = {recordEntityName: "mantle.product.bom.ProductBom", recordId: c.productBomId}
        const file = as("catalog.method", () =>
            call("mantle.product.BomServices.create#ProductBomContent", {
                productBomId: c.productBomId,
                contentText: "Method evidence",
                filename: "method.txt"
            })
        )
        const reader = as("catalog.method.read", () => call("ironstone.shared.RecordFilesServices.get#RecordFiles", record)),
            denied = as("catalog.method.read", () =>
                invoke(
                    "ironstone.shared.RecordFilesServices.upload#RecordFile",
                    Object.assign({}, record, {contentFile: [{name: "refused.txt"}]})
                )
            )
        // a method opens where its user works on it: Manufacturing for the engineer, Products for the reader
        const linkOf = user =>
                as(user, () =>
                    call("ironstone.commons.PaletteServices.get#RecordLink", {
                        recordEntityName: record.recordEntityName,
                        id: c.productBomId
                    })
                ),
            link = linkOf("catalog.method.read"),
            engineerLink = linkOf("catalog.method"),
            hidden = as("catalog.admin", () =>
                call("ironstone.commons.PaletteServices.get#RecordLink", {
                    recordEntityName: record.recordEntityName,
                    id: c.productBomId
                })
            )
        return {file, reader, denied, link, engineerLink, hidden}
    },
    then({file, reader, denied, link, engineerLink, hidden}) {
        file.productBomContentId != null
        reader.canUpload == false
        reader.fileCount >= 1
        denied.error.includes("may not add")
        link.url.includes("/Product360/BOM?")
        engineerLink.url.includes("/Manufacturing/BillsOfMaterials/BillOfMaterialsDetail?")
        hidden.url == null
    }
})
