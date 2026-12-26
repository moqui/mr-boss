// Warehouse P12 in BOSS (impl-warehouse P12): the Pack task shows the demo's picked shipment with its lines, the facility's
// box types and the packer's actions (a reader reads it); Home counts the packing queue; ShipmentDetail's outbound branch
// opens Pack; BoxTypes and FacilityDetail's Box types tab list the demo cartons; MaterialIssueReceipt shows the demo kit's
// components; the packing slip, contents and inserts print; Zizi's books cost kits from their components. The guarded
// packs, completion, reopen and the kit's cost are mr-mantle's WarehousePacking spec; access is WarehouseAccess.
const lib = ec.resource.script("component://mr-boss/test/Warehouse/WarehouseSpecLib.js")
const {ids, asUser, invoke, refusal} = lib
const packing = "ironstone.warehouse.PackingServices."
const amount = value => (value == null ? null : value.toNumber())
const DIMENSION = "mantle.product.ProductUomDimension"
const LINE = "mantle.shipment.ShipmentItemSource"
const PACKAGE = "mantle.shipment.ShipmentPackage"
const ITEM = "mantle.shipment.ShipmentItem"
const SHEET_LINE = {
    shipmentItemSourceId: "BOSS_WH_T_SHEET",
    shipmentId: "BOSS_WH_SHIP_SHEET_OUT",
    productId: "BOSS_WH_SHEET",
    stockOwnerPartyId: "ORG_ZIZI_RETAIL",
    dispatchOrganizationPartyId: "ORG_ZIZI_RETAIL",
    statusId: "SisPending",
    quantity: "12",
    quantityNotHandled: "0"
}
spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("the Pack task shows the picked shipment's lines and the facility's cartons, with actions only for the packer", {
    when() {
        return {
            context: asUser("warehouse.pack", () => invoke(packing + "get#PackContext", {shipmentId: "BOSS_WH_SHIP_PACK"})),
            packer: asUser("warehouse.pack", () => lib.page("Shipping/Pack", {shipmentId: "BOSS_WH_SHIP_PACK"}, "html")),
            reader: asUser("warehouse.read", () => lib.page("Shipping/Pack", {shipmentId: "BOSS_WH_SHIP_PACK"}, "html")),
            toPack: asUser("warehouse.pack", () => invoke(packing + "get#PackContext", {facilityId: ids.facilityId})),
            queue: asUser("warehouse.pack", () =>
                invoke("ironstone.warehouse.HomeServices.get#Home", {facilityId: ids.facilityId}).queueRows.find(
                    row => row.operation === "packing"
                )
            )
        }
    },
    then({context, packer, reader, toPack, queue}) {
        context.found == true
        context.canPack == true
        context.lines.length == 1
        context.lines[0].productName == "Pack demo hinge"
        context.lines[0].picked == 4
        context.lines[0].left == 4
        context.boxOptions
            .map(row => row.value)
            .sort()
            .join() == "BOSS_WH_BOX_M,BOSS_WH_BOX_S"
        packer.errors == []
        packer.output.includes("Pack demo hinge")
        packer.output.includes("Pack into a package")
        packer.output.includes("Add package")
        reader.errors == []
        // the Pack task is for the pack capability only (F291): a reader sees no line
        !reader.output.includes("Pack demo hinge")
        reader.output.includes("Packing needs the pack permission")
        !reader.output.includes("Pack into a package")
        toPack.shipmentRows.some(row => row.shipmentId == "BOSS_WH_SHIP_PACK")
        queue.readyCount >= 1
        queue.waitingCount != null
    }
})

