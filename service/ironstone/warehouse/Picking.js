// The Warehouse picking and outgoing shipment screens' reads (impl-warehouse P11, design-warehouse §9, §10 and crosscut §3.6,
// §3.8): Picklists, PicklistDetail, the Pick task (desk and handheld), PickLocationMoves' needs, Shipments, ShipmentDetail's
// outbound branch, OrderDetail's Warehouse branch, the pick sheets, the Today source of the user's overdue picks, Home's
// picking queue and the order parts short of stock (CreatePicklists' Short of stock). Every read is limited in the query
// to the user's Warehouse facilities (a shipment by its first route segment's origin, F55; a load and an order part by
// their facility); the postings are Mantle's (WarehouseTaskServices pick#ShipmentStock, record#ShortPick, reverse#Pick,
// finish#Pick, move#Stock, create#OutgoingShipment; ShipmentWorkServices' wave and load edits), which the screens call
// after AccessServices.check#Record. Order amounts are read only with financial read.
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const L = text => ec.l10n.localize(text)
const warehouse = ec.resource.script("component://mr-boss/service/ironstone/warehouse/Warehouse.js")
const {find, one, rows, denied, dateText} = lib
const cf = () => ec.entity.conditionFactory

const LOAD = "mantle.work.effort.WorkEffort",
    SHIPMENT = "mantle.shipment.Shipment",
    SOURCE = "mantle.shipment.ShipmentItemSource",
    EXCEPTION = "mantle.shipment.ShipmentPickException"
const openLoad = ["WeInPlanning", "WeApproved", "WeInProgress"]
const openShipment = ["ShipInput", "ShipScheduled", "ShipPicked", "ShipPacked"]
const pickable = ["ShipInput", "ShipScheduled"]
const incoming = ["ShpTpPurchase", "ShpTpSalesReturn"]
const statusColors = {
    WeInPlanning: "grey-8",
    WeApproved: "primary",
    WeInProgress: "info",
    WeComplete: "positive",
    WeClosed: "positive",
    WeCancelled: "negative",
    ShipInput: "grey-8",
    ShipScheduled: "primary",
    ShipPicked: "info",
    ShipPacked: "info",
    ShipShipped: "positive",
    ShipDelivered: "positive",
    ShipCancelled: "negative"
}
const candidateLimit = 2000
const number = value => (value == null || value === "" ? 0 : Number(String(value)))
const unique = values => [...new Set(values.filter(value => value != null && value !== ""))]
const quantityText = value => ec.l10n.format(number(value), "#,##0.###")
const like = term => "%" + String(term).replace(/[\\%_]/g, character => "\\" + character) + "%"
// today at a facility and the Timestamp it starts at, in the facility's zone (null facilityId: the instance's default)
const todayText = facilityId => warehouse.facilityToday(facilityId)
const startOfToday = facilityId => warehouse.facilityDayStart(todayText(facilityId), facilityId)

function namesOf(entity, field, nameField, values) {
    const ids = unique(values)
    if (!ids.length) return new Map()
    return new Map(Array.from(find(entity).condition(field, "in", ids).list()).map(row => [row[field], row[nameField]]))
}
const statusTexts = ids => namesOf("moqui.basic.StatusItem", "statusId", "description", ids)
const facilityNames = ids => namesOf("mantle.facility.Facility", "facilityId", "facilityName", ids)
const productNames = ids => namesOf("mantle.product.Product", "productId", "productName", ids)
function facilityOf(userScope, facilityId) {
    if (!facilityId) return null
    const facility = one("mantle.facility.Facility", {facilityId})
    if (!warehouse.inScope(userScope, facility)) denied("FACILITY_UNAVAILABLE", "Facility " + facilityId + " is not available")
    return facility
}
const facilityIdsOf = (userScope, p) => {
    const facility = facilityOf(userScope, p.facilityId)
    return facility ? [facility.facilityId] : warehouse.facilityIds(userScope)
}
const inFacilities = (query, field, ids) => query.condition(field, ids ? "in" : "is-not-null", ids || null)
const pickingOpen = userScope => ["pick", "loadEdit", "move"].some(name => userScope.capabilities[name])

// Each source line's quantity, picked, packed (issued), short and put back, for the shipments given.
function progressOf(shipmentIds) {
    const progress = new Map(shipmentIds.map(id => [id, {quantity: 0, picked: 0, packed: 0, short: 0, putBack: 0, orderIds: new Set()}]))
    if (!shipmentIds.length) return progress
    for (const source of Array.from(find(SOURCE).condition("shipmentId", "in", shipmentIds).list())) {
        if (source.statusId === "SisCancelled") continue
        const row = progress.get(source.shipmentId)
        row.quantity += number(source.quantity)
        row.picked += number(source.quantityPicked)
        row.packed += Math.max(0, number(source.quantity) - number(source.quantityNotHandled))
        row.putBack += number(source.putBackQuantity)
        if (source.orderId) row.orderIds.add(source.orderId)
    }
    for (const exception of Array.from(find(EXCEPTION).condition("shipmentId", "in", shipmentIds).list()))
        progress.get(exception.shipmentId).short += number(exception.quantityShort)
    return progress
}
// The staging bin of a shipment: a line's own bin wins over the shipment's (F18).
function binOf(shipment, sources) {
    const lineBin = sources.find(row => row.binLocationNumber != null)?.binLocationNumber
    return lineBin != null
        ? {bin: number(lineBin), binSource: "line"}
        : {bin: shipment.binLocationNumber == null ? null : number(shipment.binLocationNumber), binSource: "shipment"}
}

