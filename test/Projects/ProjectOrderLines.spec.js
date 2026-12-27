// The order lines a project fulfils come from its own organization's sales orders (service/ironstone/projects/BillingServices.xml
// get#ProjectVendors, search#OrderLines, link#OrderLine, get#OrderAccess; plans/archive/Security-Review-Medium.md SEC-BOS-95): a client
// shared by two organizations has a sales order from each, and the project of one offers, links and shows only its own; a link to
// the other's line made past the screens (Mantle's link#ProjectOrderItem asks only for the client) opens nothing in OrderDetail.
// OrderDetail's one qvt render in Projects: its status-bar in the order's words.
// An order's lines and total have its currency's digits (Big-Reviews1 3.6).
// As john.doe, a Projects manager who manages money.
// Run: ./moq test mr-boss --spec ProjectOrderLines
const RUN = Date.now().toString(36).slice(-4).toUpperCase()
const PROJECT = "POL" + RUN
const CLIENT = "BOSS_TEST_POL_CLIENT"
const OTHERORG = "BOSS_TEST_POL_OTHERORG"
const VENDOR = "ORG_ZIZI_SERVICES"
const B = "ironstone.projects.BillingServices."
const made = {}

function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
// the services as the Money and OrderDetail screens call them: each checks money and the project itself (check#Money, get#ProjectAccess)
function answer(name, parameters) {
    const out = sys(() => ec.service.sync().name(name).parameters(parameters || {}).call()) || {}
    const errors = ec.message.hasError() ? ec.message.getErrorsString() : ""
    ec.message.clearErrors()
    return Object.assign({ errors }, out)
}
// OrderDetail in Projects, its one qvt render
function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("qvt").withStaticData()
        .render("apps/Projects/" + path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    const errors = str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return { status: str.status, errors, output }
}
function order(vendorPartyId, name, currencyUomId = "USD", unitAmount = 1000) {
    const orderId = call("mantle.order.OrderServices.create#Order", { customerPartyId: CLIENT, vendorPartyId, currencyUomId, orderName: name }).orderId
    const partSeq = ec.entity.find("mantle.order.OrderPart").condition("orderId", orderId).one().orderPartSeqId
    const seq = call("mantle.order.OrderServices.create#OrderItem", { orderId, orderPartSeqId: partSeq, itemTypeEnumId: "ItemServiceProduct",
        itemDescription: name + " work", quantity: 1, unitAmount }).orderItemSeqId
    return { orderId, seq, line: orderId + ":" + seq }
}

spec({
    setupSpec() {
        login("john.doe")
        ec.artifactExecution.enableAuthz()
        sys(() => {
            const store = (entityName, fields) => ec.service.sync().name("store#" + entityName).parameters(fields).call()
            store("mantle.party.Party", { partyId: CLIENT, partyTypeEnumId: "PtyOrganization", ownerPartyId: "_NA_" })
            store("mantle.party.Organization", { partyId: CLIENT, organizationName: "Order lines shared client" })
            store("mantle.party.Party", { partyId: OTHERORG, partyTypeEnumId: "PtyOrganization", ownerPartyId: OTHERORG })
            store("mantle.party.Organization", { partyId: OTHERORG, organizationName: "Order lines other vendor" })
            call("mantle.work.ProjectServices.create#Project", { workEffortId: PROJECT, workEffortName: "Order lines " + RUN, visibilityEnumId: "WevWorkGroup",
                ownerPartyId: VENDOR, vendorPartyId: VENDOR, clientPartyId: CLIENT })
            call("mantle.work.WorkEffortServices.add#WorkEffortParty", { workEffortId: PROJECT, partyId: "EX_JOHN_DOE", roleTypeId: "ProjectManager", statusId: "WeptAssigned" })
            made.own = order(VENDOR, "Own " + RUN)
            made.other = order(OTHERORG, "Other " + RUN)
            made.dinar = order(VENDOR, "Dinar " + RUN, "KWD", 1.125)
        })
    },
    cleanupSpec() {
        sys(() => {
            for (const id of [made.own?.orderId, made.other?.orderId, made.dinar?.orderId].filter((id) => id)) {
                try {
                    for (const entityName of ["mantle.order.OrderItemWorkEffort", "mantle.order.OrderItem", "mantle.order.OrderPart", "mantle.order.OrderHeader"])
                        ec.entity.find(entityName).condition("orderId", id).deleteAll()
                } catch (err) { ec.logger.warn(`ProjectOrderLines: order ${id} is left: ${err.message}`) }
            }
            try {
                ec.entity.find("mantle.work.effort.WorkEffortParty").condition("workEffortId", PROJECT).deleteAll()
                ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", PROJECT).deleteAll()
            } catch (err) { ec.logger.warn(`ProjectOrderLines: project ${PROJECT} is left: ${err.message}`) }
        })
    },
})

feature("a project offers and links only its organization's order lines to a shared client; another's linked past the screens opens nothing", {
    when() {
        const search = answer(B + "search#OrderLines", { workEffortId: PROJECT, term: RUN })
        const linkOther = answer(B + "link#OrderLine", { workEffortId: PROJECT, orderLine: made.other.line })
        const linkOwn = answer(B + "link#OrderLine", { workEffortId: PROJECT, orderLine: made.own.line })
        // a link to the other's line made before the rule (Mantle's link#ProjectOrderItem now refuses it too), written as a row
        sys(() => call("create#mantle.order.OrderItemWorkEffort", { orderId: made.other.orderId, orderItemSeqId: made.other.seq, workEffortId: PROJECT }))
        const ownDetail = answer(B + "get#OrderDetail", { orderId: made.own.orderId })
        const otherDetail = answer(B + "get#OrderDetail", { orderId: made.other.orderId })
        const otherAccess = answer(B + "get#OrderAccess", { orderId: made.other.orderId, need: "none" })
        const ownPage = render("Billing/OrderDetail", { orderId: made.own.orderId })
        return { search, linkOther, linkOwn, ownDetail, otherDetail, otherAccess, ownPage }
    },
    then({ search, linkOther, linkOwn, ownDetail, otherDetail, otherAccess, ownPage }) {
        search.optionList.some((option) => option.value == made.own.line)
        !search.optionList.some((option) => option.value == made.other.line)
        linkOther.errors.includes("not found")
        linkOwn.errors == ""
        ownDetail.detail != null
        ownDetail.detail.lineRows.some((row) => row.orderItemSeqId == made.own.seq)
        !JSON.stringify(ownDetail.detail).includes("Foreign part work")
        otherDetail.detail == null
        otherAccess.canView == false
        // OrderDetail's status-bar in the order's words (mr-mantle StatusLabels.js salesOrder): the open order a Draft
        ownPage.errors == ""
        ownPage.output.includes("{'statusId':'OrderOpen','label':'Draft',")
        ownPage.output.includes("{'statusId':'OrderPlaced','label':'Awaiting approval',")
    },
})

feature("an order of a currency with three digits is offered and shown with them", {
    when() {
        const search = answer(B + "search#OrderLines", { workEffortId: PROJECT, term: "Dinar " + RUN })
        const linked = answer(B + "link#OrderLine", { workEffortId: PROJECT, orderLine: made.dinar.line })
        const { detail } = answer(B + "get#OrderDetail", { orderId: made.dinar.orderId })
        return { search, linked, detail }
    },
    then({ search, linked, detail }) {
        search.optionList.length == 1
        search.optionList[0].label.includes("1.125")
        linked.errors == ""
        detail.lineRows[0].totalText.includes("1.125")
        detail.totalText.includes("1.125")
    },
})
