// A Purchasing form saved over another save of the same record is refused, and saves nothing (docs/dev/Practices-App-Dev.md:
// the form sends back the lastUpdatedStamp it read; Mantle's EditedRowChecks has the services' rule). The draft order's edit
// form is posted twice as it was read once, and then as it reads now.
// Run: ./moq test mr-boss --spec PurchasingStaleForms
const ORDER_PATH = "apps/Purchasing/Orders/OrderDetail"
let orderId
const screen = (path, parameters, method) => {
    const rendered = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").render(path, parameters, method)
    const result = {output: String(rendered.output), errors: Array.from(rendered.errorMessages || []).join(" | ")}
    ec.message.clearErrors()
    return result
}
const stampOf = () => {
    const form = screen(ORDER_PATH, {orderId}, "get").output.split('name="EditPurchaseOrder"')[1] || ""
    return (/name="lastUpdatedStamp"[^>]*value="(\d+)"/.exec(form) ||
        /value="(\d+)"[^>]*name="lastUpdatedStamp"/.exec(form) ||
        [])[1]
}
const save = (orderName, lastUpdatedStamp) =>
    screen(
        ORDER_PATH + "/updateOrder",
        {orderId, orderName, facilityId: "ZIRET_WH", estimatedDeliveryDate: day(orderName), lastUpdatedStamp},
        "post"
    )
const day = name => (name === "first" ? "2027-03-01" : name === "second" ? "2027-03-02" : "2027-03-03")
const nameNow = () => ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).disableAuthz().one().orderName

spec({
    setupSpec() {
        login("john.doe")
        orderId = ec.service
            .sync()
            .name("mantle.order.PurchaseServices.create#PurchaseOrder")
            .parameters({
                organizationPartyId: "ORG_ZIZI_RETAIL",
                vendorPartyId: "ZiddlemanInc",
                facilityId: "ZIRET_WH",
                operationKey: "stale-form-" + Date.now()
            })
            .disableAuthz()
            .call().orderId
    },
    cleanupSpec() {
        ec.user.logoutUser()
    }
})

feature("the second save of a form read once is refused, and the form read again saves", {
    when() {
        const read = stampOf()
        const first = save("first", read)
        const second = save("second", read)
        const kept = nameNow()
        const again = save("third", stampOf())
        return {read, first, second, kept, again, after: nameNow()}
    },
    then({read, first, second, kept, again, after}) {
        Number(read) > 0
        first.errors == ""
        second.errors.includes("REVISION_CHANGED") || second.errors.includes("changed since you read it")
        kept == "first"
        again.errors == ""
        after == "third"
    }
})