// ===== Picklists =====
function picklists(p) {
    const userScope = warehouse.required(warehouse.scope())
    if (!pickingOpen(userScope)) return {picklistRows: [], picklistRowsCount: 0}
    const facilityIds = facilityIdsOf(userScope, p)
    const assigned = p.assigneePartyId
        ? rows("mantle.work.effort.WorkEffortParty", {partyId: p.assigneePartyId}).filter(row => lib.active(row)).map(row => row.workEffortId)
        : null
    // a find is used once: the count and the page each make their own
    const loadQuery = () => {
        let query = inFacilities(find(LOAD, {purposeEnumId: "WepShipmentShip"}), "facilityId", facilityIds)
        if (p.statusId === "all") {
            // every status
        } else if (p.statusId) query = query.condition("statusId", p.statusId)
        else query = query.condition("statusId", "in", openLoad)
        if (p.overdue === "Y")
            query = query.condition("statusId", "in", openLoad)
                .condition("estimatedStartDate", "less", startOfToday(p.facilityId))
        if (assigned) query = query.condition("workEffortId", "in", assigned.length ? assigned : ["_none_"])
        if (p.text && String(p.text).trim())
            query = query.condition(cf().makeCondition([
                cf().makeCondition("workEffortId", "like", like(String(p.text).trim())).ignoreCase(),
                cf().makeCondition("workEffortName", "like", like(String(p.text).trim())).ignoreCase()
            ], "or"))
        return query
    }
    const paged = lib.page(loadQuery().orderBy("-estimatedStartDate,workEffortId"), p, "picklistRows", loadQuery().count())
    const loads = paged.rows
    const loadIds = loads.map(row => row.workEffortId)
    const shipments = loadIds.length ? Array.from(find(SHIPMENT).condition("shipWorkEffortId", "in", loadIds).list()) : []
    const progress = progressOf(shipments.map(row => row.shipmentId))
    const people = loadIds.length
        ? Array.from(find("mantle.work.effort.WorkEffortParty").condition("workEffortId", "in", loadIds).list()).filter(row =>
              lib.active(row))
        : []
    const names = lib.partyNames(people.map(row => row.partyId))
    const statuses = statusTexts(loads.map(row => row.statusId))
    const facilities = facilityNames(loads.map(row => row.facilityId))
    const out = Object.assign({}, paged)
    delete out.rows
    out.picklistRows = loads.map(load => {
        const members = shipments.filter(row => row.shipWorkEffortId === load.workEffortId)
        const totals = members.reduce((sum, row) => {
            const one = progress.get(row.shipmentId)
            return {quantity: sum.quantity + one.quantity, picked: sum.picked + one.picked, short: sum.short + one.short}
        }, {quantity: 0, picked: 0, short: 0})
        const startDay = load.estimatedStartDate ? warehouse.facilityDay(load.estimatedStartDate, load.facilityId) : ""
        return {
            workEffortId: load.workEffortId,
            workEffortName: load.workEffortName || load.workEffortId,
            facilityId: load.facilityId,
            facilityName: facilities.get(load.facilityId) || load.facilityId,
            assigneeText: people.filter(row => row.workEffortId === load.workEffortId).map(row => names[row.partyId] || row.partyId)
                .join(", "),
            startDay,
            startText: startDay || "Not set",
            allDay: true,
            statusId: load.statusId,
            statusText: statuses.get(load.statusId) || load.statusId,
            statusColor: statusColors[load.statusId] || "grey",
            shipmentCount: members.length,
            pickedText: quantityText(totals.picked) + " of " + quantityText(totals.quantity),
            shortQuantity: totals.short,
            overdue: openLoad.includes(load.statusId) && !!startDay && startDay < todayText(load.facilityId),
            calendarTitle: (load.workEffortName || load.workEffortId) + " · " + members.length + " shipments"
        }
    })
    out.canEdit = !!userScope.capabilities.loadEdit
    return out
}

// ===== PicklistDetail =====
function picklistDetail(p) {
    const userScope = warehouse.required(warehouse.scope())
    if (!pickingOpen(userScope)) denied("RECORD_UNAVAILABLE", "Picklist " + p.workEffortId + " is not available")
    const record = warehouse.recordOf(userScope, "load", p.workEffortId)
    const load = one(LOAD, {workEffortId: p.workEffortId})
    const shipments = rows(SHIPMENT, {shipWorkEffortId: load.workEffortId}).sort((a, b) =>
        String(a.shipmentId).localeCompare(String(b.shipmentId)))
    const progress = progressOf(shipments.map(row => row.shipmentId))
    const segments = shipments.length
        ? Array.from(find("mantle.shipment.ShipmentRouteSegment").condition("shipmentId", "in", shipments.map(r => r.shipmentId))
            .orderBy("shipmentId,shipmentRouteSegmentSeqId").list())
        : []
    const names = lib.partyNames(shipments.map(row => row.toPartyId))
    const statuses = statusTexts(shipments.map(row => row.statusId).concat([load.statusId]))
    const shipmentRows = shipments.map(shipment => {
        const sources = rows(SOURCE, {shipmentId: shipment.shipmentId})
        const segment = segments.find(row => row.shipmentId === shipment.shipmentId)
        const totals = progress.get(shipment.shipmentId)
        return Object.assign(binOf(shipment, sources), {
            shipmentId: shipment.shipmentId,
            customerName: names[shipment.toPartyId] || shipment.toPartyId || "",
            orderText: [...totals.orderIds].join(", "),
            carrierText: [segment?.carrierPartyId && segment.carrierPartyId !== "_NA_" ? segment.carrierPartyId : "",
                segment?.shipmentMethodEnumId || ""].filter(Boolean).join(" · "),
            dueText: shipment.estimatedShipDate
                ? warehouse.facilityDay(shipment.estimatedShipDate, segment?.originFacilityId || load.facilityId) : "",
            statusId: shipment.statusId,
            statusText: statuses.get(shipment.statusId) || shipment.statusId,
            statusColor: statusColors[shipment.statusId] || "grey",
            quantity: totals.quantity,
            picked: totals.picked,
            short: totals.short,
            readiness: totals.quantity > 0 && totals.picked >= totals.quantity ? "Picked"
                : totals.short > 0 ? "Short" : totals.picked > 0 ? "Picking" : "Not started",
            canRemove: pickable.includes(shipment.statusId) && totals.picked === 0
        })
    })
    const people = rows("mantle.work.effort.WorkEffortParty", {workEffortId: load.workEffortId})
    const peopleNames = lib.partyNames(people.map(row => row.partyId))
    const equipment = rows("mantle.work.effort.WorkEffortAssetAssign", {workEffortId: load.workEffortId})
    const assets = namesOf("mantle.product.asset.Asset", "assetId", "assetName", equipment.map(row => row.assetId))
    const outstanding = shipmentRows.filter(row => pickable.includes(row.statusId))
    const startDay = load.estimatedStartDate ? warehouse.facilityDay(load.estimatedStartDate, load.facilityId) : ""
    const closed = !openLoad.includes(load.statusId)
    return {
        found: true,
        load: {
            workEffortId: load.workEffortId,
            workEffortName: load.workEffortName || load.workEffortId,
            description: load.description || "",
            facilityId: load.facilityId,
            facilityName: record.facilityName,
            statusId: load.statusId,
            statusText: statuses.get(load.statusId) || load.statusId,
            statusColor: statusColors[load.statusId] || "grey",
            startText: startDay || "Not set",
            endText: load.estimatedCompletionDate ? warehouse.facilityDay(load.estimatedCompletionDate, load.facilityId) : "",
            estimatedStartDate: load.estimatedStartDate,
            estimatedCompletionDate: load.estimatedCompletionDate,
            overdue: !closed && !!startDay && startDay < todayText(load.facilityId),
            closed
        },
        shipmentRows,
        peopleRows: people.map(row => ({
            workEffortPartyId: row.workEffortPartyId,
            partyId: row.partyId,
            partyName: peopleNames[row.partyId] || row.partyId,
            roleTypeId: row.roleTypeId,
            roleText: row.roleTypeId === "Manager" ? "Supervisor" : row.roleTypeId === "Worker" ? "Picker" : row.roleTypeId,
            fromDate: row.fromDate,
            fromText: dateText(row.fromDate),
            thruText: row.thruDate ? dateText(row.thruDate) : "",
            active: lib.active(row)
        })),
        equipmentRows: equipment.map(row => ({
            workEffortAssetAssignId: row.workEffortAssetAssignId,
            assetId: row.assetId,
            assetName: assets.get(row.assetId) || row.assetId,
            fromDate: row.fromDate,
            fromText: dateText(row.fromDate),
            thruText: row.thruDate ? dateText(row.thruDate) : "",
            statusText: row.statusId === "WeaaAssigned" ? "Assigned" : row.statusId || "",
            active: lib.active(row)
        })),
        outstandingText: outstanding.map(row => row.shipmentId + " (" + row.readiness.toLowerCase() + ")").join(", "),
        completion: {
            shipments: shipmentRows.length,
            picked: shipmentRows.filter(row => !pickable.includes(row.statusId)).length,
            short: shipmentRows.reduce((sum, row) => sum + row.short, 0),
            remaining: outstanding.length
        },
        canEdit: !!userScope.capabilities.loadEdit && !closed,
        canPick: !!userScope.capabilities.pick && !closed
    }
}

