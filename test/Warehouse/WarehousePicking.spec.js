// Warehouse P11 in BOSS (impl-warehouse P11): the picker's overdue pick is a Today item; Home counts the picking queue,
// with an approved order part short of stock as its backorder, which CreatePicklists' Short of stock lists; OrderDetail
// shows the Warehouse fulfillment; the Pick task lists the demo picklist's line in pick order. The shared
// ShipmentDetail's outbound branch is WarehousePacking's render, ReceiptDetail WarehouseReceiving's. The guarded picks,
// the wave, short picks, put back and pick faces are mr-mantle's WarehousePicking spec; access is WarehouseAccess.
const lib = ec.resource.script("component://mr-boss/test/Warehouse/WarehouseSpecLib.js")
const {ids, asUser, invoke} = lib
spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("the picker's picklist still open from an earlier day is a Today item, and Home counts the picking queue", {
    when() {
        return {
            today: asUser("warehouse.pick", () => invoke("ironstone.warehouse.HomeServices.get#TodayItems", {}).items),
            reader: asUser("warehouse.read", () => invoke("ironstone.warehouse.HomeServices.get#TodayItems", {}).items),
            queue: asUser("warehouse.picksupervisor", () =>
                invoke("ironstone.warehouse.HomeServices.get#Home", {facilityId: ids.facilityId}).queueRows.find(
                    row => row.operation === "picking"
                )
            )
        }
    },
    then({today, reader, queue}) {
        today.some(
            item => item.title.includes("Pick Morning picks") && item.url.includes("PicklistDetail?workEffortId=BOSS_WH_LOAD")
        )
        !reader.some(item => String(item.title).includes("Morning picks"))
        queue.readyCount >= 1
        queue.lateCount >= 1
        queue.waitingCount != null
    }
})

// the demo sales order's reservation made short by n units (not available to promise), and a second reservation under its
// line for another product, as a pick assembly's component is reserved (componentShort units short, or removed when null)
function shortReservation(n, componentShort) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        const reservation = ec.entity.find("mantle.product.issuance.AssetReservation")
            .condition("assetReservationId", "BOSS_WH_RES_SO").one()
        reservation.set("quantityNotAvailable", n)
        reservation.update()
        const component = ec.entity.find("mantle.product.issuance.AssetReservation")
            .condition("assetReservationId", "BOSS_WH_RES_SO_COMP").one()
        if (component) component.delete()
        if (componentShort != null)
            ec.entity.makeValue("mantle.product.issuance.AssetReservation").setAll({assetReservationId: "BOSS_WH_RES_SO_COMP",
                assetId: "BOSS_WH_PICK_STOCK", productId: "BOSS_WH_SERIAL", orderId: "BOSS_WH_SO", orderItemSeqId: "01",
                quantity: 2, quantityNotIssued: 2, quantityNotAvailable: componentShort,
                reservedDate: ec.user.nowTimestamp}).create()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
feature("an approved order part short of stock is the picking queue's backorder, and Short of stock lists it by product", {
    given() {
        return {
            before: asUser("warehouse.pick", () =>
                invoke("ironstone.warehouse.HomeServices.get#Home", {facilityId: ids.facilityId}).queueRows.find(
                    row => row.operation === "picking"
                ).backorderCount
            )
        }
    },
    when() {
        shortReservation(2, 1)
        return asUser("warehouse.pick", () => ({
            home: invoke("ironstone.warehouse.HomeServices.get#Home", {facilityId: ids.facilityId}).queueRows,
            short: invoke("ironstone.warehouse.PickingServices.get#ShortOfStock", {facilityId: ids.facilityId}),
            page: lib.page("Picking/CreatePicklists", {facilityId: ids.facilityId, shortOfStock: "Y"}, "html"),
            refused: lib.page("Picking/CreatePicklists", {facilityId: "NO_SUCH_FACILITY", shortOfStock: "Y"}, "html")
        }))
    },
    then({before, home, short, page, refused}) {
        // one order part, though two of its reservations are short
        home.find(row => row.operation === "picking").backorderCount == before + 1
        home.find(row => row.operation === "picking").backorderTruncated == false
        // the other queues do not count a backorder
        home.filter(row => row.operation !== "picking").every(row => row.backorderCount == null)
        short.shortPartCount == before + 1
        short.shortRowsTruncated == false
        // each product reserved under the line has its own row: what is still reserved and what is short
        short.shortRows.some(row => row.orderId === "BOSS_WH_SO" && row.orderPartSeqId === "01" &&
            row.productId === "BOSS_WH_PICKED" && row.productName === "Pick demo bracket" && row.reservedText === "3" &&
            row.shortText === "2")
        short.shortRows.some(row => row.orderId === "BOSS_WH_SO" && row.productId === "BOSS_WH_SERIAL" &&
            row.productName === "Serialized scanner" && row.reservedText === "2" && row.shortText === "1")
        page.errors == []
        page.output.includes("Short of stock · " + (before + 1) + " order parts")
        page.output.includes("BOSS_WH_SO:01")
        // a refusal is shown in place of the list, never as an empty one
        refused.output.includes("Facility NO_SUCH_FACILITY is not available")
        !refused.output.includes("No approved order at this facility is short of stock")
        !refused.output.includes("0 order parts")
    },
    cleanup() {
        shortReservation(0, null)
    }
})

