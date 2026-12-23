// The status flows of work that Projects' settings change (store#FlowTransition, get#Workflows). A move of any flow counts for
// every work effort (WorkEffort names no status-flow-field), so a move other work keeps for a permission is not opened here,
// and another app's flow (a production run's, a work order's) is changed in the Tools app's Status Flows alone.
// CC0 plus patent grant.
const access = ec.resource.script("component://mr-mantle/service/mantle/Access.js")
const moves = fields => Array.from(ec.entity.find("moqui.basic.StatusFlowTransition").condition(fields).useCache(false).disableAuthz().list())
const refused = (text, parameters) => ec.resource.expand(text, "", parameters || {})

/* why Projects' settings may not change the flow, or null: the Default flow, which other kinds of work follow too, is an
 * administrator's of Projects; any other is a flow of the projects' own work, with no move kept for a permission */
function flowRefusal(statusFlowId) {
    if (statusFlowId === "Default")
        return access.areaAdmin("PROJECTS") ? null : refused("Other work follows the Default flow too, so an administrator changes it")
    const uses = ec.entity
        .find("mantle.work.effort.WorkEffort")
        .condition({workEffortTypeEnumId: "WetProject", statusFlowId})
        .disableAuthz()
    const own = statusFlowId === "WorkEffortDevelopment" || uses.count() > 0
    if (own && !moves({statusFlowId}).some(move => move.userPermissionId)) return null
    return refused("Flow ${statusFlowId} is not one of the projects' own; an administrator changes it in Tools", {statusFlowId})
}
/* why the flow may not gain the move, or null: it is kept for a permission, and no flow has it without one */
function moveRefusal(statusId, toStatusId) {
    const kept = moves({statusId, toStatusId}).map(move => move.userPermissionId)
    if (!kept.length || kept.some(userPermissionId => !userPermissionId)) return null
    return refused("This move is kept for a permission in the flow of other work, so it is not added here")
}
;({flowRefusal, moveRefusal})