// ===== the Pick task =====
// The lines to pick of a load (its shipments not picked yet) or of one shipment, in pick-location order: each line's
// product, the locations its reservations hold stock at, its staging bin, what is left to pick, picked, short, and the
// quantity flagged to put back. currentLine is the first line with something left that is not short.
function pickContext(p) {
    const userScope = warehouse.required(warehouse.scope())
    const out = {lines: [], putBackRows: [], currentLine: null, found: false, canPick: !!userScope.capabilities.pick}
    if (!p.workEffortId && !p.shipmentId) return out
    // the Picking area's groups only, also through Handheld/Pick, which is open to every Warehouse user (P11 review A2)
    if (!pickingOpen(userScope)) denied("PERMISSION_DENIED", L("Picking needs the pick, pick supervisor or move permission"))
    let shipments
    let facilityId
    if (p.workEffortId) {
        const record = warehouse.recordOf(userScope, "load", p.workEffortId)
        const load = one(LOAD, {workEffortId: p.workEffortId})
        facilityId = load.facilityId
        out.title = (load.workEffortName || load.workEffortId) + " · " + record.facilityName
        out.workEffortId = load.workEffortId
        shipments = rows(SHIPMENT, {shipWorkEffortId: load.workEffortId}).filter(row => openShipment.includes(row.statusId))
    } else {
        warehouse.recordOf(userScope, "shipment", p.shipmentId)
        const shipment = one(SHIPMENT, {shipmentId: p.shipmentId})
        const segment = Array.from(find("mantle.shipment.ShipmentRouteSegment", {shipmentId: p.shipmentId})
            .orderBy("shipmentRouteSegmentSeqId").limit(1).list())[0]
        const facility = segment?.originFacilityId ? one("mantle.facility.Facility", {facilityId: segment.originFacilityId}) : null
        if (incoming.includes(shipment.shipmentTypeEnumId) || shipment.shipmentTypeEnumId === "ShpTpDrop" ||
            !warehouse.inScope(userScope, facility))
            denied("RECORD_UNAVAILABLE", "Shipment " + p.shipmentId + " is not picked here")
        facilityId = facility.facilityId
        out.title = "Shipment " + shipment.shipmentId + " · " + facility.facilityName
        out.shipmentId = shipment.shipmentId
        shipments = [shipment]
    }
    out.found = true
    out.facilityId = facilityId
    const locations = new Map(rows("mantle.facility.FacilityLocation", {facilityId}).map(row => [row.locationSeqId, row]))
    const products = productNames(shipments.flatMap(row => rows(SOURCE, {shipmentId: row.shipmentId}).map(s => s.productId)))
    for (const shipment of shipments) {
        const sources = rows(SOURCE, {shipmentId: shipment.shipmentId}).filter(row => row.statusId !== "SisCancelled")
        const shipmentBin = binOf(shipment, [])
        for (const source of sources) {
            const reservations = source.orderId
                ? rows("mantle.product.issuance.AssetReservation", {orderId: source.orderId, orderItemSeqId: source.orderItemSeqId})
                    .filter(row => number(row.quantityNotIssued) > 0)
                : []
            const held = new Map()
            for (const reservation of reservations) {
                const asset = one("mantle.product.asset.Asset", {assetId: reservation.assetId})
                if (!asset || asset.facilityId !== facilityId || (shipment.pickContainerId && asset.containerId === shipment.pickContainerId))
                    continue
                const keyOf = asset.locationSeqId || ""
                const row = held.get(keyOf) || {locationSeqId: asset.locationSeqId || null, quantity: 0, lotId: asset.lotId || null,
                    assetId: asset.assetId}
                row.quantity += Math.max(0, number(reservation.quantityNotIssued) - number(reservation.quantityNotAvailable))
                held.set(keyOf, row)
            }
            const heldRows = [...held.values()].filter(row => row.quantity > 0).sort((a, b) =>
                number(locations.get(a.locationSeqId)?.sequenceNum) - number(locations.get(b.locationSeqId)?.sequenceNum) ||
                String(a.locationSeqId).localeCompare(String(b.locationSeqId)))
            const short = rows(EXCEPTION, {shipmentItemSourceId: source.shipmentItemSourceId})
                .reduce((sum, row) => sum + number(row.quantityShort), 0)
            const toPick = Math.max(0, number(source.quantity) - number(source.quantityPicked))
            const first = heldRows[0]
            const line = {
                shipmentId: shipment.shipmentId,
                shipmentItemSourceId: source.shipmentItemSourceId,
                productId: source.productId,
                productName: products.get(source.productId) || source.productId,
                orderId: source.orderId || "",
                locationSeqId: first?.locationSeqId || null,
                locationText: heldRows.map(row => (row.locationSeqId || "no location") + " (" + quantityText(row.quantity) + ")")
                    .join(", ") || L("Not reserved"),
                assetId: first?.assetId || null,
                lotId: first?.lotId || null,
                bin: source.binLocationNumber != null ? number(source.binLocationNumber) : shipmentBin.bin,
                containerId: shipment.pickContainerId || null,
                quantity: number(source.quantity),
                toPick,
                picked: number(source.quantityPicked),
                short,
                open: Math.max(0, toPick - short),
                putBack: number(source.putBackQuantity),
                pickable: pickable.includes(shipment.statusId),
                sequence: number(locations.get(first?.locationSeqId)?.sequenceNum),
                statusText: toPick === 0 ? L("Picked") : short >= toPick ? "Short" : short > 0 ? L("Part short") : L("To pick")
            }
            out.lines.push(line)
            if (line.putBack > 0) out.putBackRows.push(line)
        }
    }
    out.lines.sort((a, b) => a.sequence - b.sequence || String(a.locationSeqId).localeCompare(String(b.locationSeqId)) ||
        String(a.shipmentItemSourceId).localeCompare(String(b.shipmentItemSourceId)))
    out.currentLine = out.lines.find(line => line.pickable && line.open > 0) || null
    out.remainingLines = out.lines.filter(line => line.open > 0).length
    out.shortReasons = rows("moqui.basic.Enumeration", {enumTypeId: "ShortPickReason"})
        .sort((a, b) => number(a.sequenceNum) - number(b.sequenceNum)).map(row => ({value: row.enumId, label: row.description}))
    out.resolutions = rows("moqui.basic.Enumeration", {enumTypeId: "ShortPickResolution"})
        .sort((a, b) => number(a.sequenceNum) - number(b.sequenceNum)).map(row => ({value: row.enumId, label: row.description}))
    out.finishable = shipments.filter(row => pickable.includes(row.statusId)).map(row => row.shipmentId)
    return out
}

