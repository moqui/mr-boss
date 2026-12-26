// Warehouse facilities and locations (impl-warehouse P2; design-warehouse §12): Facilities as a list and tree of the
// user's facilities, FacilityDetail's header and tabs with the Warehouse context, a facility administrator building a
// facility with its locations and their statuses through the screens' transitions (Mantle's store#Facility,
// store#FacilityLocation, store#FacilityLocationType, close#FacilityLocation), a parent cycle and a close of a location
// that holds stock refused, a reader who reads but cannot edit, the choices, and EquipmentDetail's Warehouse context. The
// Mantle rules themselves are mr-mantle's WarehouseFacilities spec.
const lib = ec.resource.script("component://mr-boss/test/Warehouse/WarehouseSpecLib.js")
const {ids, asUser, refusal, invoke, page} = lib
const facilities = "ironstone.warehouse.FacilityServices."
const detail = "Locations/FacilityDetail"
const created = ["BOSS_WH_P2_SITE", "BOSS_WH_P2_HALL", "BOSS_WH_P2_CHILD"]

function cleanupFixtures() {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        const ownIds = Array.from(
            ec.entity.find("mantle.facility.Facility").condition("facilityName", "like", "P2 walk%").list()
        ).map(row => row.facilityId)
        for (const facilityId of created.concat(ownIds)) {
            for (const {assetId} of ec.entity.find("mantle.product.asset.Asset").condition("facilityId", facilityId).list())
                ec.entity.find("mantle.product.issuance.AssetReservation").condition("assetId", assetId).deleteAll()
            for (const count of ec.entity
                .find("mantle.product.asset.PhysicalInventory")
                .condition("facilityId", facilityId)
                .list())
                ec.entity
                    .find("mantle.product.asset.InventoryCount")
                    .condition("physicalInventoryId", count.physicalInventoryId)
                    .deleteAll()
            for (const entity of [
                "mantle.product.asset.PhysicalInventoryCount",
                "mantle.product.asset.PhysicalInventory",
                "mantle.product.asset.Asset",
                "mantle.facility.FacilityLocation",
                "mantle.facility.FacilityLocationType",
                "mantle.facility.FacilityContactMech"
            ])
                ec.entity.find(entity).condition("facilityId", facilityId).deleteAll()
            ec.entity
                .find("mantle.facility.Facility")
                .condition("parentFacilityId", facilityId)
                .updateAll({parentFacilityId: null})
            ec.entity.find("mantle.facility.Facility").condition("facilityId", facilityId).deleteAll()
        }
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
// a screen transition as the client posts it, with its errors
function post(path, parameters) {
    const result = page(path, parameters, "qvt")
    return result.errors.join(" | ")
}

spec({
    setupSpec() {
        cleanupFixtures()
        // a Retail facility inside another organization's facility, which its readers cannot see
        const wasDisabled = ec.artifactExecution.disableAuthz()
        try {
            ec.service
                .sync()
                .name("create#mantle.facility.Facility")
                .parameters({
                    facilityId: "BOSS_WH_P2_CHILD",
                    facilityName: "P2 child of another",
                    ownerPartyId: "ORG_ZIZI_RETAIL",
                    parentFacilityId: ids.otherFacilityId
                })
                .call()
        } finally {
            if (!wasDisabled) ec.artifactExecution.enableAuthz()
        }
    },
    cleanupSpec() {
        cleanupFixtures()
    }
})

feature("reloading shipping addresses keeps one period for the warehouse and one for the receiving party", {
    when() {
        const {address} = ec.resource.script("component://mr-boss/test/Warehouse/WarehouseStandaloneLib.js")
        const contactMechId = "BOSS_WH_P2_ORIGIN"
        const owner = {facilityId: "BOSS_WH_P2_CHILD"}
        const wasDisabled = ec.artifactExecution.disableAuthz()
        try {
            address(contactMechId, "84101", owner)
            address(contactMechId, "84101", owner)
            const recipient = {partyId: "ORG_ZIZI_RETAIL"}
            address(contactMechId, "84101", recipient)
            address(contactMechId, "84101", recipient)
            const rows = ec.entity.find("mantle.facility.FacilityContactMech").condition({...owner, contactMechId}).list()
            const recipients = ec.entity.find("mantle.party.contact.PartyContactMech").condition({...recipient, contactMechId}).list()
            return {links: Array.from(rows, row => [row.facilityContactMechId, row.contactMechPurposeId]),
                dest: Array.from(recipients, row => [row.partyContactMechId, row.contactMechPurposeId])}
        } finally {
            for (const entity of ["mantle.facility.FacilityContactMech", "mantle.party.contact.PartyContactMech",
                "mantle.party.contact.PostalAddress", "mantle.party.contact.ContactMech"])
                ec.entity.find(entity).condition({contactMechId}).deleteAll()
            if (!wasDisabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({links, dest}) {
        links == [["BOSS_WH_P2_ORIGIN", "PostalShippingOrigin"]]
        dest == [["BOSS_WH_P2_ORIGIN", "PostalShippingDest"]]
    }
})

feature("a reader lists their organization's facilities as a tree by parent, searched ignoring case", {
    when() {
        return asUser("warehouse.read", () => ({
            all: invoke(facilities + "get#Facilities", {}).facilityList,
            east: invoke(facilities + "get#Facilities", {text: "EAST"}).facilityList.map(row => row.facilityId),
            children: invoke(facilities + "get#Facilities", {parentFacilityId: ids.facilityId}).facilityList.map(
                row => row.facilityId
            ),
            percent: invoke(facilities + "get#Facilities", {text: "%"}).facilityList.length,
            list: page("Locations/Facilities"),
            tree: page("Locations/Facilities/facilityChildren", {parentFacilityId: ids.facilityId})
        }))
    },
    then({all, east, children, percent, list, tree}) {
        all.some(row => row.facilityId === ids.facilityId)
        all.some(row => row.facilityId === "BOSS_WH_ANNEX" && row.parentFacilityId === ids.facilityId)
        !all.some(row => row.facilityId === ids.otherFacilityId)
        all.find(row => row.facilityId === ids.facilityId).childCount >= 1
        east == [ids.eastFacilityId]
        // the annex, and Manufacturing's two demo lines under the warehouse (impl-manufacturing P1, F16); other specs may
        // add their own lines under it (ManufacturingWorkCentersUsable's cell)
        ["BOSS_MFG_LINE_A", "BOSS_MFG_LINE_B", "BOSS_WH_ANNEX"].every(id => children.includes(id))
        children.every(id => id === "BOSS_WH_ANNEX" || id.startsWith("BOSS_MFG_"))
        percent == 0
        list.errors == []
        list.output.includes("Biziwork Retail East Warehouse")
        // New facility is shown disabled with the reason, no dialog
        !list.output.includes('id="NewFacilityDialog"')
        list.output.includes("New facility: Needs")
        tree.output.includes("BOSS_WH_ANNEX")
    }
})

const tabs = [
    {tab: "Overview", text: "Forklift 2"},
    {tab: "Children", text: "Biziwork Retail Warehouse Annex"},
    {tab: "Locations", text: "Shipping Dock"},
    {tab: "Products", text: "Product policies"},
    {tab: "Schedules", text: "Bookings in the next 14 days"},
    {tab: "Files", text: "WarehouseFacilityFiles"},
    {tab: "Conversation", text: "WarehouseFacilityConversation"}
]
function both(tab, facilityId) {
    const header = page(detail + "/" + tab, {facilityId})
    const alone = page(detail + "/" + tab, {facilityId, lastStandalone: "true"})
    return {output: header.output + alone.output, errors: header.errors.concat(alone.errors)}
}
feature("FacilityDetail's #tab tab renders for a reader, without edit actions, and for the facility admin with them", {
    where: tabs,
    when({tab}) {
        return {
            // the header (the shell's level) and the tab alone, as the client loads it after the header
            reader: asUser("warehouse.read", () => both(tab, ids.facilityId)),
            admin: asUser("warehouse.facility", () => both(tab, ids.facilityId)),
            other: asUser("warehouse.read", () => both(tab, ids.otherFacilityId))
        }
    },
    then({reader, admin, other, text, tab}) {
        reader.errors == []
        reader.output.includes(text)
        reader.output.includes("Biziwork Retail Warehouse")
        !reader.output.includes("Edit facility")
        !reader.output.includes("New location")
        admin.errors == []
        admin.output.includes("Edit facility")
        other.output.includes("This facility is not available in this app.")
        // Files and Conversation are server-static: their sections are decided in the client, so the template is sent
        tab === "Files" || tab === "Conversation" || !other.output.includes(text)
    }
})

feature("FacilityDetail's terminal level draws its tabs as links, the current one primary", {
    when() {
        const r = asUser("warehouse.read", () => page(detail + "/Locations", {facilityId: ids.facilityId}, "tui"))
        const nodes = (function walk(node) { return [node].concat(...(node.c || []).map(walk)) })(JSON.parse(r.output))
        return {errors: r.errors, tabRow: nodes.find(node => node.id === "FacilityTabRow"),
            tabLinks: nodes.find(node => node.id === "FacilityTabLinks")}
    },
    then({errors, tabRow, tabLinks}) {
        errors == []
        ["Overview", "Children", "Locations", "Files"].every(tab => tabRow.c.some(link => link.id === "FacilityTab_" + tab))
        tabRow.c.every(link => link.t === "link" && link.url.includes("/FacilityDetail/") && link.url.includes("facilityId=" + ids.facilityId))
        tabRow.c.filter(link => link.btnType === "primary").map(link => link.id) == ["FacilityTab_Locations"]
        // the html link buttons are left out of the terminal
        tabLinks.c == []
    }
})

feature("the Locations tab leaves out a closed location until asked, and shows each type's status", {
    when() {
        return asUser("warehouse.facility", () => ({
            open: invoke(facilities + "get#FacilityLocations", {facilityId: ids.facilityId, pageSize: 100}),
            all: invoke(facilities + "get#FacilityLocations", {facilityId: ids.facilityId, includeClosed: true, pageSize: 100}),
            choice: invoke(facilities + "get#FacilityChoices", {choice: "locations", facilityId: ids.facilityId, term: "0"})
                .options,
            // Big-Reviews1 E:C1-8: the pick bin's fill as Mantle's get#Capacity measures it (called here with artifact
            // authorization off; the tab calls it in the screen's service)
            bin: asUser(
                "warehouse.facility",
                () =>
                    invoke("mantle.facility.PutawayServices.get#Capacity", {
                        facilityId: ids.facilityId,
                        locationSeqIds: ["01020301"]
                    }).capacityRows[0],
                false
            )
        }))
    },
    then({open, all, choice, bin}) {
        !open.locationList.some(row => row.locationSeqId === "0199")
        all.locationList.find(row => row.locationSeqId === "0199").closed == true
        open.locationList.find(row => row.locationSeqId === "0601").typeText == "Shipping Dock"
        open.locationTypeList.find(row => row.locationTypeEnumId === "FltQuarantine").autoStatusId == "AstQuarantine"
        open.locationTypeList.find(row => row.locationTypeEnumId === "FltShipDock").autoStatusText == "Unchanged"
        open.canEdit == true
        !choice.some(row => row.value === "0199")
        choice.some(row => row.value === "0601")
        // a location with a capacity shows what is used and free there, one without none
        open.locationList
            .find(row => row.locationSeqId === "01020301")
            .usedText.startsWith(ec.l10n.format(toDecimal(bin.occupied), "#,##0.###"))
        open.locationList.find(row => row.locationSeqId === "01020301").freeText ==
            ec.l10n.format(toDecimal(bin.remaining), "#,##0.###") + " " + bin.capacityUnitText
        open.locationList.find(row => row.locationSeqId === "0601").usedText == ""
    }
})

feature("the map of locations has each one's address, stock, holds and share in use, and its open work only for who may read it", {
    when() {
        const map = (username, more = {}) =>
            asUser(username, () => {
                const {locations, ...rest} = invoke(facilities + "get#LocationMap", {facilityId: ids.facilityId, ...more})
                return {...rest, at: Object.fromEntries(Array.from(locations).map(row => [row.locationSeqId, row]))}
            })
        return {
            admin: map("warehouse.admin"),
            reader: map("warehouse.read"),
            all: map("warehouse.read", {includeClosed: true}),
            few: map("warehouse.read", {limit: 2}),
            // the fill as Mantle's get#Capacity measures it, bin by bin
            bins: asUser(
                "warehouse.admin",
                () =>
                    invoke("mantle.facility.PutawayServices.get#Capacity", {
                        facilityId: ids.facilityId,
                        locationSeqIds: ["01010101", "01020301", "0103020201"]
                    }).capacityRows,
                false
            ),
            refused: asUser("warehouse.facility", () =>
                refusal(facilities + "get#LocationMap", {facilityId: ids.otherFacilityId})
            )
        }
    },
    then({admin, reader, all, few, bins, refused}) {
        const held = admin.at["0103020201"]
        assert.deepEqual([held.areaId, held.aisleId, held.sectionId, held.levelId, held.positionId], ["01", "03", "02", "02", "01"])
        assert.deepEqual([held.products, ...["onHand", "held"].map(field => held[field].toNumber())], [1, 24, 24])
        // what is in quarantine is held back as well
        admin.at["0901"].held > 0
        admin.at["0901"].held == admin.at["0901"].onHand
        Array.from(bins).every(bin => toDecimal(admin.at[bin.locationSeqId].used).compare(bin.occupied) === 0)
        // stock in kilograms where the capacity is a count: nothing is said of the share
        admin.at["01010201"].capacity != null && admin.at["01010201"].used == null
        admin.at["01020201"].picks > 0
        admin.at["01020301"].counts > 0
        admin.at["01020201"].counts == 0
        assert.deepEqual([admin.canPick, admin.canCount, admin.canEdit], [true, true, true])
        // one who may read neither picks nor counts is told nothing of them, not that there are none
        assert.deepEqual([reader.canPick, reader.canCount, reader.canEdit], [false, false, false])
        reader.at["01020201"].picks == null
        reader.at["01020301"].counts == null
        reader.at["0199"] == null
        all.at["0199"].closed == true
        Object.keys(few.at).length == 2
        few.more > 30
        refused.includes("RECORD_UNAVAILABLE")
    }
})

feature("the map adds up the weight of several products in the unit of their place, and what is finished there is no open work", {
    when() {
        const facilityId = "BOSS_WH_P2_CHILD"
        const at = {facilityId, locationSeqId: "P2W"}
        const wasDisabled = ec.artifactExecution.disableAuthz()
        try {
            const make = (entity, fields) => ec.entity.makeValue(entity).setAll(fields).create()
            make("mantle.facility.FacilityLocation", {...at, locationTypeEnumId: "FltPick", capacity: 10, capacityUomId: "WT_kg"})
            const stock = (assetId, productId, quantity, more) =>
                make("mantle.product.asset.Asset", {
                    assetId,
                    assetTypeEnumId: "AstTpInventory",
                    classEnumId: "AsClsInventoryFin",
                    statusId: "AstAvailable",
                    productId,
                    ownerPartyId: "ORG_ZIZI_RETAIL",
                    hasQuantity: "Y",
                    quantityOnHandTotal: quantity,
                    availableToPromiseTotal: quantity,
                    ...more
                })
            // of half a pound and of a pound each, and one that lies nowhere
            stock("BOSS_WH_P2_A", "BOSS_WH_PACKED", 4, at)
            stock("BOSS_WH_P2_B", "BOSS_WH_SHIPPED", 3, {...at, statusId: "AstOnHold"})
            stock("BOSS_WH_P2_C", "BOSS_WH_SERIAL", 1, {facilityId})
            const picked = (assetReservationId, quantityNotIssued) =>
                make("mantle.product.issuance.AssetReservation", {
                    assetReservationId,
                    assetId: "BOSS_WH_P2_A",
                    productId: "BOSS_WH_PACKED",
                    quantity: 2,
                    quantityNotIssued
                })
            picked("BOSS_WH_P2_OPEN", 2)
            picked("BOSS_WH_P2_DONE", 0)
            const counted = (physicalInventoryId, statusId) => {
                const count = {physicalInventoryId, organizationPartyId: "ORG_ZIZI_RETAIL"}
                make("mantle.product.asset.PhysicalInventory", {...count, statusId, facilityId})
                make("mantle.product.asset.InventoryCount", {physicalInventoryId, countModeEnumId: "CntModeCycle"})
                make("mantle.product.asset.PhysicalInventoryCount", {
                    ...count,
                    ...at,
                    physicalInventoryCountId: physicalInventoryId,
                    productId: "BOSS_WH_PACKED"
                })
            }
            counted("BOSS_WH_P2_OPEN", "PIInProgress")
            counted("BOSS_WH_P2_DONE", "PIComplete")
        } finally {
            if (!wasDisabled) ec.artifactExecution.enableAuthz()
        }
        return asUser("warehouse.admin", () => {
            const map = invoke(facilities + "get#LocationMap", {facilityId})
            const bins = {facilityId, locationSeqIds: ["P2W"]}
            ec.artifactExecution.disableAuthz()
            return {map, bin: invoke("mantle.facility.PutawayServices.get#Capacity", bins).capacityRows[0]}
        })
    },
    then({map, bin}) {
        const [place] = map.locations
        map.locations.length == 1
        place.products == 2
        // 5 pounds, as Mantle's get#Capacity has it
        assert.equal(place.used.setScale(3, "HALF_UP").toNumber(), 2.268)
        toDecimal(place.used).compare(bin.occupied) == 0
        assert.deepEqual(
            [place.onHand, place.held].map(sum => sum.toNumber()),
            [7, 3]
        )
        place.picks == 1
        place.counts == 1
        map.unplacedProducts == 1
    }
})

feature("a facility admin builds a facility with an area, receiving, quarantine, staging and pick locations and their statuses", {
    when() {
        return asUser("warehouse.facility", () => {
            const create = post("Locations/Facilities/createFacility", {
                facilityName: "P2 walk site",
                facilityTypeEnumId: "FcTpWarehouse",
                ownerPartyId: "ORG_ZIZI_RETAIL"
            })
            const site = Array.from(
                ec.entity.find("mantle.facility.Facility").condition("facilityName", "P2 walk site").disableAuthz().list()
            )[0]
            const locations = [
                ["R01", "FltReceiving"],
                ["Q01", "FltQuarantine"],
                ["S01", "FltStaging"],
                ["P01", "FltPick"],
                ["D01", "FltShipDock"]
            ].map(([locationSeqId, locationTypeEnumId], index) =>
                post(detail + "/Locations/storeLocation", {
                    facilityId: site.facilityId,
                    isNew: "true",
                    locationSeqId,
                    locationTypeEnumId,
                    areaId: "A",
                    capacity: "10",
                    sequenceNum: String(index + 1)
                })
            )
            const statuses = [
                ["FltReceiving", "AstOnHold"],
                ["FltQuarantine", "AstQuarantine"],
                ["FltPick", "AstAvailable"]
            ].map(([locationTypeEnumId, autoStatusId]) =>
                post(detail + "/Locations/storeLocationType", {
                    facilityId: site.facilityId,
                    locationTypeEnumId,
                    autoStatusId,
                    changeReason: "New site setup"
                })
            )
            const child = post(detail + "/Children/createFacility", {
                facilityId: site.facilityId,
                parentFacilityId: site.facilityId,
                facilityName: "P2 walk hall",
                facilityTypeEnumId: "FcTpBuilding",
                ownerPartyId: "ORG_ZIZI_RETAIL"
            })
            const hall = Array.from(
                ec.entity.find("mantle.facility.Facility").condition("facilityName", "P2 walk hall").disableAuthz().list()
            )[0]
            const cycle = post(detail + "/updateFacility", {
                facilityId: site.facilityId,
                facilityName: "P2 walk site",
                ownerPartyId: "ORG_ZIZI_RETAIL",
                parentFacilityId: hall.facilityId
            })
            const found = invoke(facilities + "get#FacilityLocations", {facilityId: site.facilityId})
            return {create, site, locations, statuses, child, hall, cycle, found}
        })
    },
    then({create, site, locations, statuses, child, hall, cycle, found}) {
        create == ""
        site.ownerPartyId == "ORG_ZIZI_RETAIL"
        locations == ["", "", "", "", ""]
        statuses == ["", "", ""]
        found.locationList.map(row => row.locationSeqId) == ["R01", "Q01", "S01", "P01", "D01"]
        found.locationTypeList.find(row => row.locationTypeEnumId === "FltReceiving").autoStatusText == "On Hold"
        child == ""
        hall.parentFacilityId == site.facilityId
        cycle.includes("PARENT_CYCLE")
    }
})

feature("closing a location that holds stock is refused, naming the stock; an empty one closes", {
    when() {
        return asUser("warehouse.facility", () => ({
            stocked: post(detail + "/Locations/closeLocation", {
                facilityId: ids.facilityId,
                locationSeqId: "01020301",
                changeReason: "Consolidating"
            }),
            empty: post(detail + "/Locations/closeLocation", {
                facilityId: ids.eastFacilityId,
                locationSeqId: "E0801",
                changeReason: "Receiving moved"
            }),
            reopen: post(detail + "/Locations/reopenLocation", {
                facilityId: ids.eastFacilityId,
                locationSeqId: "E0801",
                changeReason: "Receiving back"
            }),
            row: ec.entity
                .find("mantle.facility.FacilityLocation")
                .condition({facilityId: ids.facilityId, locationSeqId: "01020301"})
                .disableAuthz()
                .one()
        }))
    },
    then({stocked, empty, reopen, row}) {
        stocked.includes("LOCATION_IN_USE")
        stocked.includes("BOSS_WH_LOT_AVAIL")
        row.thruDate == null
        empty == ""
        reopen == ""
    }
})

feature("a reader or an operator reads the facility but cannot edit it", {
    when() {
        const tryAll = user =>
            asUser(user, () => ({
                rename: post(detail + "/updateFacility", {facilityId: ids.facilityId, facilityName: "Renamed"}),
                location: post(detail + "/Locations/storeLocation", {
                    facilityId: ids.facilityId,
                    isNew: "true",
                    locationSeqId: "X01"
                }),
                close: post(detail + "/Locations/closeLocation", {
                    facilityId: ids.facilityId,
                    locationSeqId: "0601",
                    changeReason: "x"
                }),
                policy: post(detail + "/Products/storeProductPolicy", {
                    facilityId: ids.facilityId,
                    productId: "BOSS_WH_LOTTED",
                    minimumStock: "1",
                    changeReason: "x"
                }),
                read: invoke(facilities + "get#FacilityDetail", {facilityId: ids.facilityId})
            }))
        return {reader: tryAll("warehouse.read"), mover: tryAll("warehouse.move")}
    },
    then({reader, mover}) {
        reader.rename.includes("PERMISSION_DENIED")
        reader.location.includes("PERMISSION_DENIED")
        reader.close.includes("PERMISSION_DENIED")
        reader.policy.includes("PERMISSION_DENIED")
        reader.read.facility.facilityName == "Biziwork Retail Warehouse"
        reader.read.canEdit == false
        mover.rename.includes("PERMISSION_DENIED")
        mover.close.includes("PERMISSION_DENIED")
        mover.read.canEdit == false
    }
})

const choices = [
    {choice: "facilityTypes", selected: "FcTpDock"},
    {choice: "locationTypes", selected: "FltMorgue"},
    {choice: "reorderMethods", selected: null},
    {choice: "abcClasses", selected: "AbcC"},
    {choice: "assetStatuses", selected: "AstMorgue"},
    {choice: "owners", selected: "ORG_ZIZI_RETAIL"},
    {choice: "parents", selected: ids.eastFacilityId},
    {choice: "capacityUoms", selected: "VDRY_m3"},
    {choice: "locations", selected: "0991"},
    {choice: "products", selected: "BOSS_WH_SERIAL"}
]
feature("the #choice choice answers its options and the label of a selected value outside the page", {
    where: choices,
    when({choice, selected}) {
        return asUser("warehouse.facility", () => ({
            options: invoke(facilities + "get#FacilityChoices", {
                choice,
                facilityId: ids.facilityId,
                term: "zzzz-no-match",
                selected
            }).options,
            other: invoke(facilities + "get#FacilityChoices", {
                choice,
                facilityId: ids.facilityId,
                term: "zzzz-no-match",
                selected: choice === "parents" ? ids.otherFacilityId : "BOSS_PRD_FOREIGN_NO_SUCH"
            }).options
        }))
    },
    then({options, other, selected}) {
        selected == null || options.some(row => row.value === selected)
        other == []
    }
})
feature("an unknown choice and another organization's facility locations are refused", {
    when() {
        return asUser("warehouse.facility", () => ({
            unknown: refusal(facilities + "get#FacilityChoices", {choice: "everything"}),
            locations: refusal(facilities + "get#FacilityChoices", {choice: "locations", facilityId: ids.otherFacilityId})
        }))
    },
    then({unknown, locations}) {
        unknown.includes("Unknown facility choice")
        locations.includes("RECORD_UNAVAILABLE")
    }
})

feature("EquipmentDetail's Warehouse context shows the forklift's identity, operator and maintenance, and refuses stock", {
    when() {
        return asUser("warehouse.read", () => ({
            forklift: page("Locations/EquipmentDetail", {assetId: "BOSS_WH_FORKLIFT"}),
            stock: page("Locations/EquipmentDetail", {assetId: ids.assetId}),
            other: page("Locations/EquipmentDetail", {assetId: ids.otherAssetId}),
            data: invoke(facilities + "get#Equipment", {assetId: "BOSS_WH_FORKLIFT"})
        }))
    },
    then({forklift, stock, other, data}) {
        forklift.errors == []
        forklift.output.includes("Forklift 2")
        forklift.output.includes("FL-2026-002")
        forklift.output.includes("Warehouse Moves")
        forklift.output.includes("Oil Change")
        forklift.output.includes("1 maintenance jobs open")
        !forklift.output.includes("Net book value")
        data.financialRead == false
        data.bookRows == []
        stock.output.includes("This equipment is not available in this app.")
        other.output.includes("This equipment is not available in this app.")
    }
})

feature("editing a facility whose parent the user cannot see keeps the parent", {
    when() {
        return asUser("warehouse.facility", () => {
            const detail = invoke(facilities + "get#FacilityDetail", {facilityId: "BOSS_WH_P2_CHILD"})
            const saved = post(detail.facility ? "Locations/FacilityDetail/updateFacility" : "x", {
                facilityId: "BOSS_WH_P2_CHILD",
                facilityName: "P2 child, renamed",
                ownerPartyId: "ORG_ZIZI_RETAIL",
                parentFacilityId: detail.facility.storedParentFacilityId,
                originalParentFacilityId: detail.facility.storedParentFacilityId
            })
            return {
                detail,
                saved,
                row: ec.entity.find("mantle.facility.Facility").condition("facilityId", "BOSS_WH_P2_CHILD").disableAuthz().one()
            }
        })
    },
    then({detail, saved, row}) {
        detail.facility.parentName == ""
        detail.facility.storedParentFacilityId == ids.otherFacilityId
        saved == ""
        row.facilityName == "P2 child, renamed"
        row.parentFacilityId == ids.otherFacilityId
    }
})

feature(
    "a Warehouse administrator may edit another organization’s facility",
    {
        when() {
            const original = ec.entity
                .find("mantle.facility.Facility")
                .condition("facilityId", ids.otherFacilityId)
                .disableAuthz()
                .one()
            const rename = name =>
                post("Locations/FacilityDetail/updateFacility", {
                    facilityId: ids.otherFacilityId,
                    facilityName: name,
                    ownerPartyId: original.ownerPartyId,
                    parentFacilityId: original.parentFacilityId || "",
                    originalParentFacilityId: original.parentFacilityId || ""
                })
            return {
                admin: asUser("warehouse.admin", () => ({
                    canEdit: invoke(facilities + "get#FacilityDetail", {facilityId: ids.otherFacilityId}).canEdit,
                    renamed: rename("P2 admin rename")
                })),
                nameAfter: ec.entity.find("mantle.facility.Facility").condition("facilityId", ids.otherFacilityId).disableAuthz().one()
                    .facilityName,
                originalName: original.facilityName,
                facilityAdmin: asUser("warehouse.facility", () => ({
                    canEdit: invoke(facilities + "get#FacilityDetail", {facilityId: ids.facilityId}).canEdit
                }))
            }
        },
        then({admin, facilityAdmin, nameAfter, originalName}) {
            admin.canEdit == true
            nameAfter == "P2 admin rename"
            facilityAdmin.canEdit == true
        }
    }
)
