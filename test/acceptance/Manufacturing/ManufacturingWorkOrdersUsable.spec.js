// Manufacturing's work orders (impl-manufacturing P5a's "usable when"; design-manufacturing WorkOrders, NewWorkOrder,
// WorkOrderDetail): a planner reviews a draft of DEMO_1_1 from the released demo BOM with what is producible now, creates and
// releases it; a short run waits for a supervisor's staged release, a board move runs the same guard and a bulk release names
// the blocked run. Hold and resume, an unrelease after an issue and a cancel are mr-mantle's ProductionOrders spec; the print
// links, Product360's Open runs link and Disassembly are the regression ManufacturingWorkOrders. The screens render as the demo
// users with artifact authorization enabled; the Mantle verbs run as the screens run them, after the record check, with the
// screens' inherited authorization (artifact authorization off, F-P3-2).
// Run: ./moq accept mr-boss --spec ManufacturingWorkOrdersUsable
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = lib
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const P = "mantle.work.ProductionServices."
const asService = (user, action) => asUser(user, action, false)
const state = {}
let keySeq = 0
const key = () => "spec-wo-" + Date.now() + "-" + ++keySeq
const runOf = workEffortId =>
    system(() => ec.entity.find("mantle.work.production.WorkEffortAndProduction").condition({workEffortId}).one())
const revisionOf = workEffortId => Number(runOf(workEffortId).productionRevision || 0)
function draft(quantity) {
    return asService(users.plan, () =>
        invoke(P + "create#ProductionOrder", {
            operationKey: key(),
            organizationPartyId: "ORG_ZIZI_RETAIL",
            productId: ids.productId,
            // the demo method (other specs may release more methods of DEMO_1_1)
            productBomId: ids.methodId,
            quantity,
            facilityId: ids.lineId
        })
    ).workEffortId
}
// an action as the Lifecycle dialog posts it; "" when it succeeds, else the refusal
const act = (user, workEffortId, action, extra = {}) =>
    asService(user, () =>
        refusal(
            P + "transition#ProductionOrder",
            Object.assign({operationKey: key(), workEffortId, action, expectedRevision: revisionOf(workEffortId)}, extra)
        )
    )
// a board move as the WorkOrders board's moveCard posts it, after the run's record check
const move = (user, workEffortId, toStatusId) =>
    asService(user, () => {
        const checked = refusal("ironstone.manufacturing.AccessServices.check#Record", {
            recordType: "run",
            recordId: workEffortId
        })
        if (checked) return checked
        return refusal(P + "transition#ProductionOrder", {
            operationKey: key(),
            workEffortId,
            toStatusId,
            expectedRevision: revisionOf(workEffortId)
        })
    })