// ===== PickLocationMoves =====
// PickFaceNeeds: reservations of the facility's open orders on stock outside pick locations, with the product's pick face
// and its stock there; BelowMinimum is Mantle's find#PickFaceReplenishment, run as a probe (its refusal is the message).
const needLimit = 200
function pickFaceNeeds(p) {
    const userScope = warehouse.required(warehouse.scope())
    // the Picking area's groups only, also through Handheld/PickFace (P11 review A2)
    if (!pickingOpen(userScope)) denied("PERMISSION_DENIED", L("Pick-face moves need the pick, pick supervisor or move permission"))
    const facility = facilityOf(userScope, p.facilityId)
    const out = {needRows: [], faceRows: [], sourceRows: [], faceError: null, facilityId: facility?.facilityId || null,
        canMove: !!userScope.capabilities.move}
    if (!facility) return out
    const locations = new Map(rows("mantle.facility.FacilityLocation", {facilityId: facility.facilityId}).map(row =>
        [row.locationSeqId, row]))
    const isOpen = row => !row.thruDate || lib.ms(row.thruDate) > lib.ms(ec.user.nowTimestamp)
    const notPick = [...locations.values()].filter(row => row.locationTypeEnumId !== "FltPick" && isOpen(row))
        .map(row => row.locationSeqId)
    // the reservations on stock at the facility's open locations that are not pick locations, in one query
    const reservations = notPick.length
        ? Array.from(find("mantle.product.issuance.AssetAndReservation", {facilityId: facility.facilityId})
            .condition("locationSeqId", "in", notPick).condition("quantityNotIssued", "greater", 0)
            .orderBy("reservedDate,assetReservationId").limit(needLimit + 1).list())
        : []
    out.needTruncated = reservations.length > needLimit
    const products = productNames(reservations.map(row => row.productId))
    for (const reservation of reservations.slice(0, needLimit)) {
        const asset = reservation
        const face = rows("mantle.facility.ProductFacilityLocation", {productId: reservation.productId, facilityId: facility.facilityId})
            .find(row => locations.get(row.locationSeqId)?.locationTypeEnumId === "FltPick" && isOpen(locations.get(row.locationSeqId)))
        const faceStock = face
            ? rows("mantle.product.asset.Asset", {productId: reservation.productId, facilityId: facility.facilityId,
                locationSeqId: face.locationSeqId}).reduce((sum, row) => sum + number(row.quantityOnHandTotal), 0)
            : 0
        out.needRows.push({
            assetReservationId: reservation.assetReservationId,
            orderId: reservation.orderId,
            productId: reservation.productId,
            productName: products.get(reservation.productId) || reservation.productId,
            assetId: asset.assetId,
            fromLocationSeqId: asset.locationSeqId,
            toLocationSeqId: face?.locationSeqId || null,
            pickStock: faceStock,
            quantity: number(reservation.quantityNotIssued)
        })
    }
    try {
        const found = lib.probe("mantle.shipment.WarehouseTaskServices.find#PickFaceReplenishment", {facilityId: facility.facilityId})
        out.faceRows = Array.from(found.faceRows || [])
        // one Replenish per bulk source, each its share of the suggestion within that asset's stock (P11 review A1)
        out.sourceRows = out.faceRows.flatMap(face => Array.from(face.sources || [])
            .filter(source => number(source.moveQuantity) > 0)
            .map(source => ({
                productId: face.productId,
                productName: face.productName,
                locationSeqId: face.locationSeqId,
                currentQuantity: face.currentQuantity,
                minimumStock: face.minimumStock,
                suggestedQuantity: face.suggestedQuantity,
                sourceAssetId: source.assetId,
                sourceLocationSeqId: source.locationSeqId,
                sourceLotId: source.lotId,
                available: source.available,
                moveQuantity: source.moveQuantity
            })))
        out.faceTruncated = !!found.truncated
    } catch (error) {
        out.faceError = String(error.message || error).replace(/^(Error: )+/, "")
    }
    return out
}

