// Warehouse P13 in BOSS (impl-warehouse P13): the Ship task shows the demo's packed shipment BOSS_WH_SHIP_SHIP rated by the
// Mantle test carrier and the local rules, for the shipper only; its labels are bought, a print on the demo's label printer
// fails and offers a reprint while the labels stay, and it ships; PackageTracking lists it; Carriers shows the test gateway
// with its account masked and rates a shipment in CarrierTest; Printers, FacilityDetail's Printers tab, the label sheets and
// the manifest render; InvoiceDetail's Warehouse context shows the shipment's invoice without amounts for a reader; Home
// counts the shipping queue. The guarded labels, timeouts, refunds and dispatch are mr-mantle's WarehouseShipping; access is
// WarehouseAccess.
const lib = ec.resource.script("component://mr-boss/test/Warehouse/WarehouseSpecLib.js")
const {ids, asUser, invoke, refusal} = lib
const shipping = "ironstone.warehouse.ShippingServices."
const task = "mantle.shipment.WarehouseTaskServices."
const shipmentId = "BOSS_WH_SHIP_SHIP"
// With no organization selected a Warehouse administrator covers every organization.
function asRetailAdmin(body, enabled = true) {
    return asUser("warehouse.admin", () => {
        const previous = ec.user.getPreference("ACTIVE_ORGANIZATION")
        ec.user.setPreference("ACTIVE_ORGANIZATION", "ORG_ZIZI_RETAIL")
        try {
            return body()
        } finally {
            ec.user.setPreference("ACTIVE_ORGANIZATION", previous || null)
        }
    }, enabled)
}
spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("Ship shows the packed shipment's addresses, rates and packages to the shipper, and nothing to a reader", {
    when() {
        // a door code that could not be decrypted
        const lostCode = () => {
            const code = asUser("warehouse.ship", () => invoke(shipping + "get#ShipContext", {shipmentId})).destination
            const keys = ec.resource.script("component://mr-mantle/test/LostKeys.js")
            const by = ["POSTAL_ADDRESS", "ACCESS_CODE", "CONTACT_MECH_ID", code.contactMechId]
            login("john.doe")
            const disabled = ec.artifactExecution.disableAuthz()
            try {
                keys.lose(...by)
                ec.cache.clearAllCaches()
                return asUser("warehouse.ship", () => invoke(shipping + "get#ShipContext", {shipmentId})).destination.accessCode
            } finally {
                ec.entity
                    .find("mantle.party.contact.PostalAddress")
                    .condition({contactMechId: code.contactMechId})
                    .useCache(false)
                    .one()
                    .set("accessCode", code.accessCode)
                    .update()
                if (!disabled) ec.artifactExecution.enableAuthz()
            }
        }
        return {
            lostCode: lostCode(),
            context: asUser("warehouse.ship", () => invoke(shipping + "get#ShipContext", {shipmentId})),
            toShip: asUser("warehouse.ship", () => invoke(shipping + "get#ShipContext", {facilityId: ids.facilityId})),
            rates: asUser("warehouse.ship", () => invoke(task + "get#ShipmentRates", {shipmentId}), false),
            shipper: asUser("warehouse.ship", () => lib.page("Shipping/Ship", {shipmentId}, "html")),
            reader: asUser("warehouse.read", () => lib.page("Shipping/Ship", {shipmentId}, "html")),
            readerContext: asUser("warehouse.read", () => refusal(shipping + "get#ShipContext", {shipmentId})),
            queue: asUser("warehouse.ship", () =>
                invoke("ironstone.warehouse.HomeServices.get#Home", {facilityId: ids.facilityId}).queueRows.find(
                    row => row.operation === "shipping"
                )
            )
        }
    },
    then({lostCode, context, toShip, rates, shipper, reader, readerContext, queue}) {
        context.found == true
        context.packageRows.length == 2
        context.labelsByGateway == true
        context.gateway.shippingGatewayConfigId == "TEST_SHIPPING"
        context.destination.postalCode == "89119"
        // the door code of where it goes, for who ships it and no one else
        context.destination.accessCode == "#4417"
        context.origin.accessCode == null
        lostCode == "not readable"
        context.canShip == false
        context.blockers.some(row => row.code == "TRACKING_REQUIRED")
        toShip.shipmentRows.some(row => row.shipmentId == "BOSS_WH_SHIP_SHIP")
        rates.rateRows.some(
            row => row.rateSource == "gateway" && row.carrierPartyId == "TEST_CARRIER" && row.shippingTotal == "14"
        )
        rates.rateRows.some(row => row.rateSource == "local")
        shipper.errors == []
        shipper.output.includes("Ship demo bracket")
        shipper.output.includes("Buy labels")
        shipper.output.includes("Test Carrier")
        shipper.output.includes("Door or gate code: #4417")
        reader.errors == []
        !reader.output.includes("Ship demo bracket")
        !reader.output.includes("#4417")
        reader.output.includes("Shipping needs the ship permission")
        readerContext.includes("PERMISSION_DENIED")
        queue.readyCount >= 1
        queue.waitingCount != null
    }
})

