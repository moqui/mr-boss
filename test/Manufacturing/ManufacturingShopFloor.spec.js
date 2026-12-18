// Manufacturing's shop floor in Today (impl-manufacturing P10): Today lists the material handler's due operation from the
// Manufacturing source and not as a task with Mark done, on a running work order of line A (ManufacturingSpecLib
// shopFloorFixture). P10's "usable when" through the Shop floor screens is the acceptance ManufacturingShopFloorUsable; the
// rules of the shop floor are mr-mantle's ProductionShopFloor, the refusals ManufacturingAccess's P10 section.
// Run: ./moq test mr-boss --spec ManufacturingShopFloor
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {users, asUser, system, invoke} = lib
const production = "mantle.work.ProductionServices."
const WORK = "mantle.work.effort.WorkEffort"
let keySeq = 0
const key = () => "spec-p10-" + Date.now() + "-" + ++keySeq
const one = (entity, conditions) => system(() => ec.entity.find(entity).condition(conditions).one())

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("Today lists the handler's due operation from the Manufacturing source, not as a task with Mark done", {
    when() {
        // an operation of a running work order due now, its Assemble assigned to the handler
        const g = lib.shopFloorFixture("Shop floor today")
        asUser(
            users.plan,
            () =>
                invoke(production + "store#ProductionParty", {
                    operationKey: key(),
                    workEffortId: g.runId,
                    expectedRevision: Number(
                        one("mantle.work.production.WorkEffortAndProduction", {workEffortId: g.runId}).productionRevision || 0
                    ),
                    partyId: "BOSS_MFG_MATERIAL",
                    roleTypeId: "Assignee"
                }),
            false
        )
        const source = asUser(
            users.material,
            () =>
                invoke("ironstone.manufacturing.HomeServices.get#TodayItems", {
                    thruDate: new Date(Date.now() + 2 * 86400000)
                }),
            false
        )
        const today = asUser(
            users.material,
            () =>
                invoke("mantle.work.WorkEffortServices.get#UserTodayItems", {
                    sourceServiceNames: [{service: "ironstone.manufacturing.HomeServices.get#TodayItems", label: "Manufacturing"}]
                }),
            false
        )
        const builtIn = (today.overdue || []).concat(today.dueToday || [], today.laterToday || [])
        return {g, source, builtIn}
    },
    then(x) {
        x.source.items.some(item => item.workEffortId == x.g.assemble && item.kind == "productionOperation")
        x.source.items.every(item => item.canUpdate == false)
        x.source.items.find(item => item.workEffortId == x.g.assemble).url.includes("ShopFloor/OperationExecution")
        x.builtIn.every(item => item.workEffortId != x.g.assemble && item.workEffortId != x.g.runId)
    }
})