// ===== Shipments =====
function shipmentQuery(userScope, p) {
    const ids = facilityIdsOf(userScope, p)
    let query = inFacilities(find("mantle.shipment.ShipmentAndRouteSegment"), "originFacilityId", ids)
        .condition("shipmentTypeEnumId", "not-in", incoming)
    // drop shipments show only under the type filter (Purchasing and Sales own them; read only here)
    if (p.shipmentTypeEnumId) query = query.condition("shipmentTypeEnumId", p.shipmentTypeEnumId)
    else query = query.condition("shipmentTypeEnumId", "not-equals", "ShpTpDrop")
    if (p.statusId === "all") {
        // every status
    } else if (p.statusId) query = query.condition("statusId", p.statusId)
    else query = query.condition("statusId", "in", openShipment)
    if (p.customerPartyId) query = query.condition("toPartyId", p.customerPartyId)
    if (p.carrierPartyId) query = query.condition("carrierPartyId", p.carrierPartyId)
    if (p.overdue === "Y")
        query = query.condition("statusId", "in", openShipment).condition("estimatedShipDate", "less", startOfToday(p.facilityId))
    if (p.text && String(p.text).trim()) query = query.condition(cf().makeCondition("shipmentId", "like", like(String(p.text).trim())).ignoreCase())
    return query
}
function shipmentList(p) {
    const userScope = warehouse.required(warehouse.scope())
    // the newest candidates when more match than are read (P11 review C)
    const candidates = Array.from(shipmentQuery(userScope, p).selectField("shipmentId,entryDate").distinct(true).orderBy("-entryDate,-shipmentId")
        .limit(candidateLimit).list()).map(row => row.shipmentId)
    // the first route segment is the shipment's origin (F55): keep those that leave from the user's facilities
    const ids = facilityIdsOf(userScope, p)
    const origins = new Map()
    if (candidates.length)
        for (const segment of Array.from(find("mantle.shipment.ShipmentRouteSegment").condition("shipmentId", "in", candidates)
            .orderBy("shipmentId,-shipmentRouteSegmentSeqId").list()))
            origins.set(segment.shipmentId, segment)
    const kept = candidates.filter(id => origins.get(id)?.originFacilityId && (!ids || ids.includes(origins.get(id).originFacilityId)))
    const query = find(SHIPMENT).condition("shipmentId", "in", kept.length ? kept : ["_none_"])
        .orderBy("estimatedShipDate,shipmentId")
    const paged = lib.page(query, p, "shipmentRows", kept.length)
    const progress = progressOf(paged.rows.map(row => row.shipmentId))
    const names = lib.partyNames(paged.rows.map(row => row.toPartyId))
    const statuses = statusTexts(paged.rows.map(row => row.statusId))
    const types = namesOf("moqui.basic.Enumeration", "enumId", "description", paged.rows.map(row => row.shipmentTypeEnumId))
    const facilities = facilityNames(paged.rows.map(row => origins.get(row.shipmentId)?.originFacilityId))
    const out = Object.assign({}, paged)
    delete out.rows
    out.shipmentRows = paged.rows.map(shipment => {
        const totals = progress.get(shipment.shipmentId)
        const origin = origins.get(shipment.shipmentId)
        const day = shipment.estimatedShipDate ? warehouse.facilityDay(shipment.estimatedShipDate, origin?.originFacilityId) : ""
        return {
            shipmentId: shipment.shipmentId,
            typeText: types.get(shipment.shipmentTypeEnumId) || shipment.shipmentTypeEnumId,
            dropShip: shipment.shipmentTypeEnumId === "ShpTpDrop",
            partyName: names[shipment.toPartyId] || shipment.toPartyId || "",
            sourceText: [...totals.orderIds].join(", "),
            facilityName: facilities.get(origin?.originFacilityId) || origin?.originFacilityId || "",
            scheduledDay: day,
            scheduledText: day || "Not set",
            allDay: true,
            statusId: shipment.statusId,
            statusText: statuses.get(shipment.statusId) || shipment.statusId,
            statusColor: statusColors[shipment.statusId] || "grey",
            pickedText: quantityText(totals.picked) + " of " + quantityText(totals.quantity),
            packedText: quantityText(totals.packed) + " of " + quantityText(totals.quantity),
            shipped: ["ShipShipped", "ShipDelivered"].includes(shipment.statusId),
            exceptionText: [totals.short > 0 ? "Short " + quantityText(totals.short) : "",
                totals.putBack > 0 ? "Put back " + quantityText(totals.putBack) : ""].filter(Boolean).join(" · "),
            loadId: shipment.shipWorkEffortId || "",
            overdue: openShipment.includes(shipment.statusId) && !!day && day < todayText(origin?.originFacilityId),
            calendarTitle: shipment.shipmentId + " · " + (names[shipment.toPartyId] || shipment.toPartyId || "")
        }
    })
    out.shipmentRowsTruncated = candidates.length >= candidateLimit
    return out
}

