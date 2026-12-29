// The smart lists of Tasks (TaskServices.xml find#TaskRows): a business's, and in a household's request a home's (mr-home
// plan/design-core-apps.md §6.5): what the person has to do, what only they see, the household's, those that nobody has yet, and what is
// done. A home's lists have the person's own tasks and the household's, of no project and of no app that works its tasks by a service of
// its own; a guest's have those of the household that are given to them. CC0 plus patent grant.
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const homeTasks = ec.resource.script("component://mr-mantle/service/mantle/work/HouseholdTasks.js")
const {ownServicePurposes} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkScope.js")
const WORK = "mantle.work.effort.WorkEffort"

const BUSINESS = ["all", "today", "week", "overdue", "assigned", "created", "watching", "done"]
const OF_ONE = ["mine", "private", "done"]
const HOME = ["mine", "private", "household", "anyone", "done"]
// The names of the lists of this request, the first the one that opens
function names() {
    const now = households.mode()
    return !now ? BUSINESS : households.inside(now) ? HOME : OF_ONE
}
// A home's slice, of the user's own by role, ownership and following (entries, a map by id, and entryOf, which finds or adds one): the household's
// tasks are added and what is no home's is taken out. {rest: what each list has beside its status}, null in a business's request.
function homeSlice(entries, entryOf) {
    const now = households.mode()
    if (!now) return null
    const task = ec.entity.find(WORK).condition("workEffortTypeEnumId", "WetTask")
    if (households.inside(now))
        for (const row of task.condition("organizationPartyId", now.householdPartyId).list()) entryOf(row.workEffortId).row = row
    const purposes = ownServicePurposes()
    for (const [id, {row}] of Array.from(entries.entries())) {
        const isHere = row && !purposes.includes(row.purposeEnumId) && (homeTasks.householdOf(row) ? homeTasks.allows(row) : homeTasks.isPrivate(row))
        if (!isHere) entries.delete(id)
    }
    const given = assigned(Array.from(entries.keys()))
    const isOurs = row => !!homeTasks.householdOf(row)
    return {
        rest: {
            mine: (row, entry) => entry.roles.has("Assignee") || (!isOurs(row) && !given.has(row.workEffortId)),
            private: row => !isOurs(row),
            household: isOurs,
            anyone: row => isOurs(row) && !given.has(row.workEffortId)
        }
    }
}
// Those of the tasks that somebody has
function assigned(workEffortIds) {
    if (!workEffortIds.length) return new Set()
    const cf = ec.entity.conditionFactory
    const rows = ec.entity
        .find(WORK + "Party")
        .condition("workEffortId", "in", workEffortIds)
        .condition("roleTypeId", "Assignee")
        .condition(cf.makeCondition("statusId", "not-in", ["WeptDeclined", "WeptUnassigned"], true))
        .conditionDate("fromDate", "thruDate", null)
        .selectField("workEffortId")
        .list()
    return new Set(Array.from(rows, row => row.workEffortId))
}
;({names, homeSlice})
