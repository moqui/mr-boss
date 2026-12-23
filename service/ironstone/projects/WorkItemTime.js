/* The time of a work item that is moved to another item when the item is deleted (commons/TaskServices.xml delete#OwnTask).
 * The caller checks the user's right to delete the item. CC0 plus patent grant. */
const {find} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const {DONE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const ENTRY = "mantle.work.time.TimeEntry"
/* The condition for the work items that may take the time of an item: open, and in the item's own project, as the rates and the
 * billing of time are the project's. The time of an item of no project goes nowhere. */
function takers(item) {
    const cf = ec.entity.conditionFactory
    return cf.makeCondition(
        [
            cf.makeCondition("workEffortTypeEnumId", "equals", "WetTask"),
            cf.makeCondition("rootWorkEffortId", "equals", item.rootWorkEffortId || "_NONE_"),
            cf.makeCondition("workEffortId", "not-equals", item.workEffortId),
            cf.makeCondition("statusId", "not-in", DONE)
        ],
        "and"
    )
}
/* Why the user may not move a time entry, null when they may; row is find#TimeEntryRows', undefined for one they do not see. */
function refusal(row, isPaid) {
    if (row?.invoiced) return "${count} invoiced"
    if (row?.running) return "${count} with the timer running"
    if (row?.locked) return "${count} in a submitted week"
    if (row && isPaid) return "${count} paid by payroll"
    return row?.canEdit ? null : "${count} not yours to change"
}
/* Moves every time entry of the item to another item that the user may change, or none of them: false, with an error that
 * counts the entries by why the user may not move them. */
function moveAll(item, toWorkEffortId, app) {
    const {workEffortId} = item
    const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call() || {}
    call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: toWorkEffortId, need: "update", app})
    if (ec.message.hasError()) return false
    if (!find("mantle.work.effort.WorkEffort", {workEffortId: toWorkEffortId}).condition(takers(item)).count()) {
        ec.message.addError(
            ec.resource.expand("Choose another open item of the same project for the time of ${workEffortId}", "", {workEffortId})
        )
        return false
    }
    // locked, so that none is invoiced or paid between the check and the move
    const ids = Array.from(find(ENTRY, {workEffortId}).orderBy("timeEntryId").forUpdate(true).list(), row => row.timeEntryId)
    if (!ids.length) return true
    const {rowList} = call("ironstone.projects.TimeServices.find#TimeEntryRows", {list: "all", timeEntryIds: ids, pageNoLimit: true})
    const rows = new Map(Array.from(rowList || [], row => [row.timeEntryId, row]))
    const paid = ec.service
        .sync()
        .name("mantle.humanres.PayrollInputServices.check#SourceUse")
        .parameters({recordEntityName: ENTRY, recordIdList: ids})
        .disableAuthz()
        .call()
    if (ec.message.hasError()) return false
    const paidIds = new Set(paid.finalizedIdList)
    const reasons = {}
    for (const id of ids) {
        const reason = refusal(rows.get(id), paidIds.has(id))
        if (reason) reasons[reason] = (reasons[reason] || 0) + 1
    }
    if (Object.keys(reasons).length) {
        const why = Object.entries(reasons)
            .map(([reason, count]) => ec.resource.expand(reason, "", {count}))
            .join(", ")
        ec.message.addError(
            ec.resource.expand(
                "${workEffortId} is not deleted, as not all of its ${total} time entries may be moved: ${why}",
                "",
                {workEffortId, total: ids.length, why}
            )
        )
        return false
    }
    return ids.every(timeEntryId => {
        call("mantle.work.TimeServices.store#TimeEntry", {timeEntryId, workEffortId: toWorkEffortId})
        return !ec.message.hasError()
    })
}
;({takers, moveAll})