// ===== ShipmentDetail's outbound branch =====
function outboundDetail(p) {
    const userScope = warehouse.required(warehouse.scope())
    warehouse.recordOf(userScope, "shipment", p.shipmentId)
    const shipment = one(SHIPMENT, {shipmentId: p.shipmentId})
    const segments = rows("mantle.shipment.ShipmentRouteSegment", {shipmentId: p.shipmentId}).sort((a, b) =>
        String(a.shipmentRouteSegmentSeqId).localeCompare(String(b.shipmentRouteSegmentSeqId)))
    const facility = segments[0]?.originFacilityId ? one("mantle.facility.Facility", {facilityId: segments[0].originFacilityId}) : null
    if (incoming.includes(shipment.shipmentTypeEnumId) || !warehouse.inScope(userScope, facility))
        denied("RECORD_UNAVAILABLE", "Shipment " + p.shipmentId + " does not leave from a facility you work in")
    const sources = rows(SOURCE, {shipmentId: shipment.shipmentId}).filter(row => row.statusId !== "SisCancelled")
    const products = productNames(sources.map(row => row.productId))
    const exceptions = rows(EXCEPTION, {shipmentId: shipment.shipmentId})
    const issuances = rows("mantle.product.issuance.AssetIssuance", {shipmentId: shipment.shipmentId})
    const can = userScope.capabilities
    const financial = !!can.financialRead
    const dropShip = shipment.shipmentTypeEnumId === "ShpTpDrop"
    const lineRows = sources.map(source => {
        const item = source.orderId ? one("mantle.order.OrderItem", {orderId: source.orderId, orderItemSeqId: source.orderItemSeqId}) : null
        const reserved = source.orderId
            ? rows("mantle.product.issuance.AssetReservation", {orderId: source.orderId, orderItemSeqId: source.orderItemSeqId})
                .reduce((sum, row) => sum + number(row.quantityNotIssued), 0)
            : 0
        const short = exceptions.filter(row => row.shipmentItemSourceId === source.shipmentItemSourceId)
            .reduce((sum, row) => sum + number(row.quantityShort), 0)
        return {
            shipmentItemSourceId: source.shipmentItemSourceId,
            productId: source.productId,
            productName: products.get(source.productId) || source.productId,
            sourceText: source.orderId ? source.orderId + ":" + source.orderItemSeqId : source.returnId || "",
            orderId: source.orderId || null,
            quantity: number(source.quantity),
            reserved,
            picked: number(source.quantityPicked),
            packed: Math.max(0, number(source.quantity) - number(source.quantityNotHandled)),
            short,
            putBack: number(source.putBackQuantity),
            bin: source.binLocationNumber == null ? null : number(source.binLocationNumber),
            // money only with financial read, left out of the answer otherwise (§2)
            unitAmountText: financial && item?.unitAmount != null ? ec.l10n.formatCurrency(item.unitAmount, null) : null
        }
    })
    const packages = rows("mantle.shipment.ShipmentPackage", {shipmentId: shipment.shipmentId})
    const statuses = statusTexts([shipment.statusId])
    const type = one("moqui.basic.Enumeration", {enumId: shipment.shipmentTypeEnumId})
    const names = lib.partyNames([shipment.toPartyId, shipment.fromPartyId])
    return {
        outboundFound: true,
        outbound: {
            shipmentId: shipment.shipmentId,
            typeText: type?.description || shipment.shipmentTypeEnumId,
            dropShip,
            toName: names[shipment.toPartyId] || shipment.toPartyId || "",
            fromName: names[shipment.fromPartyId] || shipment.fromPartyId || "",
            facilityId: facility.facilityId,
            facilityName: facility.facilityName || facility.facilityId,
            statusId: shipment.statusId,
            statusText: statuses.get(shipment.statusId) || shipment.statusId,
            statusColor: statusColors[shipment.statusId] || "grey",
            scheduledText: shipment.estimatedShipDate
                ? warehouse.facilityDay(shipment.estimatedShipDate, facility.facilityId) : "Not set",
            loadId: shipment.shipWorkEffortId || null,
            bin: binOf(shipment, sources).bin,
            pickContainerId: shipment.pickContainerId || null,
            orderIds: unique(sources.map(row => row.orderId)),
            canPick: !!can.pick && !dropShip && pickable.includes(shipment.statusId),
            canPutBack: !!can.pick && !dropShip && lineRows.some(row => row.putBack > 0),
            // P12: Pack until the shipment is packed, then Reopen from Pack until it ships
            canPack: !!can.pack && !dropShip && ["ShipInput", "ShipScheduled", "ShipPicked", "ShipPacked"].includes(shipment.statusId),
            financialRead: financial
        },
        lineRows,
        packageRows: packages.map(row => {
            const box = row.shipmentBoxTypeId ? one("mantle.shipment.ShipmentBoxType", {shipmentBoxTypeId: row.shipmentBoxTypeId}) : null
            const contents = rows("mantle.shipment.ShipmentPackageContent", {shipmentId: shipment.shipmentId,
                shipmentPackageSeqId: row.shipmentPackageSeqId}).filter(content => number(content.quantity) > 0)
            const names = productNames(contents.map(content => content.productId))
            return {
                shipmentPackageSeqId: row.shipmentPackageSeqId,
                weightText: row.weight == null ? "" : quantityText(row.weight),
                boxText: box?.description || row.shipmentBoxTypeId || "",
                contentsText: contents.map(content => quantityText(content.quantity) + " × " +
                    (names.get(content.productId) || content.productId)).join(", ")
            }
        }),
        routeRows: segments.map(row => ({
            shipmentRouteSegmentSeqId: row.shipmentRouteSegmentSeqId,
            carrierText: row.carrierPartyId && row.carrierPartyId !== "_NA_" ? row.carrierPartyId : "No carrier",
            methodText: row.shipmentMethodEnumId || "",
            trackingText: row.trackingIdNumber || "",
            originFacilityId: row.originFacilityId || "",
            // freight cost only with financial read
            costText: financial && row.actualCost != null ? ec.l10n.formatCurrency(row.actualCost, row.costUomId) : null
        })),
        issuanceCount: issuances.length
    }
}