spec({
    setupSpec() {
        // stock of the demo method's components at Retail's plant, so a small run is covered and a large one short
        system(() => {
            for (const productId of ["DEMO_SA_1", "DEMO_SA_2", "DEMO_RM_1"])
                state[productId] = ec.service
                    .sync()
                    .name("mantle.product.AssetServices.receive#Asset")
                    .parameters({
                        productId,
                        quantity: 40,
                        facilityId: ids.plantId,
                        ownerPartyId: "ORG_ZIZI_RETAIL",
                        assetTypeEnumId: "AstTpInventory",
                        statusId: "AstAvailable",
                        acquireCost: 1
                    })
                    .call().assetId
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("a planner reviews a draft of DEMO_1_1 with what is producible now, creates it and releases it", {
    when() {
        const review = asUser(users.plan, () =>
            lib.page(
                "WorkOrders/NewWorkOrder",
                {step: "review", productId: ids.productId, productBomId: ids.methodId, quantity: "2", facilityId: ids.lineId},
                "html"
            )
        )
        const workEffortId = draft(2)
        const labels = asUser(users.plan, () => [
            lib.page("WorkOrders/WorkOrderDetail/Quantities", {workEffortId, lastStandalone: "true"}, "qvt"),
            lib.page("WorkOrders/WorkOrderDetail/ByProducts", {workEffortId, lastStandalone: "true"}, "qvt")
        ])
        const detail = asUser(users.plan, () => lib.page("WorkOrders/WorkOrderDetail", {workEffortId}, "html"))
        const released = act(users.plan, workEffortId, "release")
        const operations = asUser(users.read, () =>
            lib.page("WorkOrders/WorkOrderDetail/Operations", {workEffortId, lastStandalone: "true"}, "html")
        )
        const list = asUser(users.read, () => lib.page("WorkOrders/Find", {ready: "Y"}, "html"))
        // the board's columns in Manufacturing's words (column-labels from StatusLabels.js productionRun), the qvt template's check
        const board = asUser(users.read, () => lib.page("WorkOrders/Find", {}, "qvt"))
        const traveler = asUser(users.read, () =>
            lib.page("WorkOrders/WorkOrderDetail/Traveler", {workEffortId, lastStandalone: "true"}, "html")
        )
        const picks = asUser(users.read, () =>
            lib.page("WorkOrders/WorkOrderDetail/PickSheet", {workEffortId, lastStandalone: "true"}, "html")
        )
        const notices = system(() =>
            Array.from(
                ec.entity
                    .find("moqui.security.user.NotificationMessage")
                    .condition({topic: "ProductionRelease", recordId: workEffortId})
                    .list()
            )
        )
        const boardData = (/:board="([^"]*)"/.exec(board.output) || [])[1] || ""
        const boardMissing = ["Draft", "Released", "Running", "On hold", "Completed"].filter(title => !boardData.includes(title))
        return {
            review,
            workEffortId,
            detail,
            labels,
            released,
            operations,
            list,
            board,
            boardData,
            boardMissing,
            traveler,
            picks,
            notices
        }
    },
    then({
        review,
        workEffortId,
        detail,
        labels,
        released,
        operations,
        list,
        board,
        boardData,
        boardMissing,
        traveler,
        picks,
        notices
    }) {
        review.errors.length == 0
        review.output.includes("Producible now")
        review.output.includes("BOSS_MFG_BOM_PILOT")
        review.output.includes("Create draft")
        !!workEffortId
        labels.every(result => result.errors.length == 0)
        // the labels and the traveler and pick sheet are links to their print documents in a new window (MFG-UI-003, MFG-UI-006)
        const printLinks = labels
            .map(result => linkTo(result.output, "WorkOrders/WorkOrderDetail/OutputLabels"))
            .concat(["Traveler", "PickSheet"].map(name => linkTo(detail.output, "WorkOrders/WorkOrderDetail/" + name)))
        printLinks.every(link => link.includes("renderMode=html-print") && link.includes('target="_blank"'))
        printLinks[1].includes("kind=secondary")
        detail.errors.length == 0
        detail.output.includes("Release")
        detail.output.includes("Lifecycle")
        released == ""
        runOf(workEffortId).statusId == "WeApproved"
        operations.errors.length == 0
        operations.output.includes("Ready")
        operations.output.includes("Waiting for")
        list.output.includes(workEffortId)
        board.errors.length == 0
        boardMissing.length == 0
        !boardData.includes("In Planning") && !boardData.includes("In Progress")
        traveler.output.includes("Traveler: work order " + workEffortId)
        traveler.output.includes("<svg")
        picks.output.includes("Pick sheet: work order " + workEffortId)
        notices.length == 1
    }
})

feature(
    "a short run waits for a supervisor's staged release; a board move runs the same guard; a bulk release names the blocked run",
    {
        when() {
            const short = draft(5000)
            const boardRefused = move(users.plan, short, "WeApproved")
            const generic = move(users.plan, short, "WeComplete")
            // the planner asks and a supervisor approves (the one approval model: who asks does not approve it)
            const asked = act(users.plan, short, "requestStaged")
            const approved = act(users.supervise, short, "approveStaged")
            const boardReleased = move(users.plan, short, "WeApproved")
            const runs = [draft(1), draft(5000), draft(1)]
            const bulk = asService(users.plan, () =>
                invoke(P + "batch#ProductionAction", {operationKey: key(), action: "release", workEffortIds: runs})
            )
            return {short, boardRefused, generic, asked, approved, boardReleased, runs, bulk}
        },
        then({short, boardRefused, generic, asked, approved, boardReleased, runs, bulk}) {
            boardRefused.includes("SHORTAGE")
            asked == ""
            generic.includes("TRANSITION_INVALID")
            approved == ""
            boardReleased == ""
            runOf(short).statusId == "WeApproved"
            bulk.successCount == 2
            bulk.blockedCount == 1
            bulk.results.find(row => row.workEffortId === runs[1]).reasonCode == "SHORTAGE"
        }
    }
)
