// A work item goes along its own status flow on every way that Projects and Commons change it (mr-mantle's WorkRules.js): the demo's
// IRON has the Development flow, in which no item goes from In Planning to Complete; another flow has that move. The rule itself
// is Mantle's to test (its WorkItemFlow). Authorization stays on. Nothing is rendered.
// Run: ./moq test mr-boss --spec WorkItemFlow
const { post, postTo, ask, one, as, sys, pageOf, itemOfNobody } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const FLOW = "BOSS_TEST_FLOW"
const NOT_ALLOWED = "Status change not allowed from In Planning to Complete"

feature("the page, the board, a bulk edit, the Edit form, and Mark done of Today and of a task's own list refuse a move that the item's flow has not", {
    allowMessageErrors: true,
    when() {
        login("john.doe")
        const commons = postTo("component://mr-boss/screen/Commons.xml")
        const statusId = "WeComplete"
        const ways = {
            page: (workEffortId) => post("WorkItems/WorkItemDetail/changeStatus", { workEffortId, toStatusId: statusId }).errors,
            board: (workEffortId) => { const { errors, output } = post("WorkItems/List/moveCard", { workEffortId, groupField: "statusId", statusId }); return errors || output },
            edit: (workEffortId) => ask("projects.WorkItemServices.update#WorkItem", { workEffortId, values: { status: statusId } }).errors,
            bulk: (workEffortId) => ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [workEffortId], values: { status: statusId } }).failures?.[0]?.reason,
            today: (workEffortId) => { const { errors, output } = commons("Panel/Today/markDone", { workEffortId }); return errors || output },
            check: (workEffortId) => ask("commons.TaskServices.toggle#TaskDone", { workEffortId }, "component://mr-boss/screen/Commons.xml").errors,
            activity: (workEffortId) => ask("shared.ChatterServices.change#Activity", { workEffort: one("mantle.work.effort.WorkEffort", { workEffortId }).getMap(),
                fields: { statusId, resolutionEnumId: "WerCompleted" } }).errors,
        }
        return { tried: Object.entries(ways).map(([way, move]) => {
            const id = itemOfNobody("BOSS_TEST Flow " + way, { statusId: "WeInPlanning", assignToPartyId: "EX_JOHN_DOE" })
            return { way, answer: String(move(id) || ""), statusId: one("mantle.work.effort.WorkEffort", { workEffortId: id }).statusId }
        }) }
    },
    then({ tried }) {
        tried.length == 7
        tried.filter(({ answer }) => !answer.includes(NOT_ALLOWED)) == []
        tried.every(({ statusId }) => statusId == "WeInPlanning")
    },
})

feature("a move kept for a role is offered in Projects and in Commons to who has it and to the project's managers, and a bulk change names whose it is", {
    allowMessageErrors: true,
    when() {
        login("john.doe")
        // the Development flow's own moves, but only the item's reporter completes; the type Deployment of IRON has it
        sys(() => {
            call("create#moqui.basic.StatusFlow", { statusFlowId: FLOW, statusTypeId: "WorkEffort", description: "BOSS_TEST flow" })
            call("create#mantle.work.effort.WorkFlow", { statusFlowId: FLOW })
            for (const [statusId, toStatusId] of [["WeInPlanning", "WeInProgress"], ["WeInProgress", "WeInReview"], ["WeInProgress", "WeComplete"]])
                call("create#moqui.basic.StatusFlowTransition", { statusFlowId: FLOW, statusId, toStatusId, transitionName: toStatusId })
            call("create#mantle.work.effort.WorkFlowMoveRole", { statusFlowId: FLOW, statusId: "WeInProgress", toStatusId: "WeComplete", roleOfEnumId: "WrrItem", roleTypeId: "Reporter" })
            call("create#mantle.work.effort.WorkTypeFlow", { workEffortId: "IRON", purposeEnumId: "WepDeployment", statusFlowId: FLOW })
        })
        try {
            const [id, reported] = [1, 2].map((n) => itemOfNobody("BOSS_TEST Deploy " + n, { statusId: "WeInProgress", purposeEnumId: "WepDeployment", assignToPartyId: "ORG_ZIZI_JD" }))
            sys(() => call("create#mantle.work.effort.WorkEffortParty", { workEffortId: reported, partyId: "ORG_ZIZI_JD", roleTypeId: "Reporter", fromDate: 0, statusId: "WeptAssigned" }))
            const bar = (workEffortId, appRoot) => Array.from(pageOf(workEffortId, appRoot).statusBar.allowed)
            const joe = as("joe.developer", () => ({ own: bar(id), reported: bar(reported), commons: ["", reported].map((other) => bar(other || id, "Commons")),
                bulk: ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [id], values: { status: "WeComplete" } }).failures[0].reason }))
            // another type is no way round it, saved with the status or before it, alone or in a bulk change
            const start = itemOfNobody("BOSS_TEST Deploy 3", { statusId: "WeInPlanning", purposeEnumId: "WepDeployment" })
            const save = (workEffortId, values) => ask("projects.WorkItemServices.update#WorkItem", { workEffortId, values }).errors
            const around = as("joe.developer", () => [save(id, { type: "WepTask", status: "WeComplete" }), save(id, { type: "WepTask" }),
                ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [id], values: { type: "WepTask" } }).failures[0].reason,
                save(start, { type: "WepTask", status: "WeApproved" }), save(start, { type: "WepTask" })])
            const types = [id, start].map((workEffortId) => { const row = one("mantle.work.effort.WorkEffort", { workEffortId }); return row.purposeEnumId + " " + row.statusId })
            return { around, types, joe, john: bar(id), page: pageOf(id).statusBar }
        } finally {
            sys(() => {
                ec.entity.find("mantle.work.effort.WorkTypeFlow").condition("statusFlowId", FLOW).deleteAll()
                for (const entity of ["mantle.work.effort.WorkFlowMoveRole", "mantle.work.effort.WorkFlow", "moqui.basic.StatusFlowTransition", "moqui.basic.StatusFlow"])
                    ec.entity.find(entity).condition("statusFlowId", FLOW).deleteAll()
            })
        }
    },
    then({ around, types, joe, john, page }) {
        around.slice(0, 3).every((error) => error.includes("other rules for its moves and fields"))
        around[3].includes("Status change not allowed from In Planning to Approved")
        around[4] == ""
        types == ["WepDeployment WeInProgress", "WepTask WeInPlanning"]
        page.statusFlowId == FLOW
        page.stages == ["WeInPlanning", "WeInProgress", "WeInReview", "WeComplete"]
        joe.own == ["WeInReview"]
        joe.reported == ["WeInReview", "WeComplete"]
        joe.commons == [["WeInReview"], ["WeInReview", "WeComplete"]]
        joe.bulk.includes("it is moved by: Reporter of the item, or a manager of the project")
        john == ["WeInReview", "WeComplete"]
    },
})