// ===== OrderDetail's Warehouse branch =====
// A line of an order as its Warehouse page shows it, its quantities in the line's unit: reservations, shipment sources, issuances
// and receipts are in the product's stock unit
function fulfillmentLine(item, {sources, products, financial, incomingOrder, currencyUomId}) {
    const units = ec.resource.script("component://mr-mantle/service/mantle/order/LineUnits.js").of(item)
    const key = {orderId: item.orderId, orderItemSeqId: item.orderItemSeqId}
    const total = (list, field) =>
        number(units.ordered(list.reduce((sum, row) => sum.add(toDecimal(row[field] ?? 0)), toDecimal(0))))
    const itemSources = sources.filter(row => row.orderItemSeqId === item.orderItemSeqId)
    const receipts = incomingOrder ? rows("mantle.product.receipt.AssetReceipt", key) : []
    const received = total(receipts, "quantityAccepted"),
        rejected = total(receipts, "quantityRejected"),
        shipped = total(rows("mantle.product.issuance.AssetIssuance", key), "quantity")
    return {
        orderItemSeqId: item.orderItemSeqId,
        orderPartSeqId: item.orderPartSeqId,
        productId: item.productId,
        productName: products.get(item.productId) || item.itemDescription || item.productId,
        quantity: number(item.quantity),
        cancelled: number(item.quantityCancelled),
        reserved: total(rows("mantle.product.issuance.AssetReservation", key), "quantityNotIssued"),
        onShipments: total(itemSources, "quantity"),
        picked: total(itemSources, "quantityPicked"),
        shipped,
        received,
        rejected,
        outstanding: Math.max(0, number(item.quantity) - (incomingOrder ? received + rejected : shipped)),
        amountText:
            financial && item.unitAmount != null
                ? ec.l10n.formatCurrency(number(item.unitAmount) * number(item.quantity), currencyUomId)
                : null
    }
}
// An order with a part at one of the user's facilities: its header, open holds, the parts at those facilities, its shipments, and
// (financial read only) the amounts. direction: out, what ships from there, each line with its ordered, reserved, on shipments,
// picked and shipped quantities; in, a purchase order of ours, what is received there, with its accepted and rejected ones. A held
// order gets no new shipment (canCreateShipment false), and a purchase order none; what is left of it is received
// (canReceive: ensure#PurchaseReceipt opens the part's one receipt).
function orderFulfillment(p) {
    const userScope = warehouse.required(warehouse.scope())
    const header = p.orderId ? one("mantle.order.OrderHeader", {orderId: p.orderId}) : null
    const parts = header ? rows("mantle.order.OrderPart", {orderId: p.orderId}) : []
    const ownParts = parts.filter(part => part.facilityId && warehouse.inScope(userScope,
        one("mantle.facility.Facility", {facilityId: part.facilityId})))
    if (!header || !ownParts.length) denied("RECORD_UNAVAILABLE", "Order " + (p.orderId || "") + " is not available")
    const financial = !!userScope.capabilities.financialRead
    const holds = rows("mantle.order.OrderHoldReason", {orderId: p.orderId}).filter(row => !row.releasedDate)
    const holdTypes = namesOf("moqui.basic.Enumeration", "enumId", "description", holds.map(row => row.holdTypeEnumId))
    const held = header.statusId === "OrderHold" || holds.length > 0
    const partIds = ownParts.map(part => part.orderPartSeqId)
    const items = rows("mantle.order.OrderItem", {orderId: p.orderId}).filter(item => partIds.includes(item.orderPartSeqId) &&
        item.productId)
    const products = productNames(items.map(row => row.productId))
    const sources = rows(SOURCE, {orderId: p.orderId})
    const shipmentIds = unique(sources.map(row => row.shipmentId))
    // only the shipments that leave from or reach one of the user's facilities (F55)
    const shipmentFacilities = new Map()
    if (shipmentIds.length)
        for (const segment of Array.from(find("mantle.shipment.ShipmentRouteSegment").condition("shipmentId", "in", shipmentIds).list()))
            shipmentFacilities.set(segment.shipmentId, (shipmentFacilities.get(segment.shipmentId) || [])
                .concat([segment.originFacilityId, segment.destinationFacilityId].filter(Boolean)))
    const ownShipmentIds = shipmentIds.filter(id => (shipmentFacilities.get(id) || []).some(facilityId =>
        warehouse.inScope(userScope, one("mantle.facility.Facility", {facilityId}))))
    const shipments = ownShipmentIds.length ? Array.from(find(SHIPMENT).condition("shipmentId", "in", ownShipmentIds).list()) : []
    const statuses = statusTexts(shipments.map(row => row.statusId))
    const [first] = ownParts
    const incomingOrder = lib.isInternalParty(first.customerPartyId) && !lib.isInternalParty(first.vendorPartyId)
    const otherPartyId = incomingOrder ? first.vendorPartyId : first.customerPartyId
    const kind = incomingOrder ? "purchaseOrder" : "salesOrder"
    const statusText = ec.resource
        .script("component://mr-mantle/service/mantle/other/StatusLabels.js")
        .statusLabel(header.statusId, kind, {orderId: header.orderId})
    const headers = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderHeaders.js")
    const day = value => (value ? warehouse.facilityDay(value, first.facilityId) : "")
    const totalText =
        financial && header.grandTotal != null ? ec.l10n.formatCurrency(header.grandTotal, header.currencyUomId) : null
    const earliest = field =>
        ownParts
            .map(part => part[field])
            .filter(Boolean)
            .sort((a, b) => Number(a) - Number(b))[0]
    const itemRows = items.map(item =>
        fulfillmentLine(item, {sources, products, financial, incomingOrder, currencyUomId: header.currencyUomId})
    )
    const left = part => itemRows.some(row => row.orderPartSeqId === part.orderPartSeqId && row.outstanding > 0)
    return {
        orderFound: true,
        order: {
            orderId: header.orderId,
            orderName: header.orderName || "",
            statusId: header.statusId,
            statusText,
            direction: incomingOrder ? "in" : "out",
            otherPartyName: lib.partyNames([otherPartyId])[otherPartyId] || otherPartyId || "",
            held,
            holdText: holds.map(row => (holdTypes.get(row.holdTypeEnumId) || row.holdTypeEnumId) +
                (row.holdComment ? ": " + row.holdComment : "")).join("; "),
            totalText,
            financialRead: financial
        },
        facts: headers.factRows([
            incomingOrder
                ? {label: "Expected", text: day(earliest("estimatedDeliveryDate")), main: true}
                : {label: "Ship by", text: day(earliest("shipBeforeDate")), main: true},
            {label: "Supplier reference", text: incomingOrder ? first.otherPartyOrderId : ""},
            {label: "Entered", text: day(header.entryDate)},
            {label: "Total", text: totalText}
        ]),
        stages: headers.stagesOf(
            {statusId: header.statusId, statusText, placed: !!header.placedDate, approved: !!header.approvedDate},
            kind
        ),
        partRows: ownParts.map(part => ({
            orderPartSeqId: part.orderPartSeqId,
            facilityId: part.facilityId,
            statusId: part.statusId,
            canCreateShipment: !incomingOrder && !held && part.statusId === "OrderApproved" && !!userScope.capabilities.loadEdit,
            canReceive:
                incomingOrder &&
                !!userScope.capabilities.receive &&
                left(part) &&
                [part.statusId, header.statusId].some(statusId => ["OrderApproved", "OrderSent"].includes(statusId))
        })),
        itemRows,
        shipmentRows: shipments.map(row => ({
            shipmentId: row.shipmentId,
            statusText: statuses.get(row.statusId) || row.statusId,
            statusColor: statusColors[row.statusId] || "grey",
            loadId: row.shipWorkEffortId || ""
        }))
    }
}

// ===== choices =====
function choices(p) {
    const userScope = warehouse.required(warehouse.scope())
    const term = String(p.term || "").trim().toLowerCase()
    const matches = label => !term || String(label).toLowerCase().includes(term)
    const facility = facilityOf(userScope, p.facilityId)
    const sources = {
        // people of the facility owner's organization (pickers and supervisors)
        people: () => {
            if (!facility) return []
            const related = rows("mantle.party.PartyRelationship", {toPartyId: facility.ownerPartyId}).filter(row => lib.active(row))
            const names = lib.partyNames(related.map(row => row.fromPartyId))
            return unique(related.map(row => row.fromPartyId)).filter(id => one("mantle.party.Person", {partyId: id}))
                .map(id => ({value: id, label: names[id] || id})).filter(row => matches(row.label)).slice(0, 30)
        },
        // equipment at the facility that has not left
        equipment: () => facility
            ? rows("mantle.product.asset.Asset", {facilityId: facility.facilityId})
                .filter(row => row.assetTypeEnumId && !["AstTpInventory", "AstTpSupplies"].includes(row.assetTypeEnumId) &&
                    !["AstDeactivated", "AstDelivered"].includes(row.statusId) && !row.actualEndOfLife)
                .map(row => ({value: row.assetId, label: (row.assetName || row.assetId) + " · " + row.assetId}))
                .filter(row => matches(row.label)).slice(0, 30)
            : [],
        locations: () => facility
            ? rows("mantle.facility.FacilityLocation", {facilityId: facility.facilityId}).filter(row => !row.thruDate)
                .map(row => ({value: row.locationSeqId, label: row.locationSeqId + (row.description ? " · " + row.description : "")}))
                .filter(row => matches(row.label)).slice(0, 50)
            : [],
        shortReasons: () => rows("moqui.basic.Enumeration", {enumTypeId: "ShortPickReason"})
            .map(row => ({value: row.enumId, label: row.description})),
        resolutions: () => rows("moqui.basic.Enumeration", {enumTypeId: "ShortPickResolution"})
            .map(row => ({value: row.enumId, label: row.description}))
    }
    if (!Object.hasOwn(sources, p.choice)) throw new Error("Unknown Warehouse picking choice " + p.choice)
    return {options: sources[p.choice]()}
}