// A sales order has what ships from the facility; a purchase order what is received there, with Receive for a receiver alone.
// Mantle refuses the outgoing shipment of a purchase order (its WarehousePicking).
feature("an order in Warehouse has its outgoing shipment, a purchase order what is received, and Receive for a receiver", {
    when() {
        const read = (user, orderId) =>
            asUser(user, () => invoke("ironstone.warehouse.PickingServices.get#OrderFulfillment", {orderId}))
        return {
            sale: read("warehouse.picksupervisor", "BOSS_WH_SO"),
            purchase: read("warehouse.receive", "BOSS_WH_PO"),
            reader: read("warehouse.read", "BOSS_WH_PO"),
            page: asUser("warehouse.receive", () => lib.page("Orders/OrderDetail", {orderId: "BOSS_WH_PO"}, "html"))
        }
    },
    then({sale, purchase, reader, page}) {
        sale.order.direction == "out" && sale.partRows[0].canCreateShipment == true && sale.partRows[0].canReceive == false
        sale.shipmentRows.some(row => row.shipmentId === "BOSS_WH_SHIP_PICK")
        purchase.order.direction == "in" && purchase.order.otherPartyName != sale.order.otherPartyName
        purchase.partRows[0].canReceive == true && purchase.partRows[0].canCreateShipment == false
        purchase.facts.some(row => row.label === "Expected" && row.main)
        reader.partRows[0].canReceive == false && !reader.facts.some(row => row.label === "Total")
        page.errors == []
        page.output.includes("Purchase order") && page.output.includes("Receiving") && page.output.includes("Rejected")
        page.output.includes("Awaiting approval")
        !page.output.includes("Reserved") && !page.output.includes("Create shipment")
    }
})

feature("the Pick task lists the picklist's line at its reserved location, and Short and Finish for the picker", {
    when() {
        return asUser("warehouse.pick", () => ({
            context: invoke("ironstone.warehouse.PickingServices.get#PickContext", {workEffortId: "BOSS_WH_LOAD"}),
            page: lib.page("Picking/Pick", {workEffortId: "BOSS_WH_LOAD"}, "html"),
            sheet: lib.page("Picking/PickSheet", {workEffortId: "BOSS_WH_LOAD", combined: "Y"}, "html")
        }))
    },
    then({context, page, sheet}) {
        context.found == true
        context.lines.some(line => line.shipmentItemSourceId === "BOSS_WH_SIS_PICK" && line.locationSeqId === "01020201")
        context.shortReasons.length >= 4
        page.errors == []
        page.output.includes("Pick demo bracket")
        page.output.includes("Short")
        sheet.errors == []
        sheet.output.includes("Pick and pack")
        // each shipment's id as a code for the handheld's Scan the shipment (Big-Reviews1 E:A1-10)
        sheet.output.match(/<svg[\s\S]*?<\/svg>/g).some(code => code.includes("BOSS_WH_SHIP_PICK"))
    }
})
