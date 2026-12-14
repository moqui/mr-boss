// Products view of Warehouse-owned inventory and policy. Quantities are scoped before they enter a response.
// Each invocation keeps its app route local, including nested catalog reads (ProductsLib.forCall).
function run(op, parameters) {
    const lib = ec.resource.script("component://mr-boss/service/ironstone/products/ProductsLib.js"),
        local = lib.forCall(parameters.appRoot),
        {one, rows, rowsIn, map, ms, dateText} = lib
    const P = "mantle.product.",
        F = "mantle.facility.",
        W = F + "WarehousePolicyServices."
    const call = (name, p = {}) => local.call(name, p, {sys: true, strict: true})
    const fieldLabels = {
        lotRequired: ec.l10n.localize("Lot required"),
        serialRequired: ec.l10n.localize("Serial required"),
        expiryBlock: ec.l10n.localize("Block expired stock"),
        serialPattern: ec.l10n.localize("Serial pattern"),
        lotPattern: ec.l10n.localize("Lot pattern"),
        shelfLifeDays: ec.l10n.localize("Shelf life in days"),
        nearExpiryDays: ec.l10n.localize("Near-expiry warning days"),
        minimumRemainingShelfLifeDays: ec.l10n.localize("Minimum remaining shelf life")
    }
    // The product, the authorized facilities (those of internal organizations the user may read) and the one in focus.
    function context(p) {
        const shared = local.access(),
            capabilities = shared.capabilities,
            product = local.readableProduct(p.productId)
        if (!product) throw new Error(ec.l10n.localize("Product is not available"))
        const internal = new Set(rows("mantle.party.PartyRole", {roleTypeId: "OrgInternal"}).map(role => role.partyId)),
            owners = capabilities.systemAdmin ? [...internal] : shared.ownerPartyIds.filter(id => internal.has(id))
        // Warehouse's mount: the user's Warehouse facilities (facilityIds of its get#SharedContext branch, null for every one);
        // Customer Service's: the customer-serving facilities (impl-customer-service P3); Commerce's: its stores' facilities;
        // Sales': the selling organizations' facilities (impl-sales P7).
        const warehouseRoot = shared.appRoot === "Warehouse"
        // Maintenance's (impl-maintenance P9, F67): the facilities of its scope that hold stock.
        const scopedRoot =
            warehouseRoot ||
            shared.appRoot === "CustomerService" ||
            shared.appRoot === "Sales" ||
            shared.appRoot === "Commerce" ||
            shared.appRoot === "Maintenance"
        let facilities =
            scopedRoot && shared.facilityIds != null
                ? rowsIn(F + "Facility", "facilityId", shared.facilityIds)
                : rowsIn(F + "Facility", "ownerPartyId", owners)
        if (p.organizationPartyId && !p.facilityId)
            facilities = facilities.filter(row => row.ownerPartyId === p.organizationPartyId)
        const facility = p.facilityId
            ? facilities.find(row => row.facilityId === p.facilityId)
            : facilities.find(row => row.facilityTypeEnumId === "FcTpWarehouse") || facilities[0]
        if (p.facilityId && !facility) throw new Error(ec.l10n.localize("Facility is not available"))
        const organizationPartyId =
            facility?.ownerPartyId || p.organizationPartyId || shared.activeOrganizationPartyId || shared.organizationPartyIds[0]
        if (organizationPartyId && !capabilities.systemAdmin && !shared.ownerPartyIds.includes(organizationPartyId))
            throw new Error(ec.l10n.localize("Stock organization is not available"))
        return {
            appRoot: shared.appRoot,
            facilities,
            owners,
            product: map(product),
            productId: p.productId,
            stockable: ["PtAsset", "PtDigitalAsset", "PtAssetUse", "PtPickAssembly"].includes(product.productTypeEnumId),
            facility: facility ? map(facility) : null,
            facilityId: facility?.facilityId || null,
            organizationPartyId,
            facilityOptions: facilities.map(row => ({
                value: row.facilityId,
                label: (row.facilityName || row.facilityId) + " · " + row.ownerPartyId
            })),
            warehouseRoot,
            canPlan: !!(capabilities.stockPlan || capabilities.stockManage),
            costRead: !!capabilities.costRead
        }
    }
    // The facilities of these that the owners' shipped transfers carrying the product are on their way to.
    function transitFacilityIds(focus, facilityIds) {
        const shipped = rows("mantle.shipment.Shipment", {shipmentTypeEnumId: "ShpTpTransfer", statusId: "ShipShipped"})
            .filter(row => focus.owners.includes(row.toPartyId))
            .map(row => row.shipmentId)
        const carrying = new Set(
            rowsIn("mantle.product.issuance.AssetIssuance", "shipmentId", shipped)
                .filter(row => row.productId === focus.productId)
                .map(row => row.shipmentId)
        )
        return rowsIn("mantle.shipment.ShipmentRouteSegment", "shipmentId", [...carrying])
            .map(row => row.destinationFacilityId)
            .filter(facilityId => facilityIds.includes(facilityId))
    }
    // Stock in every authorized facility that holds or expects the product, one row per facility, and its lots.
    function stock(p) {
        const focus = context(p),
            checkedAt = ms(ec.user.nowTimestamp),
            empty = message =>
                Object.assign(focus, {stockRows: [], lotRows: [], totals: null, checkedAt, summaryMessage: message})
        if (!focus.stockable) return empty(ec.l10n.localize("This product does not carry stock."))
        if (!focus.facilities.length) return empty(ec.l10n.localize("No authorized stock facility is available."))
        const facilityIds = focus.facilities.map(row => row.facilityId),
            assets = rowsIn("mantle.product.asset.Asset", "facilityId", facilityIds).filter(
                row => row.productId === focus.productId && focus.owners.includes(row.ownerPartyId)
            ),
            openParts = rowsIn("mantle.order.OrderPart", "facilityId", facilityIds).filter(
                row =>
                    focus.owners.includes(row.customerPartyId) &&
                    ["OrderPlaced", "OrderProcessing", "OrderApproved", "OrderSent", "OrderHold"].includes(row.statusId)
            ),
            ordered = new Set(
                rowsIn(
                    "mantle.order.OrderItem",
                    "orderId",
                    openParts.map(row => row.orderId)
                )
                    .filter(row => row.productId === focus.productId)
                    .map(row => row.orderId + ":" + row.orderPartSeqId)
            ),
            // a facility gets a row when it holds the product, expects it on an open purchase, or is the one in focus; in
            // Warehouse, also when a shipped transfer of the product is on its way to it
            used = new Set([
                ...assets.map(row => row.facilityId),
                ...openParts.filter(row => ordered.has(row.orderId + ":" + row.orderPartSeqId)).map(row => row.facilityId),
                ...(focus.warehouseRoot ? transitFacilityIds(focus, facilityIds) : []),
                focus.facilityId
            ]),
            unitText = one("moqui.basic.Uom", {uomId: focus.product.amountUomId})?.description || focus.product.amountUomId,
            // Manufacturing counts held stock by status, each apart: quarantine, on hold and defective (R-MFG-24)
            manufacturingRoot = focus.appRoot === "Manufacturing",
            heldStatuses = {heldQuarantine: "AstQuarantine", heldOnHold: "AstOnHold", heldDefective: "AstDefective"},
            sum = {onHand: 0, reserved: 0, available: 0, held: 0, incoming: 0, transit: 0},
            stockRows = []
        for (const facility of focus.facilities.filter(row => used.has(row.facilityId))) {
            try {
                const out = call(P + "AssetServices.get#ProductStockTotals", {
                        productId: focus.productId,
                        facilityId: facility.facilityId,
                        ownerPartyId: facility.ownerPartyId
                    }),
                    byStatus = out.quantityByStatus || {},
                    heldByStatus = Object.fromEntries(
                        Object.entries(heldStatuses).map(([key, statusId]) => [key, toDecimal(byStatus[statusId] ?? 0)])
                    ),
                    row = {
                        onHand: out.quantityOnHandTotal ?? 0,
                        reserved: out.reservedQuantity ?? 0,
                        available: out.availableToPromiseTotal ?? 0,
                        // Warehouse counts held stock by status, every status but available (a held asset keeps its ATP, F39)
                        held: focus.warehouseRoot
                            ? toDecimal(out.quantityOnHandTotal ?? 0).subtract(out.availableStatusQuantity ?? 0)
                            : manufacturingRoot
                              ? Object.values(heldByStatus).reduce((total, value) => total.add(value), toDecimal(0))
                              : (out.heldQuantity ?? 0),
                        incoming: out.incomingQuantity ?? 0,
                        transit: out.transitQuantity ?? 0
                    }
                for (const key of Object.keys(sum)) sum[key] = toDecimal(sum[key]).add(row[key])
                stockRows.push(
                    Object.assign(
                        {},
                        Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(String(value))])),
                        {
                            productId: focus.productId,
                            facilityId: facility.facilityId,
                            facilityName: facility.facilityName || facility.facilityId,
                            ownerPartyId: facility.ownerPartyId,
                            quantityUomText: unitText,
                            availableStatusOnHand: String(out.availableStatusQuantity ?? 0),
                            heldQuarantine: Number(String(heldByStatus.heldQuarantine)),
                            heldOnHold: Number(String(heldByStatus.heldOnHold)),
                            heldDefective: Number(String(heldByStatus.heldDefective)),
                            focused: facility.facilityId === focus.facilityId
                        }
                    )
                )
            } catch (e) {
                ec.logger.error("Stock of " + focus.productId + " at " + facility.facilityId + " failed: " + e)
            }
        }
        const lots = new Map(
                rowsIn(
                    "mantle.product.asset.Lot",
                    "lotId",
                    assets.map(row => row.lotId)
                ).map(row => [row.lotId, row])
            ),
            names = new Map(focus.facilities.map(row => [row.facilityId, row.facilityName || row.facilityId])),
            byLot = new Map()
        for (const asset of assets.filter(row => row.lotId && toDecimal(row.quantityOnHandTotal ?? 0).compare(0) > 0)) {
            const key = asset.facilityId + ":" + asset.lotId,
                lot = lots.get(asset.lotId),
                row = byLot.get(key) || {
                    lotId: asset.lotId,
                    lotNumber: lot?.lotNumber || asset.lotId,
                    expirationDateText: dateText(lot?.expirationDate, "yyyy-MM-dd"),
                    facilityId: asset.facilityId,
                    facilityName: names.get(asset.facilityId),
                    onHand: toDecimal(0)
                }
            row.onHand = toDecimal(row.onHand).add(asset.quantityOnHandTotal)
            byLot.set(key, row)
        }
        const totals = Object.fromEntries(Object.entries(sum).map(([key, value]) => [key, String(value)]))
        return Object.assign(focus, {
            stockRows,
            lotRows: [...byLot.values()].map(row => Object.assign(row, {onHand: Number(String(row.onHand))})),
            totals,
            // the focused facility's own totals, which the projection checks against
            focusTotals: stockRows.find(row => row.focused) || null,
            checkedAt,
            summaryMessage:
                focus.product.productTypeEnumId === "PtPickAssembly"
                    ? ec.l10n.localize("Kit availability includes assemblies possible from components.")
                    : focus.warehouseRoot
                      ? "Held is stock in any status but available (on hold, quarantine, morgue): it may still count in available to promise. In transit is what shipped transfers still carry here; incoming is what open purchase orders still bring."
                      : manufacturingRoot
                        ? "Held is quarantined, on-hold and defective stock, each apart; production never issues it, so planning cannot count it. Available is what material may be issued from."
                        : "Availability follows each facility’s order-pool rules. Held stock is separate from available stock; incoming is what open purchase orders still bring."
        })
    }
    function projection(p) {
        const focus = context(p),
            now = ms(ec.user.nowTimestamp),
            projectionRows = []
        if (!focus.stockable || !focus.facility)
            return Object.assign(focus, {
                projectionRows,
                projectionAvailable: false,
                projectionMessage: ec.l10n.localize("Choose an authorized stock facility.")
            })
        if (!ec.search.isAvailable())
            return Object.assign(focus, {
                projectionRows,
                projectionAvailable: false,
                projectionMessage: "Search is unavailable; demand and supply projection cannot be read."
            })
        const current = stock(p)
        let fresh = true,
            failed = false
        for (const days of [7, 14, 30]) {
            ec.message.pushErrors()
            try {
                const horizon = new Date(now + days * 86400000).toISOString(),
                    out = call(P + "InventoryReportServices.get#InventoryProjectedInfo", {
                        productIdList: [focus.productId],
                        facilityId: focus.facilityId,
                        organizationPartyId: focus.organizationPartyId,
                        estThruDate: horizon
                    }),
                    info = out.infoByProductId?.[focus.productId]
                if (!info) continue
                const matches =
                    toDecimal(info.quantityOnHandTotalSum ?? 0).compare(current.focusTotals?.availableStatusOnHand ?? 0) === 0
                fresh = fresh && matches
                projectionRows.push({
                    horizonText: ec.l10n.format(new Date(now + days * 86400000), "yyyy-MM-dd"),
                    demand: info.orderNotReserved,
                    consume: info.estRunConsumeRemaining,
                    produce: info.estRunProduceRemaining,
                    incoming: info.prodEstQuantitySum,
                    projected: info.totalProjected,
                    freshness: matches ? ec.l10n.localize("Stock quantity agrees") : ec.l10n.localize("Stock quantity differs")
                })
            } catch (e) {
                failed = true
                ec.logger.error(
                    "Stock projection " + focus.productId + " at " + focus.facilityId + " horizon " + days + " failed: " + e
                )
            } finally {
                ec.message.clearErrors()
                ec.message.popErrors()
            }
        }
        return Object.assign(focus, {
            projectionRows,
            projectionAvailable: projectionRows.length > 0,
            projectionMessage: !projectionRows.length
                ? ec.l10n.localize("No indexed projection is available for this product, facility and owner.")
                : failed || !fresh
                  ? ec.l10n.localize("Projection may be stale or incomplete. Current stock remains available on Summary.")
                  : "Indexed sales demand, production consumption and supply. Stock quantity was checked against current records; projected dates are not promises."
        })
    }
    function policy(p) {
        const focus = context(p)
        if (!focus.facility || !focus.stockable)
            return Object.assign(focus, {
                facilityPolicy: {},
                locationPolicies: [],
                locationOptions: [],
                trackingSettings: {},
                trackingHistory: [],
                trackingSources: [],
                policyMessage: ec.l10n.localize("Choose a stockable product and authorized facility.")
            })
        const facility = call(F + "FacilityServices.get#ProductFacilityPolicy", {
                productId: focus.productId,
                facilityId: focus.facilityId
            }),
            resolved = call(W + "resolve#WarehousePolicy", {
                organizationPartyId: focus.organizationPartyId,
                productId: focus.productId,
                facilityId: focus.facilityId,
                asOfDate: p.asOfDate
            }),
            trackingScope = p.trackingScope === "organization" ? "organization" : "facility",
            edited =
                trackingScope === "facility"
                    ? resolved
                    : call(W + "resolve#WarehousePolicy", {
                          organizationPartyId: focus.organizationPartyId,
                          productId: focus.productId,
                          asOfDate: p.asOfDate
                      })
        const trackingSettings = Object.assign(
            {
                productId: focus.productId,
                facilityId: focus.facilityId,
                organizationPartyId: focus.organizationPartyId,
                trackingScope
            },
            edited.configuredPolicy
        )
        trackingSettings.facilityId = focus.facilityId
        trackingSettings.productId = focus.productId
        trackingSettings.trackingScope = trackingScope
        for (const field of Object.keys(fieldLabels)) if (trackingSettings[field] == null) trackingSettings[field] = ""
        trackingSettings.warehousePolicyId = edited.warehousePolicyId
        trackingSettings.expectedRevision = edited.expectedRevision
        trackingSettings.scheduleRevision = edited.scheduleRevision
        trackingSettings.changeReason = ""
        facility.facilityPolicy = Object.assign(
            {productId: focus.productId, facilityId: focus.facilityId},
            facility.facilityPolicy
        )
        facility.facilityPolicy.changeReason = ""
        facility.facilityPolicy.reorderMethodText =
            one("moqui.basic.Enumeration", {enumId: facility.facilityPolicy.reorderMethodEnumId})?.description || ""
        facility.facilityPolicy.abcClassText =
            one("moqui.basic.Enumeration", {enumId: facility.facilityPolicy.abcClassEnumId})?.description || ""
        for (const key of ["minimumStock", "maximumStock", "reorderQuantity", "daysToShip"])
            if (facility.facilityPolicy[key] != null) facility.facilityPolicy[key] = String(facility.facilityPolicy[key])
        for (const row of facility.locationPolicies)
            for (const key of ["minimumStock", "moveQuantity"]) if (row[key] != null) row[key] = String(row[key])
        return Object.assign(focus, facility, {
            trackingScope,
            trackingSettings,
            trackingSources: resolved.sourceRows.map(r => ({
                fieldLabel: fieldLabels[r.field],
                valueText: r.value == null ? "Not set" : r.value === "Y" ? "Yes" : r.value === "N" ? "No" : String(r.value),
                sourceText:
                    r.source ||
                    r.organizationPartyId +
                        " · " +
                        (r.facilityId === "_NA_" ? "all facilities" : r.facilityId) +
                        " · " +
                        (r.productId === "_NA_" ? "all products" : r.productId),
                fromDateText: dateText(r.fromDate)
            })),
            trackingHistory: edited.history.map(r =>
                Object.assign({}, r, {
                    lotText: r.lotRequired == null ? "Inherit" : r.lotRequired === "Y" ? "Yes" : "No",
                    serialText: r.serialRequired == null ? "Inherit" : r.serialRequired === "Y" ? "Yes" : "No",
                    fromDateText: dateText(r.fromDate),
                    thruDateText: dateText(r.thruDate)
                })
            ),
            locationOptions: rows(F + "FacilityLocation", {facilityId: focus.facilityId}).map(r => ({
                value: r.locationSeqId,
                label: [r.locationSeqId, r.areaId, r.aisleId, r.sectionId].filter(Boolean).join(" · ")
            })),
            abcOptions: lib.enumOptions("AbcClass"),
            reorderOptions: lib.enumOptions("ReorderMethod"),
            policyMessage:
                "Tracking changes start a dated policy. Empty exception fields inherit from broader scopes; an inherited expiry prohibition remains in force."
        })
    }
    function storeFacility(p) {
        const focus = context(p)
        if (!focus.canPlan) throw new Error(ec.l10n.localize("Warehouse stock-planner or manager authority is required"))
        return call(
            F + "FacilityServices.store#ProductFacilityPolicy",
            Object.assign({}, p, {
                productId: focus.productId,
                facilityId: focus.facilityId,
                organizationPartyId: focus.organizationPartyId
            })
        )
    }
    function storeTracking(p) {
        const focus = context(p)
        if (!focus.canPlan) throw new Error(ec.l10n.localize("Warehouse stock-planner or manager authority is required"))
        return call(
            W + "store#TrackingPolicy",
            Object.assign({}, p, {
                productId: focus.productId,
                organizationPartyId: focus.organizationPartyId,
                facilityId: p.trackingScope === "organization" ? null : focus.facilityId,
                fromDate: p.effectiveFromDate || p.fromDate || null
            })
        )
    }
    const operations = {context, stock, projection, policy, storeFacility, storeTracking}
    if (!operations[op]) throw new Error("Unknown stock operation " + op)
    return operations[op](parameters)
}
;({execute: run})