// ===== Today and Home =====
// The loads assigned to the user (WorkEffortParty) that are still open from an earlier day: the shell's Today shows a load
// as an event on its start day only (F42), so these are the overdue picks.
function todayLoads() {
    const userScope = warehouse.scope()
    const partyId = ec.user.userAccount?.partyId
    if (!userScope.read || !partyId || !pickingOpen(userScope)) return []
    const assigned = rows("mantle.work.effort.WorkEffortParty", {partyId}).filter(row => lib.active(row)).map(row => row.workEffortId)
    if (!assigned.length) return []
    const ids = warehouse.facilityIds(userScope)
    const loads = Array.from(inFacilities(find(LOAD, {purposeEnumId: "WepShipmentShip"}), "facilityId", ids)
        .condition("workEffortId", "in", unique(assigned)).condition("statusId", "in", openLoad)
        .condition("estimatedStartDate", "less", startOfToday(null)).orderBy("estimatedStartDate").limit(50).list())
    return loads.map(load => ({
        kind: "warehousePick",
        title: "Pick " + (load.workEffortName || load.workEffortId) + " (from " +
            warehouse.facilityDay(load.estimatedStartDate, load.facilityId) + ")",
        url: "/qapps/Warehouse/Picking/PicklistDetail?workEffortId=" + encodeURIComponent(load.workEffortId),
        dueDate: load.estimatedStartDate,
        facilityId: load.facilityId || null
    }))
}
// ===== Short of stock =====
// The lines of the order parts to ship from the facility that are approved, so not yet picked, and hold reservations not
// available to promise (Mantle's FacilityShippingReservationSummary, its quantityNotIssued and quantityNotAvailable summed
// by line and product reserved, so a pick assembly's components each have their own, in the stock unit): Home's picking
// backorder count and CreatePicklists' Short of stock list. At most candidateLimit lines are read; more is "truncated".
const SHORT_VIEW = "mantle.facility.FacilityShippingReservationSummary"
const shortLines = facilityId =>
    Array.from(find(SHORT_VIEW, {facilityId, partStatusId: "OrderApproved"})
        .selectField("orderId,orderPartSeqId,orderItemSeqId,productId,customerPartyId,quantityNotIssued,quantityNotAvailable")
        .havingCondition(cf().makeCondition("quantityNotAvailable", "greater", 0))
        .orderBy("orderId,orderPartSeqId,orderItemSeqId,productId").limit(candidateLimit).list())
const partsOf = lines => new Set(lines.map(line => line.orderId + ":" + line.orderPartSeqId))
function shortOfStock(p) {
    const userScope = warehouse.required(warehouse.scope())
    if (!pickingOpen(userScope)) return {shortRows: [], shortRowsCount: 0, shortPartCount: 0, shortRowsTruncated: false}
    const facility = facilityOf(userScope, p.facilityId)
    const lines = facility ? shortLines(facility.facilityId) : []
    const out = lib.pageList(lines, p, "shortRows")
    const products = productNames(out.shortRows.map(row => row.productId))
    const names = lib.partyNames(out.shortRows.map(row => row.customerPartyId))
    out.shortRows = out.shortRows.map(line => ({
        orderId: line.orderId,
        orderPartSeqId: line.orderPartSeqId,
        orderItemSeqId: line.orderItemSeqId,
        customerName: names[line.customerPartyId] || line.customerPartyId || "",
        productId: line.productId,
        productName: products.get(line.productId) || line.productId || "",
        reservedText: quantityText(line.quantityNotIssued),
        shortText: quantityText(line.quantityNotAvailable)
    }))
    out.shortPartCount = partsOf(lines).size
    out.shortRowsTruncated = lines.length >= candidateLimit
    return out
}

// Home's picking queue at the facility: ready (open loads), waiting (unpicked shipments on no load), late (open loads from
// an earlier day) and backorder (approved order parts short of stock; backorderTruncated when there are more lines than
// are read, so the count is at least that). A backorder read that fails is logged and its count left unknown (null): it
// runs in a transaction of its own, since a failed query leaves its transaction rollback-only.
function homeQueue(p) {
    const userScope = warehouse.required(warehouse.scope())
    const facility = facilityOf(userScope, p.facilityId)
    if (!facility) return {}
    const loads = find(LOAD, {purposeEnumId: "WepShipmentShip", facilityId: facility.facilityId}).condition("statusId", "in", openLoad)
    const ready = loads.count()
    const late = find(LOAD, {purposeEnumId: "WepShipmentShip", facilityId: facility.facilityId}).condition("statusId", "in", openLoad)
        .condition("estimatedStartDate", "less", startOfToday(facility.facilityId)).count()
    const waiting = Array.from(find("mantle.shipment.ShipmentAndRouteSegment", {originFacilityId: facility.facilityId})
        .condition("statusId", "in", pickable).condition("shipmentTypeEnumId", "not-in", incoming.concat(["ShpTpDrop"]))
        .condition("shipWorkEffortId", "is-null", null).selectField("shipmentId").distinct(true).limit(candidateLimit).list()).length
    let backorderCount = null
    let backorderTruncated = false
    try {
        const lines = ec.transaction.runRequireNew(null, "Warehouse Home picking backorder", () => shortLines(facility.facilityId))
        backorderCount = partsOf(lines).size
        backorderTruncated = lines.length >= candidateLimit
    } catch (error) {
        ec.logger.error("Warehouse Home picking backorder of facility " + facility.facilityId + ": " + error.message)
    }
    return {readyCount: ready, waitingCount: waiting, lateCount: late, backorderCount, backorderTruncated}
}

const operations = {picklists, picklistDetail, pickContext, pickFaceNeeds, shipmentList, outboundDetail, orderFulfillment,
    choices, todayLoads, homeQueue, shortOfStock}
;({
    execute(op, parameters) {
        if (!operations[op]) throw new Error("Unknown Warehouse picking operation " + op)
        return operations[op](parameters)
    }
})