feature("a packing plan's sizes: a product's shipping sides, else its own, never a mix; for the packer, of their shipments", {
    when() {
        const sizes = (shipmentId = "BOSS_WH_SHIP_PACK") => invoke(packing + "get#PackSizes", {shipmentId})
        const hinge = () => sizes().products[0]
        // what the packer may not write
        const create = (entity, rows) => {
            ec.artifactExecution.disableAuthz()
            try {
                rows.forEach(row => ec.entity.makeValue(entity).setAll(row).create())
            } finally {
                ec.artifactExecution.enableAuthz()
            }
        }
        const side = (uomDimensionTypeId, value, more) => ({
            productUomDimensionId: "BOSS_WH_T_" + uomDimensionTypeId,
            productId: "BOSS_WH_PACKED",
            uomDimensionTypeId,
            value,
            uomId: "LEN_cm",
            ...more
        })
        const seen = asUser("warehouse.pack", () => {
            const none = hinge()
            create(DIMENSION, [side("Height", "2"), side("Diameter", "7")])
            const round = hinge()
            create(DIMENSION, [
                side("Depth", "10"),
                side("Width", "6"),
                side("ShippingDepth", "12"),
                side("ShippingWidth", "8"),
                // a market segment's own does not make the shipping size whole
                side("ShippingHeight", "9", {productUomDimensionId: "BOSS_WH_T_A", marketSegmentId: "BOSS_MKT_SEG_VIP"})
            ])
            const own = hinge()
            create(DIMENSION, [side("ShippingHeight", "4")])
            const shipping = hinge()
            // a line of the gasket sheet, whose quantity is in kilograms, one that was cancelled, and a package in a box that the
            // facility does not use
            create(ITEM, [{shipmentId: SHEET_LINE.shipmentId, productId: "BOSS_WH_PACKED", quantity: "4"}])
            create(LINE, [
                SHEET_LINE,
                {
                    ...SHEET_LINE,
                    shipmentItemSourceId: "BOSS_WH_T_CANCELLED",
                    productId: "BOSS_WH_PACKED",
                    statusId: "SisCancelled"
                }
            ])
            create(PACKAGE, [{shipmentId: SHEET_LINE.shipmentId, shipmentPackageSeqId: "T1", shipmentBoxTypeId: "USPS_SmFlat"}])
            return {
                kinds: {none, round, own, shipping},
                sheet: sizes(SHEET_LINE.shipmentId),
                planned: sizes("BOSS_WH_SHIP_BOXES"),
                foreign: refusal(packing + "get#PackSizes", {shipmentId: ids.otherShipmentId})
            }
        })
        return {
            ...seen,
            reader: asUser("warehouse.read", () => refusal(packing + "get#PackSizes", {shipmentId: "BOSS_WH_SHIP_PACK"}))
        }
    },
    then({kinds, planned, sheet, reader, foreign}) {
        assert.deepEqual(
            Object.values(kinds).map(row => [row.sizeKind, ...[row.depth, row.width, row.height].map(amount)]),
            [
                [null, null, null, null],
                ["round", 7, 7, 2],
                ["product", 10, 6, 2],
                ["shipping", 12, 8, 4]
            ]
        )
        ;[amount(kinds.none.weight), kinds.none.weightUomId, kinds.none.byPiece].join() == "0.5,WT_lb,true"
        assert.deepEqual(
            sheet.products.map(row => [row.productId, row.byPiece]),
            [["BOSS_WH_SHEET", false]]
        )
        sheet.boxes.map(box => [box.shipmentBoxTypeId, box.offered].join()).join(";") ==
            "BOSS_WH_BOX_M,true;BOSS_WH_BOX_S,true;USPS_SmFlat,false"
        planned.products
            .map(row => row.productName + ":" + row.depthUomId)
            .sort()
            .join() == "Box of label rolls:LEN_in,Cable kit:LEN_cm,Label printer:LEN_in,Scanner stand:LEN_in"
        planned.boxes
            .map(box => [box.description, amount(box.length), box.dimensionUomId, amount(box.maxWeight), box.offered].join())
            .join(";") == "Medium carton,16,LEN_in,40,true;Small carton,12,LEN_in,20,true"
        reader.includes("Packing needs the pack permission")
        foreign.includes("RECORD_UNAVAILABLE")
    },
    cleanup() {
        asUser(
            "john.doe",
            () => {
                ec.entity.find(DIMENSION).condition("productUomDimensionId", "like", "BOSS_WH_T_%").deleteAll()
                ec.entity.find(LINE).condition("shipmentItemSourceId", "like", "BOSS_WH_T_%").deleteAll()
                const {shipmentId} = SHEET_LINE
                ec.entity.find(ITEM).condition({shipmentId, productId: "BOSS_WH_PACKED"}).deleteAll()
                ec.entity.find(PACKAGE).condition({shipmentId, shipmentPackageSeqId: "T1"}).deleteAll()
            },
            false
        )
    }
})