feature("labels are bought, a failed print keeps them and offers a reprint, and the shipment ships", {
    when() {
        const run = (service, parameters) => asUser("warehouse.ship", () => refusalOrResult(service, parameters), false)
        const labels = run(task + "request#PackageLabels", {operationKey: "p13-boss-labels", shipmentId})
        // one package's label refunded and bought again: the first is listed with the file it was issued with
        const {shipmentPackageSeqId, trackingCode} = labels.result.packages[0]
        run(task + "refund#PackageLabels", {operationKey: "p13-boss-refund", shipmentId, shipmentPackageSeqId})
        run(task + "request#PackageLabels", {operationKey: "p13-boss-again", shipmentId, shipmentPackageSeqId})
        const earlier = asUser("warehouse.ship", () => {
            const rows = invoke(shipping + "get#ShipContext", {shipmentId}).earlierLabelRows
            const {shipmentPackageLabelId} = rows[0]
            return {rows, trackingCode, file: invoke(shipping + "get#LabelDocument", {shipmentId, shipmentPackageLabelId}).fileBytes,
                foreign: refusal(shipping + "get#LabelDocument", {shipmentId: "BOSS_WH_NONE", shipmentPackageLabelId})}
        })
        const printed = asUser(
            "warehouse.ship",
            () =>
                invoke("mantle.facility.PrintServices.dispatch#Document", {
                    facilityId: ids.facilityId,
                    printerPurposeEnumId: "PtpPackageLabel",
                    documentType: "shipmentLabel",
                    shipmentId
                }),
            false
        )
        const afterPrint = asUser("warehouse.ship", () => lib.page("Shipping/Ship", {shipmentId}, "html"))
        const shipped = run(task + "ship#OutgoingShipment", {operationKey: "p13-boss-ship", shipmentId})
        // the shipment's own packages (a filter: the suite's other shipments page it off the first page); its tracking code
        // is in the rows only, as the filter field echoes the shipment id
        const tracking = asUser("warehouse.ship", () => lib.page("Shipping/PackageTracking", {show: "all", shipmentId}, "html"))
        const trackingRows = asUser("warehouse.ship", () =>
            invoke(shipping + "get#Tracking", {facilityId: ids.facilityId, show: "due", shipmentId})
        )
        return {labels, printed, afterPrint, shipped, tracking, trackingRows, earlier}
    },
    then({labels, printed, afterPrint, shipped, tracking, trackingRows, earlier}) {
        labels.result.resultCode == "LABELED"
        labels.result.doneCount == 2
        printed.printed == false
        printed.reprintable == true
        afterPrint.errors == []
        afterPrint.output.includes("Reprint")
        earlier.rows.length == 1 && earlier.rows[0].trackingCode == earlier.trackingCode && earlier.rows[0].statusText == "Refunded"
        earlier.file.length > 100 && earlier.foreign.includes("RECORD_UNAVAILABLE")
        afterPrint.output.includes("Earlier labels") && afterPrint.output.includes(earlier.trackingCode)
        afterPrint.output.includes("1ZTEST")
        shipped.result.resultCode == "SHIPPED"
        tracking.errors == []
        tracking.output.includes("BOSS_WH_SHIP_SHIP")
        tracking.output.includes("1ZTEST")
        trackingRows.trackingRows.length == 2
        trackingRows.trackingRows.every(row => row.carrierName == "Test Carrier" && row.shipped)
    }
})
// Big-Reviews1 E:C1-6: Un-ship on ShipmentDetail is the Warehouse administrator's and the shipping manager's (SHIPMENT_UNSHIP);
// a shipper, who only ships, is refused by the screen's check and by Mantle's unship#Shipment itself, and another
// organization's shipment is not available. The shipment shipped above goes back to packed and ships again through the usual service.
feature(
    "the shipping manager un-ships the shipped shipment; a shipper and another organization's shipment are refused",
    {
        when() {
            const post = (path, parameters) => lib.page(path, parameters, "qvt").errors.join(" | ")
            const statusOf = () =>
                ec.entity
                    .find("mantle.shipment.Shipment")
                    .condition("shipmentId", shipmentId)
                    .useCache(false)
                    .disableAuthz()
                    .one().statusId
            const unship = {shipmentId, reason: "Left on the dock"}
            const shipper = asUser("warehouse.ship", () =>
                post("Shipping/ShipmentDetail/unshipShipment", Object.assign({operationKey: "c16-spec-shipper"}, unship))
            )
            const shipperService = asUser(
                "warehouse.ship",
                () => refusal(task + "unship#Shipment", Object.assign({operationKey: "c16-spec-shipper-service"}, unship)),
                false
            )
            const other = asRetailAdmin(() =>
                post("Shipping/ShipmentDetail/unshipShipment", {
                    shipmentId: ids.otherShipmentId,
                    reason: "Not ours",
                    operationKey: "c16-spec-other"
                })
            )
            const before = statusOf()
            const manager = asUser("warehouse.shippingmanager", () =>
                post("Shipping/ShipmentDetail/unshipShipment", Object.assign({operationKey: "c16-spec-manager"}, unship))
            )
            const unshipped = statusOf()
            const again = asUser(
                "warehouse.ship",
                () => refusalOrResult(task + "ship#OutgoingShipment", {operationKey: "c16-spec-ship-again", shipmentId}),
                false
            )
            // a package's delivery recorded in PackageTracking's list, drawn in place: its shipment is not named for the page's
            // address, or the list would show only that shipment from then on
            const delivery = asUser("warehouse.ship", () =>
                lib.page(
                    "Shipping/PackageTracking/recordDelivery",
                    {
                        shipmentId,
                        shipmentPackageSeqId: "01",
                        recipientName: "Front desk",
                        operationKey: "c16-spec-delivery",
                        // what a form in a row says of the page: it has no shipment
                        moquiPageValues: "shipmentId="
                    },
                    "tui"
                )
            )
            return {shipper, shipperService, other, before, manager, unshipped, again, delivery, after: statusOf()}
        },
        then(r) {
            r.shipper.includes("PERMISSION_DENIED")
            r.shipperService.includes("PERMISSION_DENIED")
            r.other.includes("RECORD_UNAVAILABLE")
            r.before == "ShipShipped"
            r.manager == ""
            r.unshipped == "ShipPacked"
            r.again.error == ""
            r.after == "ShipShipped"
            r.delivery.errors == []
            r.delivery.output.includes("Delivery recorded")
            JSON.parse(r.delivery.output).screenParameters.shipmentId === undefined
        }
    }
)
feature("the label preview opens a stored label URL only when the server would fetch it (SEC-BAP-126)", {
    when() {
        const already = ec.artifactExecution.disableAuthz()
        const seg = ec.entity.find("mantle.shipment.ShipmentPackageRouteSeg").condition("shipmentId", shipmentId).list()[0]
        // every route segment of the package, as the preview reads the first it finds
        const segs = Array.from(
            ec.entity
                .find("mantle.shipment.ShipmentPackageRouteSeg")
                .condition({shipmentId, shipmentPackageSeqId: seg.shipmentPackageSeqId})
                .list()
        )
        const kept = segs.map(row => ({labelImage: row.labelImage, labelUrl: row.labelUrl}))
        const write = fieldsOf => {
            ec.artifactExecution.disableAuthz()
            segs.forEach((row, index) =>
                ec.entity
                    .find("mantle.shipment.ShipmentPackageRouteSeg")
                    .condition({
                        shipmentId,
                        shipmentPackageSeqId: row.shipmentPackageSeqId,
                        shipmentRouteSegmentSeqId: row.shipmentRouteSegmentSeqId
                    })
                    .one()
                    .setAll(fieldsOf(index))
                    .update()
            )
            if (!already) ec.artifactExecution.enableAuthz()
        }
        const preview = url => {
            write(() => ({labelImage: null, labelUrl: url}))
            return asUser("warehouse.ship", () =>
                refusal(shipping + "get#LabelDocument", {shipmentId, shipmentPackageSeqId: seg.shipmentPackageSeqId})
            )
        }
        try {
            return {refused: preview("javascript:alert(1)"), allowed: preview("https://labels.example.com/l.pdf")}
        } finally {
            write(index => kept[index])
        }
    },
    then({refused, allowed}) {
        refused.includes("LABEL_URL_REFUSED")
        allowed == ""
    }
})
function refusalOrResult(service, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(service).parameters(parameters).call() || {}
        return Object.assign({}, out, {error: ec.message.hasError() ? ec.message.getErrorsString() : ""})
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

feature("Carriers shows the test gateway with its account masked, edits for the Warehouse admin, and rates in CarrierTest", {
    when() {
        // a gateway another organization uses (its default): not listed, tested or rebound here (SEC-BAP-101)
        asUser("john.doe", () => {
            const make = (entity, values) => ec.service.sync().name("store#" + entity).parameters(values).call()
            make("mantle.shipment.carrier.ShippingGatewayConfig", {shippingGatewayConfigId: "BOSS_WH_OTHER_GW",
                description: "Services' gateway", testMode: "Y"})
            make("mantle.party.PartySetting", {partyId: "ORG_ZIZI_SERVICES", partySettingTypeId: "DefaultShipmentGatewayConfigId",
                settingValue: "BOSS_WH_OTHER_GW"})
        }, false)
        return {
            setup: asUser("warehouse.read", () => invoke(shipping + "get#CarrierSetup", {})),
            reader: asUser("warehouse.read", () => lib.page("Locations/Carriers", {}, "html")),
            manager: asRetailAdmin(() =>
                lib.page("Locations/Carriers", {testShipmentId: "BOSS_WH_SHIP_SHIP", testGatewayId: "BOSS_WH_OTHER_GW"}, "html")
            ),
            rebind: asRetailAdmin(() => refusal("mantle.shipment.carrier.CarrierSetupServices.store#ShippingGatewayCarrier",
                {shippingGatewayConfigId: "BOSS_WH_OTHER_GW", carrierPartyId: "TEST_CARRIER", gatewayAccountId: "THEIRS"}), false)
        }
    },
    then({setup, reader, manager, rebind}) {
        !setup.gatewayRows.some(row => row.shippingGatewayConfigId == "BOSS_WH_OTHER_GW")
        rebind.includes("GATEWAY_INVALID")
        // CarrierTest says why another gateway gives no rate, rather than showing none
        manager.output.includes("is not one this shipment may use")
        setup.gatewayRows.some(row => row.shippingGatewayConfigId == "TEST_SHIPPING" && row.modeText == "Test")
        setup.bindingRows.some(row => row.carrierPartyId == "TEST_CARRIER" && row.accountText == "•••• 0001")
        !JSON.stringify(setup).includes("TEST-ACCOUNT-0001")
        setup.canEdit == false
        reader.errors == []
        reader.output.includes("Test Carrier")
        // Add method is shown disabled with the reason, no dialog
        !reader.output.includes('id="AddMethodDialog"')
        reader.output.includes("Add method: Needs")
        manager.errors == []
        manager.output.includes("Add method")
        manager.output.includes("Carrier test")
    }
})

feature("Printers, the facility's Printers tab, the label sheets and the manifest", {
    when() {
        return {
            index: asUser("warehouse.read", () => lib.page("Locations/Printers", {}, "html")),
            tab: asUser("warehouse.facility", () =>
                lib.page("Locations/FacilityDetail/Printers", {facilityId: ids.facilityId}, "html")
            ),
            readerTab: asUser("warehouse.read", () =>
                lib.page("Locations/FacilityDetail/Printers", {facilityId: ids.facilityId}, "html")
            ),
            locations: asUser("warehouse.read", () =>
                invoke(shipping + "get#LabelSheet", {kind: "location", facilityId: ids.facilityId})
            ),
            boxes: asUser("warehouse.read", () => lib.page("Shipping/LabelSheet", {kind: "box"}, "html")),
            lot: asUser("warehouse.read", () =>
                invoke(shipping + "get#LabelSheet", {kind: "lot", ids: ids.lotId + "," + "NO_SUCH_LOT"})
            ),
            manifest: asUser("warehouse.read", () => lib.page("Shipping/Manifest", {facilityId: ids.facilityId}, "html"))
        }
    },
    then({index, tab, readerTab, locations, boxes, lot, manifest}) {
        index.errors == []
        index.output.includes("Dock label printer")
        tab.errors == []
        tab.output.includes("Bind printer")
        tab.output.includes("Package Label")
        readerTab.errors == []
        !readerTab.output.includes("Bind printer")
        locations.labels.length > 3
        locations.labels[0].svg.startsWith("<svg")
        boxes.errors == []
        boxes.output.includes("Small carton")
        lot.labels.length == 1
        manifest.errors == []
        manifest.output.includes("Carrier manifest")
    }
})

feature("InvoiceDetail's Warehouse context shows the shipment's invoice, with amounts only for financial read", {
    when() {
        return {
            evidence: asUser("warehouse.read", () => invoke(shipping + "get#InvoiceEvidence", {invoiceId: "BOSS_WH_INV_SHIP"})),
            page: asUser("warehouse.read", () => lib.page("Orders/InvoiceDetail", {invoiceId: "BOSS_WH_INV_SHIP"}, "html")),
            other: asUser("warehouse.read", () => lib.page("Orders/InvoiceDetail", {invoiceId: "NO_SUCH_INVOICE"}, "html"))
        }
    },
    then({evidence, page, other}) {
        evidence.found == true
        evidence.financialRead == false
        evidence.invoice.postedText == "Posting unavailable"
        evidence.invoice.totalText == null
        evidence.lineRows[0].amountText == null
        evidence.lineRows[0].shipmentsText == "BOSS_WH_SHIP_SHIP"
        page.errors == []
        page.output.includes("Lines and their shipments")
        page.output.includes("Ship demo bracket")
        other.errors == []
        other.output.includes("it bills no shipment")
    }
})
