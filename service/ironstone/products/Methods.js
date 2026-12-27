// Products context for Manufacturing-owned methods. All writes still pass the owner's independent guards.
// Each invocation keeps its app route local, including nested catalog reads (ProductsLib.forCall).
function run(op, parameters) {
    const lib = ec.resource.script("component://mr-boss/service/ironstone/products/ProductsLib.js"),
        local = lib.forCall(parameters.appRoot),
        policy = ec.resource.script("component://mr-mantle/service/mantle/product/MethodPolicy.js"),
        {rows, rowsIn, map, dateText} = lib
    const S = "mantle.product.BomServices.",
        R = "mantle.work.RoutingServices.",
        // the lane of a routing's operations with no work center, and the most work centers drawn as empty lanes
        NO_CENTER = "_NONE_",
        MAX_LANES = 12
    const call = (name, p = {}) => policy.call(name, p)
    // The product, its method organization and BOM, and the user's method access: what a write needs to be authorized.
    function method(p) {
        if (!local.access().capabilities.read) throw new Error("Catalog read access is required")
        // a routing on its own (Manufacturing's Routings, RoutingDetail with no product): its organization's method access
        if (!p.productId && !p.productBomId && p.workEffortId) return routingMethod(p)
        let productId = p.productId,
            detail = null
        if (p.productBomId) {
            detail = call(S + "get#BomDetail", {productBomId: p.productBomId, asOfDate: p.asOfDate})
            if (productId && productId !== detail.productBom.productId) throw new Error(ec.l10n.localize("BOM does not belong to this product"))
            productId = detail.productBom.productId
        }
        const product = local.readableProduct(productId)
        if (!product) throw new Error(ec.l10n.localize("Product is not available"))
        const access = policy.capabilities(),
            found = {product, productId, access, detail, bomRows: [], kit: product.productTypeEnumId === "PtPickAssembly"}
        if (!access.read) return found
        found.organizationPartyId = policy.scope(
            Object.assign({}, p, {organizationPartyId: detail?.productBom.organizationPartyId || p.organizationPartyId})
        ).organizationPartyId
        if (!found.kit) {
            found.bomRows = call(S + "find#Boms", {
                organizationPartyId: found.organizationPartyId,
                productId,
                asOfDate: p.asOfDate
            }).bomRows
            // the product's MAIN method when it has one (as Mantle's cost roll-up picks), else its first
            const opened = found.bomRows.find(row => row.methodCode === "MAIN") || found.bomRows[0]
            if (!detail && opened)
                found.detail = call(S + "get#BomDetail", {productBomId: opened.productBomId, asOfDate: p.asOfDate})
        }
        found.productBomId = found.detail?.productBom.productBomId || null
        found.workEffortId = p.workEffortId || found.detail?.productBom.routingWorkEffortId || null
        return found
    }
    function routingMethod(p) {
        const routing = lib.one("mantle.work.effort.WorkEffort", {workEffortId: p.workEffortId})
        if (!routing || routing.purposeEnumId !== "WepRouting") throw new Error(ec.l10n.localize("Routing is not available"))
        const access = policy.capabilities(),
            found = {
                product: null,
                productId: null,
                access,
                detail: null,
                bomRows: [],
                kit: false,
                workEffortId: routing.workEffortId
            }
        if (access.read) found.organizationPartyId = policy.scope({organizationPartyId: routing.ownerPartyId}).organizationPartyId
        return found
    }
    function requireAccess(found, need = "read") {
        if (!found.access.read || !found.access[need]) throw new Error("Manufacturing " + need + " authority is required")
        return found
    }
    // The method access a screen shows (the answer of a view, once the owner's details are merged in). Methods are edited in
    // Manufacturing only: under another app (Products' and Purchasing's BOM tab) they show read only, and a user who may change
    // them is offered the same record in Manufacturing when they may open it there (manufacturingBom, manufacturingRouting).
    function shown(result) {
        const access = result?.methodAccess
        if (!access || local.access().appRoot === "Manufacturing") return result
        const writer = access.edit || access.approve || access.resources,
            app = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")
        result.methodAccess = Object.assign({}, access, {
            edit: false,
            approve: false,
            resources: false,
            manufacturingBom: !!writer && app.mayOpen("Manufacturing/BillsOfMaterials/BillOfMaterialsDetail"),
            manufacturingRouting: !!writer && app.mayOpen("Manufacturing/Routings/RoutingDetail")
        })
        return result
    }
    // The screen context of the method screens: the method with its edit defaults, options and the rows to show.
    function context(p, found = method(p)) {
        const {product, productId, access, detail} = found,
            amountUomId = product?.amountUomId || "OTH_ea",
            out = {
                appRoot: local.access().appRoot,
                product: product ? map(product) : null,
                productId,
                methodAccess: access,
                productBomId: p.productBomId || null,
                bomRows: [],
                bomItemRows: [],
                draftItemRows: [],
                releaseHistory: [],
                bomHeader: {baseQuantity: 1, quantityUomId: amountUomId, methodCode: "MAIN", isPhantom: "N"},
                bomItemEdit: {
                    quantity: 1,
                    quantityUomId: amountUomId,
                    scrapFactor: 0,
                    roleEnumId: "BmirConsume",
                    sequenceNum: 10
                },
                methodMessage: !access.read
                    ? ec.l10n.localize("Manufacturing method access is required.")
                    : found.kit
                      ? ec.l10n.localize("Kits use dated Kit components. Their usage is shown read only.")
                      : ""
            }
        if (!access.read) return out
        Object.assign(out, {organizationPartyId: found.organizationPartyId, kit: found.kit, bomRows: found.bomRows})
        if (detail) {
            const selected = p.selectedBomItemId
                ? [...detail.draftItemRows, ...detail.bomItemRows].find(row => row.bomItemId === p.selectedBomItemId)
                : null
            Object.assign(out, detail, {
                productId,
                productBomId: found.productBomId,
                bomHeader: Object.assign({}, detail.productBom, {changeReason: ""}),
                bomItemEdit: Object.assign({}, out.bomItemEdit, selected || {})
            })
            out.bomItemEdit.componentProductId = out.bomItemEdit.productId || ""
            delete out.bomItemEdit.productId
            out.bomItemEdit.changeReason = ""
            out.bomExpectedRevision = detail.expectedRevision
            delete out.expectedRevision
        }
        out.workEffortId = found.workEffortId
        out.routingOptions = call(R + "find#Routings", {organizationPartyId: out.organizationPartyId}).routingRows.map(
            routing => ({
                value: routing.workEffortId,
                label: routing.workEffortName || routing.workEffortId
            })
        )
        // the operations of the method's routing by name, for the one that uses a component, and those the lines have
        const standing = out.bomHeader.routingWorkEffortId
                ? rows("mantle.work.method.WorkEffortAndMethod", {
                      parentWorkEffortId: out.bomHeader.routingWorkEffortId,
                      purposeEnumId: "WepRoutingTask"
                  }).filter(row => row.removed !== "Y")
                : [],
            inRouting = new Set(standing.map(row => row.workEffortId)),
            itemRows = [...out.bomItemRows, ...out.draftItemRows],
            others = itemRows.map(row => row.operationWorkEffortId).filter(id => id && !inRouting.has(id)),
            bySequence = (a, b) => Number(a.sequenceNum || 0) - Number(b.sequenceNum || 0)
        out.operationOptions = rowsIn("mantle.work.effort.WorkEffort", "workEffortId", [...inRouting])
            .sort(bySequence)
            .concat(rowsIn("mantle.work.effort.WorkEffort", "workEffortId", [...new Set(others)]))
            .map(row => ({
                value: row.workEffortId,
                label: inRouting.has(row.workEffortId) ? row.sequenceNum + " " + row.workEffortName : row.workEffortName
            }))
        const operationLabels = new Map(out.operationOptions.map(option => [option.value, option.label]))
        for (const row of itemRows)
            row.operationText = operationLabels.get(row.operationWorkEffortId) || row.operationWorkEffortId || ""
        const facilities = rows("mantle.facility.Facility", {ownerPartyId: out.organizationPartyId}),
            centers = new Set(
                rowsIn(
                    "mantle.work.production.WorkCenter",
                    "facilityId",
                    facilities.map(f => f.facilityId)
                ).map(c => c.facilityId)
            )
        out.facilityOptions = facilities.map(facility => ({
            value: facility.facilityId,
            label: facility.facilityName || facility.facilityId
        }))
        out.centerOptions = out.facilityOptions.filter(option => centers.has(option.value))
        const usedUnits = [
            "OTH_ea",
            "TF_hr",
            "TF_min",
            "LEN_m",
            "WT_kg",
            product?.amountUomId,
            detail?.productBom.quantityUomId,
            ...(detail?.bomItemRows || []).map(row => row.quantityUomId),
            ...(detail?.draftItemRows || []).map(row => row.quantityUomId)
        ]
        const units = rowsIn("moqui.basic.Uom", "uomId", usedUnits)
        out.unitOptions = units.map(uom => ({value: uom.uomId, label: uom.description || uom.uomId}))
        out.skillOptions = lib.enumOptions("SkillType")
        // a new rate is in the organization's default price currency (for a user who may read pricing), else the user's
        const capabilities = local.access().capabilities,
            pricing =
                capabilities.priceRead || capabilities.supplierPriceRead || capabilities.catalogAdmin
                    ? call("mantle.product.PriceServices.get#PricingSettings", {organizationPartyId: out.organizationPartyId})
                          .settings || {}
                    : {}
        out.rateSettings = {
            priceUomId: pricing.defaultCurrencyUomId || ec.user.userAccount?.currencyUomId || null,
            componentTypeEnumId: "PccLabor",
            approve: false
        }
        out.currencyOptions = rows("moqui.basic.Uom", {uomTypeEnumId: "UT_CURRENCY_MEASURE"}).map(uom => ({
            value: uom.uomId,
            label: uom.uomId
        }))
        out.releaseOptions = out.releaseHistory.map(release => ({
            value: release.methodReleaseDecisionId,
            label: dateText(release.fromDate) + " · " + release.changeReason
        }))
        out.leftReleaseId =
            p.leftReleaseId ||
            out.releaseHistory[1]?.methodReleaseDecisionId ||
            out.releaseHistory[0]?.methodReleaseDecisionId ||
            null
        out.rightReleaseId = p.rightReleaseId || out.releaseHistory[0]?.methodReleaseDecisionId || null
        // names for the rows' products, units and approvers, each read in one query
        const all = [...out.bomItemRows, ...out.draftItemRows, ...out.releaseHistory],
            productNames = new Map(
                rowsIn(
                    "mantle.product.Product",
                    "productId",
                    all.map(row => row.productId)
                ).map(row => [row.productId, row.productName])
            ),
            unitNames = new Map(units.map(uom => [uom.uomId, uom.description])),
            userNames = new Map(
                rowsIn(
                    "moqui.security.UserAccount",
                    "userId",
                    all.map(row => row.approvedByUserId)
                ).map(user => [user.userId, user.userFullName])
            )
        for (const row of all.filter(row => row.quantityUomId && !unitNames.has(row.quantityUomId)))
            unitNames.set(row.quantityUomId, null)
        const dated = list =>
            list.map(row =>
                Object.assign({}, map(row), {
                    fromDateText: row.fromDate ? dateText(row.fromDate) : "Draft",
                    thruDateText: dateText(row.thruDate),
                    productName: row.productId ? productNames.get(row.productId) || row.productId : null,
                    quantityUomText: row.quantityUomId ? unitNames.get(row.quantityUomId) || row.quantityUomId : null,
                    approverText: row.approvedByUserId ? userNames.get(row.approvedByUserId) || row.approvedByUserId : null,
                    roleText: row.roleEnumId === "BmirByproduct" ? "By-product" : "Consume"
                })
            )
        out.bomItemRows = dated(out.bomItemRows)
        out.draftItemRows = dated(out.draftItemRows)
        out.releaseHistory = dated(out.releaseHistory)
        out.asOfDate = p.asOfDate ? dateText(p.asOfDate) : null
        // the record header: its caption facts and a state chip
        const bom = out.productBom
        out.methodFactsText = [
            bom && "Base " + String(bom.baseQuantity ?? 1) + " " + (unitNames.get(bom.quantityUomId) || bom.quantityUomId || ""),
            bom?.routingWorkEffortId &&
                "Routing " +
                    (out.routingOptions.find(option => option.value === bom.routingWorkEffortId)?.label ||
                        bom.routingWorkEffortId),
            out.asOfDate && "At " + out.asOfDate
        ]
            .filter(Boolean)
            .join(" · ")
        out.methodState = found.kit
            ? null
            : !bom
              ? {text: "No method", color: "grey"}
              : out.draftItemRows.length
                ? {
                      text: out.draftItemRows.length + " draft " + (out.draftItemRows.length === 1 ? "change" : "changes"),
                      color: "warning"
                  }
                : out.releaseHistory.length
                  ? {text: ec.l10n.localize("Released"), color: "positive"}
                  : {text: ec.l10n.localize("Not released"), color: "grey"}
        return out
    }
    function storeBom(p) {
        const found = requireAccess(method(p), "edit"),
            out = call(
                S + "store#Bom",
                Object.assign({}, p, {
                    productId: found.productId,
                    productBomId: p.productBomId || null,
                    organizationPartyId: found.organizationPartyId
                })
            )
        return {productBomId: out.productBom.productBomId, productId: found.productId}
    }
    function storeItem(p) {
        const found = requireAccess(method(p), "edit")
        if (!found.productBomId) throw new Error(ec.l10n.localize("Create or select a BOM first"))
        if (
            p.bomItemId &&
            !rows("mantle.product.bom.ProductBomItem", {productBomId: found.productBomId}).some(
                row => row.productBomItemId === p.bomItemId
            )
        )
            throw new Error(ec.l10n.localize("BOM item is not in this product method"))
        const out = call(
            S + "store#BomItem",
            Object.assign({}, p, {productBomId: found.productBomId, productId: p.componentProductId})
        )
        return {productBomId: found.productBomId, productId: found.productId, bomItemId: out.bomItemId}
    }
    // A Mantle method service for the product's method, with the product, BOM, organization and routing fixed.
    function native(p, name, found) {
        const out = call(
            name,
            Object.assign({}, p, {
                productId: found.productId,
                productBomId: found.productBomId,
                organizationPartyId: found.organizationPartyId,
                workEffortId: p.workEffortId || found.workEffortId
            })
        )
        return Object.assign(out, {
            productId: found.productId,
            productBomId: out.productBom?.productBomId || found.productBomId,
            workEffortId: out.routing?.workEffortId || p.workEffortId || found.workEffortId
        })
    }
    // A method report merged into the screen context; a failure becomes a finding and the report stays readable.
    function report(p, name) {
        const found = requireAccess(method(p)),
            c = context(p, found)
        if (!c.productBomId && name !== S + "get#BomWhereUsed")
            return Object.assign(c, {
                findings: [],
                reportMessage: ec.l10n.localize("Create and release a method before running this report."),
                explosionRows: [],
                comparisonRows: [],
                whereUsedRows: []
            })
        ec.message.pushErrors()
        try {
            const args = Object.assign({}, p)
            if (name === S + "compare#BomDates") {
                const left = c.releaseHistory.find(r => r.methodReleaseDecisionId === c.leftReleaseId),
                    right = c.releaseHistory.find(r => r.methodReleaseDecisionId === c.rightReleaseId)
                if ((p.leftReleaseId && !left) || (p.rightReleaseId && !right))
                    throw new Error(ec.l10n.localize("Choose approvals from this method"))
                args.leftDate = p.manualLeftDate || (p.leftReleaseId ? left?.fromDate : p.leftDate || left?.fromDate)
                args.rightDate = p.manualRightDate || (p.rightReleaseId ? right?.fromDate : p.rightDate || right?.fromDate)
            }
            const result = Object.assign(c, native(args, name, found))
            for (const field of ["manualLeftDate", "manualRightDate"]) result[field] = p[field] ? dateText(p[field]) : null
            if (result.comparisonRows)
                result.comparisonRows = result.comparisonRows.map(r =>
                    Object.assign({}, r, {
                        beforeProductId: r.left?.productId || "",
                        beforeQuantity: r.left?.quantity,
                        afterProductId: r.right?.productId || "",
                        afterQuantity: r.right?.quantity
                    })
                )
            for (const field of ["asOfDate", "leftDate", "rightDate"]) if (result[field]) result[field] = dateText(result[field])
            return result
        } catch (e) {
            ec.logger.error("Method report " + c.productId + ": " + e)
            return Object.assign(c, {
                complete: false,
                findings: [{recordId: c.productBomId, message: String(e.message || e)}],
                reportMessage: ec.l10n.localize("This report is incomplete. Review its findings."),
                explosionRows: [],
                comparisonRows: [],
                whereUsedRows: []
            })
        } finally {
            ec.message.clearErrors()
            ec.message.popErrors()
        }
    }
    function routing(p) {
        const c = context(p, requireAccess(method(p))),
            out = c.workEffortId
                ? call(R + "get#RoutingDetail", {workEffortId: c.workEffortId, asOfDate: p.asOfDate})
                : {routing: {}, operationRows: [], releasedOperationRows: [], releaseHistory: [], expectedRevision: null}
        if (out.routing.ownerPartyId && out.routing.ownerPartyId !== c.organizationPartyId)
            throw new Error(ec.l10n.localize("Routing belongs to another method organization"))
        const edited =
            [...out.operationRows, ...out.releasedOperationRows].find(o => o.workEffortId === p.selectedOperationId) || {}
        const result = Object.assign(c, out, {
            workEffortId: c.workEffortId,
            operationEdit: Object.assign(
                {
                    methodBatchQuantity: 1,
                    methodQuantityUomId: c.product?.amountUomId || "OTH_ea",
                    timeUomId: "TF_hr",
                    estimatedSetupTime: 0,
                    estimatedWorkTime: 0,
                    methodMachineSetupTime: 0,
                    methodMachineRunTime: 0
                },
                edited,
                {
                    operationWorkEffortId: edited.workEffortId || null,
                    estimatedSetupTime: edited.estimatedSetupTime ?? edited.setupTime ?? 0,
                    estimatedWorkTime: edited.estimatedWorkTime ?? edited.runTime ?? 0,
                    methodMachineSetupTime: edited.methodMachineSetupTime ?? edited.machineSetupTime ?? 0,
                    methodMachineRunTime: edited.methodMachineRunTime ?? edited.machineRunTime ?? 0,
                    methodBatchQuantity: edited.methodBatchQuantity ?? edited.batchQuantity ?? 1,
                    methodQuantityUomId: edited.methodQuantityUomId || edited.quantityUomId || c.product?.amountUomId || "OTH_ea",
                    methodWorkCenterId: edited.methodWorkCenterId || edited.workCenterFacilityId || null,
                    methodWorkCenterNotNeeded: edited.methodWorkCenterNotNeeded || edited.workCenterNotNeeded || null,
                    methodPredecessorIds: edited.methodPredecessorIds || edited.predecessorWorkEffortIds || "",
                    changeReason: ""
                }
            )
        })
        delete result.operationEdit.workEffortId
        result.routingExpectedRevision = out.expectedRevision
        delete result.expectedRevision
        // the routing header: its caption facts and a state chip
        const drafts = out.operationRows.length,
            released = out.releasedOperationRows.length
        result.routingFactsText = c.workEffortId
            ? "Routing " + c.workEffortId + " · " + released + " released " + (released === 1 ? "operation" : "operations")
            : ec.l10n.localize("This method has no routing yet.")
        result.routingState = !c.workEffortId
            ? {text: "No routing", color: "grey"}
            : drafts
              ? {text: drafts + " draft " + (drafts === 1 ? "change" : "changes"), color: "warning"}
              : out.releaseHistory?.length || released
                ? {text: ec.l10n.localize("Released"), color: "positive"}
                : {text: ec.l10n.localize("Not released"), color: "grey"}
        const operations = [...result.operationRows, ...result.releasedOperationRows],
            equipmentIds = [...new Set(operations.flatMap(row => (row.resources || []).map(resource => resource.assetProductId)).filter(Boolean))],
            equipmentNames = new Map(rowsIn("mantle.product.Product", "productId", local.visibleProductIds(equipmentIds))
                .map(product => [product.productId, product.productName || product.productId])),
            skillNames = new Map(c.skillOptions.map(option => [option.value, option.label])),
            resourceLabel = resource => {
                const id = resource.assetProductId || resource.skillTypeEnumId,
                    name = resource.assetProductId ? equipmentNames.get(id) : skillNames.get(id)
                return ec.l10n.localize(resource.kind || "Resource") + ": " + (name && name !== id ? name + " (" + id + ")" : id)
            },
            described = row => {
                const resources = row.resources || [],
                    unit = {TF_min: "min", TF_hr: "h"}[row.timeUomId] ||
                        c.unitOptions.find(option => option.value === row.timeUomId)?.label || row.timeUomId || ""
                return Object.assign({}, row, {
                    notNeededText:
                        (row.methodWorkCenterNotNeeded || row.workCenterNotNeeded) === "Y" ? ec.l10n.localize("Yes") : "",
                    resourcesText: resources.map(resource => {
                        const quantity = resource.assetProductId ? resource.estimatedQuantity : resource.estimatedNumPeople
                        return resourceLabel(resource) + (quantity == null ? "" : " × " + String(quantity))
                    }).join("; "),
                    resourceDurationsText: result.standardTimesShown ? resources.filter(resource => resource.estimatedDuration != null)
                        .map(resource => resourceLabel(resource) + ": " + String(resource.estimatedDuration) + " " + unit).join("; ") : ""
                })
            }
        result.operationRows = result.operationRows.map(described)
        result.releasedOperationRows = result.releasedOperationRows.map(described)
        Object.assign(result, routingLanes(result, (out.nextOperationRows || []).map(described)))
        return result
    }
    // A refusal of the owner's service as one error in its own words, for the lanes that show it beside what they put back.
    function refusedInWords(action) {
        try {
            return action()
        } catch (error) {
            const words = String(error.message || error).split("\n")[0].replace(/^(Error: )+/, "")
            ec.message.clearErrors()
            ec.message.addError(words)
            return {}
        }
    }
    // The operations drawn as lanes (RoutingDetail's two lists): a lane for each work center, one for operations with none. An
    // arrow comes from each predecessor written. Where no operation names one the schedule holds none back, and only the in-process
    // inspections go by the sequence (Mantle ProductionSchedule.js, ProductionQuality.js), so the order is drawn dotted.
    // The draft is drawn as the next release would have it; one who may place its operations gets every work center as a lane.
    function routingLanes(result, next) {
        const labels = new Map(result.facilityOptions.map(option => [option.value, option.label])),
            unitLabels = new Map(result.unitOptions.map(option => [option.value, option.label])),
            timeUnit = id => ({TF_min: "min", TF_hr: "h"})[id] || unitLabels.get(id) || id || "",
            // a quantity without the zeros of its column's scale; none for zero
            number = value =>
                value == null || toDecimal(value).isZero() ? null : String(toDecimal(value)).replace(/\.0+$|(\.\d*?[1-9])0+$/, "$1"),
            timesOf = (setup, run, unit) =>
                [
                    number(setup) && ec.resource.expand("${setup} ${unit} setup", null, {setup: number(setup), unit}),
                    number(run) && ec.resource.expand("${run} ${unit} a batch", null, {run: number(run), unit})
                ]
                    .filter(Boolean)
                    .join(", ")
        const drawn = rows => {
            const operations = rows.map(row => {
                const unit = timeUnit(row.timeUomId),
                    batch = number(row.batchQuantity ?? row.methodBatchQuantity),
                    batchUnit = row.quantityUomId || row.methodQuantityUomId
                return Object.assign({}, row, {
                    operationWorkEffortId: row.workEffortId,
                    laneId: row.workCenterFacilityId || row.methodWorkCenterId || NO_CENTER,
                    previous: String(row.predecessorWorkEffortIds || row.methodPredecessorIds || "")
                        .split(",")
                        .filter(Boolean)
                        .map(id => ({id})),
                    // a row whose standard times are withheld has none of these fields
                    laborText: timesOf(row.setupTime ?? row.estimatedSetupTime, row.runTime ?? row.estimatedWorkTime, unit),
                    machineText: timesOf(
                        row.machineSetupTime ?? row.methodMachineSetupTime,
                        row.machineRunTime ?? row.methodMachineRunTime,
                        unit
                    ),
                    batchText: batch && batch !== "1" ? batch + " " + (unitLabels.get(batchUnit) || batchUnit || "") : "",
                    stateText: row.methodDraft === "Y" ? ec.l10n.localize("Draft") : ec.l10n.localize("As released")
                })
            })
            if (operations.some(row => row.previous.length)) return operations
            let before = [],
                same = []
            for (const row of operations) {
                if (same.length && Number(same[0].sequenceNum || 0) !== Number(row.sequenceNum || 0)) {
                    before = same
                    same = []
                }
                row.previous = before.map(other => ({id: other.workEffortId, style: "dotted"}))
                same.push(row)
            }
            return operations
        }
        const lanesOf = rows => [...new Set(rows.map(row => row.laneId))],
            releasedOperationRows = drawn(result.releasedOperationRows),
            nextOperationRows = drawn(next),
            mayPlace = !!result.methodAccess.edit && !!result.placeAllowed && local.access().appRoot === "Manufacturing",
            centers = result.centerOptions.map(option => option.value),
            used = lanesOf(nextOperationRows)
        let nextLanes = used
        if (mayPlace)
            nextLanes = [...new Set([...used.filter(id => id !== NO_CENTER), ...(centers.length > MAX_LANES ? [] : centers), NO_CENTER])]
        const isOrder = rows => rows.some(row => row.previous.some(from => from.style))
        return {
            releasedOperationRows,
            nextOperationRows,
            releasedLanes: lanesOf(releasedOperationRows),
            nextLanes,
            laneLabels: Object.assign(
                Object.fromEntries([...lanesOf(releasedOperationRows), ...nextLanes].map(id => [id, labels.get(id) || id])),
                {[NO_CENTER]: ec.l10n.localize("No work center")}
            ),
            releasedOrderOnly: isOrder(releasedOperationRows),
            nextOrderOnly: isOrder(nextOperationRows),
            otherCentersHidden: mayPlace && centers.length > MAX_LANES,
            mayPlace
        }
    }
    function execute(op, p) {
        p = lib.blankToNull(p, [
            "productBomId",
            "workEffortId",
            "bomItemId",
            "operationWorkEffortId",
            "componentProductBomId",
            "expectedRevision"
        ])
        if (op === "context") return shown(context(p))
        if (op === "storeBom") return storeBom(p)
        if (op === "storeItem") return storeItem(p)
        if (op === "routing") return shown(routing(p))
        if (op === "explosion") {
            const result = report(p, S + "get#BomExplosion"),
                costAccess = ec.resource.script("component://mr-mantle/service/mantle/product/CostPolicy.js").capabilities()
            result.canCostRead = costAccess.read
            if (costAccess.read && result.productBomId) {
                // A failing cost preview leaves the explosion itself readable, with the failure as a cost finding.
                ec.message.pushErrors()
                try {
                    const cost = call(
                        "mantle.product.CostServices.preview#ProductCostRollup",
                        Object.assign({}, p, {
                            productId: result.productId,
                            productBomId: result.productBomId,
                            organizationPartyId: result.organizationPartyId,
                            transientPreview: true,
                            includePathTotals: true
                        })
                    )
                    result.costFindings = cost.findings
                    result.costSummary = cost.standardCost
                    const totals = cost.pathTotals || {}
                    result.explosionRows = result.explosionRows.map(row =>
                        Object.assign({}, row, {
                            estimatedAmount: totals[row.path] ?? null,
                            costCurrency: cost.standardCost.priceUomId
                        })
                    )
                } catch (e) {
                    ec.logger.error("Explosion cost preview of product " + result.productId + ": " + e)
                    result.costFindings = [{recordId: result.productBomId, message: String(e.message || e)}]
                } finally {
                    ec.message.clearErrors()
                    ec.message.popErrors()
                }
            }
            return shown(result)
        }
        if (op === "compare") return shown(report(p, S + "compare#BomDates"))
        if (op === "whereUsed") return shown(report(p, S + "get#BomWhereUsed"))
        const route = {
            importLegacy: [S + "import#LegacyBom", "edit"],
            validate: [S + "validate#BomDraft"],
            release: [S + "release#BomDraft", "approve"],
            storeRouting: [R + "store#Routing", "edit"],
            storeOperation: [R + "store#RoutingOperation", "edit"],
            storeResource: [R + "store#RoutingResource", "edit"],
            validateRouting: [R + "validate#RoutingDraft"],
            releaseRouting: [R + "release#RoutingDraft", "approve"],
            storeCenter: [R + "store#WorkCenter", "resources"],
            // Manufacturing P2: copies into the routing and the engineer's release requests
            copyOperations: [R + "copy#RoutingOperations", "edit"],
            requestRelease: [S + "request#BomRelease", "edit"],
            requestRoutingRelease: [R + "request#RoutingRelease", "edit"],
            storeRate: [R + "store#WorkCenterRate", "resources"]
        }
        if (!route[op]) throw new Error("Unknown method operation " + op)
        const [name, need] = route[op]
        if (op === "storeOperation") return refusedInWords(() => native(p, name, requireAccess(method(p), need)))
        const found = requireAccess(method(p), need || "read")
        // a routing stored with no workEffortId is a new one (RoutingDetail's New routing), never the method's routing
        if (op === "storeRouting" && !p.workEffortId) found.workEffortId = null
        return native(p, name, found)
    }
    return execute(op, parameters)
}
;({execute: run})