feature("ShipmentDetail opens Pack and refuses another organization's; the kit's MaterialIssueReceipt lists its components", {
    when() {
        return asUser("warehouse.pack", () => ({
            detail: lib.page("Shipping/ShipmentDetail", {shipmentId: "BOSS_WH_SHIP_PACK"}, "html"),
            foreign: lib.page("Shipping/ShipmentDetail", {shipmentId: ids.otherShipmentId}, "html"),
            kit: lib.page(
                "Inventory/MaterialIssueReceipt",
                {sourceType: "shipmentAssembly", sourceId: "BOSS_WH_SHIP_KIT"},
                "html"
            ),
            source: invoke(packing + "get#MaterialSource", {sourceType: "shipmentAssembly", sourceId: "BOSS_WH_SHIP_KIT"}),
            pack: invoke(packing + "get#PackContext", {shipmentId: "BOSS_WH_SHIP_KIT"})
        }))
    },
    then({detail, foreign, kit, source, pack}) {
        detail.errors == []
        // the Warehouse outbound branch, with no prices
        detail.output.includes("Items and sources")
        detail.output.includes("Pack demo hinge")
        !detail.output.includes("Unit price")
        foreign.output.includes("is not available")
        // the header's Pack (a test render shows a link's text, not its address)
        detail.output.includes("inventory_2</span> Pack</a>")
        kit.errors == []
        kit.output.includes("Kit assembly for shipment BOSS_WH_SHIP_KIT")
        source.materialRows
            .map(row => row.productId + ":" + row.required)
            .sort()
            .join() == "BOSS_WH_KIT_PLATE:1,BOSS_WH_KIT_SCREW:2"
        source.financialRead == false
        pack.assemblyLines.length == 2
        pack.lines[0].assembly == true
    }
})

feature("BoxTypes and FacilityDetail's Box types tab list the demo cartons; the facility admin edits them", {
    when() {
        return {
            reader: asUser("warehouse.read", () => lib.page("Locations/BoxTypes", {}, "html")),
            admin: asUser("warehouse.facility", () => lib.page("Locations/BoxTypes", {}, "html")),
            tab: asUser("warehouse.facility", () =>
                lib.page("Locations/FacilityDetail/BoxTypes", {facilityId: ids.facilityId}, "html")
            ),
            types: asUser("warehouse.read", () => invoke(packing + "get#BoxTypes", {facilityId: ids.facilityId}))
        }
    },
    then({reader, admin, tab, types}) {
        reader.errors == []
        reader.output.includes("Medium carton")
        // New box type is shown disabled with the reason, no dialog
        !reader.output.includes('id="NewBoxTypeDialog"')
        reader.output.includes("New box type: Needs")
        admin.errors == []
        admin.output.includes("New box type")
        tab.errors == []
        tab.output.includes("Small carton")
        tab.output.includes("Box types used here")
        types.codeRows.some(row => row.carrierPartyId == "UPS" && row.packagingTypeCode == "02")
        types.boxRows.filter(row => row.usedHere).length == 2
    }
})

feature("the packing slip, the package contents and the inserts print, and Zizi's books cost kits from their components", {
    when() {
        return asUser("warehouse.pack", () => ({
            slip: lib.page("Shipping/PackingSlip", {shipmentId: "BOSS_WH_SHIP_PACK"}, "html"),
            contents: lib.page("Shipping/PackingSlip", {shipmentId: "BOSS_WH_SHIP_PACK", document: "contents"}, "html"),
            foreign: lib.page("Shipping/PackingSlip", {shipmentId: ids.otherShipmentId}, "html"),
            // Retail's kit cost, its operation policy's, else the company's it inherits (R42)
            kitCost: ec.resource.script("component://mr-mantle/service/mantle/work/KitCost.js").enabled("ORG_ZIZI_RETAIL")
                ? "Y"
                : "N"
        }))
    },
    then({slip, contents, foreign, kitCost}) {
        slip.errors == []
        slip.output.includes("Packing slip · shipment BOSS_WH_SHIP_PACK")
        slip.output.includes("Pack demo hinge")
        contents.errors == []
        contents.output.includes("Package contents")
        foreign.output.includes("This shipment is not available")
        kitCost == "Y"
    }
})
