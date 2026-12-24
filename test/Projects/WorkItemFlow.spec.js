// A work item goes along its own status flow on every way that Projects and Commons change it (mr-mantle's WorkRules.js): the demo's
// IRON has the Development flow, in which no item goes from In Planning to Complete; another flow has that move. The rule itself
// is Mantle's to test (its WorkItemFlow). Authorization stays on. Nothing is rendered.
// Run: ./moq test mr-boss --spec WorkItemFlow
const { post, postTo, ask, one, keep, itemOfNobody } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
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
