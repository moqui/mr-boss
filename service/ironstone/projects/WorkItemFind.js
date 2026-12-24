/* The finds of work items (WorkItemServices find#WorkItems): the smart lists, their counts, the filters and the sums, as conditions
 * of Mantle's WorkItemFindView, so that the database selects and adds and no list of every item is read. HiddenItems.js seen gives
 * the items the user may see and is in every find. Its rule is the whole of what the entity filters of the staff and of a client
 * hold for work items, so these finds run without them (they would read the user's projects again for each). What they read of
 * people a client contact does not see: people(...) gives it none. CC0 plus patent grant. */
const VIEW = "mantle.work.effort.WorkItemFindView"
const TOTALS = "mantle.work.effort.WorkItemTotalsView"
const WORK = "mantle.work.effort."
const LISTS = ["open", "mine", "reported", "watching", "unassigned", "week", "overdue", "recent", "done", "all"]
const DONE = ["WeComplete", "WeClosed"]
const ENDED = [...DONE, "WeCancelled"]
const NOT_ON_IT = ["WeptDeclined", "WeptUnassigned"]
const DAY = 86400000
// what a row is shown from: every field the rows' decoration reads, never the text of the item
const ROW_FIELDS =
    "workEffortId,workEffortName,rootWorkEffortId,parentWorkEffortId,purposeEnumId,statusId,priority,ownerPartyId,visibilityEnumId,estimatedCompletionDate,estimatedWorkTime,remainingWorkTime,actualWorkTime,estimatedPoints,sequenceNum,lastUpdatedStamp".split(
        ","
    )
// what a card of the board and an entry of the calendar show, and a row of the tree that is fetched
const CARD_FIELDS =
    "workEffortName,statusId,priority,assigneePartyId,estimatedCompletionDate,dueAllDay,sprintId,milestoneId,releaseId,estimatedWorkTime,parentWorkEffortId"
const TREE_FIELDS =
    CARD_FIELDS +
    ",purposeEnumId,rootWorkEffortId,labelText,remainingWorkTime,actualWorkTime,childCount,totalEstimatedText,totalRemainingText,totalActualText,doneOfTotal"
const EXPORT_FIELDS =
    "workEffortName,isDone,isRecurring,purposeLabel,statusLabel,priority,assigneeText,dueEditText,projectName,parentWorkEffortId,parentName,milestoneName,releaseName,sprintName,labelText,estimatedWorkTime,remainingWorkTime,actualWorkTime"
const cf = ec.entity.conditionFactory
const is = (field, value) => cf.makeCondition(field, "equals", value)
const within = (field, values) => (values.length ? cf.makeCondition(field, "in", values) : cf.makeCondition("workEffortId", "equals", "_NONE_"))
const and = conditions => cf.makeCondition(conditions, "and")
const or = conditions => cf.makeCondition(conditions, "or")
const isNull = field => cf.makeCondition(field, "is-null", null)
const split = value =>
    (value == null ? [] : Array.isArray(value) ? value : String(value).split(",")).map(id => String(id).trim()).filter(Boolean)
const ids = (rows, field = "workEffortId") => Array.from(new Set(Array.from(rows, row => row[field])))
const number = value => Number(String(value ?? 0))

/* Runs reads that carry the user's own conditions, without the entity filters. */
function freely(run) {
    const was = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!was) ec.artifactExecution.enableAuthz()
    }
}
/* The start of today, and of the day after the days ahead, in the user's time zone (epoch millis). */
function dayStart(daysAhead = 0) {
    const text = at => ec.l10n.format(at, "yyyy-MM-dd")
    const start = day => Number(String(ec.l10n.parseTimestamp(day + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS")))
    let at = start(text(ec.user.nowTimestamp))
    for (let i = 0; i < daysAhead; i++) at = start(text(new Date(at + 30 * 3600000)))
    return new Date(at)
}

/* The find of the parameters of find#WorkItems for a user (vis, get#VisibleProjectInfo): its conditions, the smart lists' own and the
 * item its text named by the key. Null for one who sees no project. */
function of(p, vis) {
    const base = ec.resource.script("component://mr-boss/service/ironstone/projects/HiddenItems.js").seen(vis, p.rootWorkEffortId || null)
    if (!base) return null
    const me = vis.userPartyId || null
    const open = cf.makeCondition("statusId", "not-in", ENDED)
    // the items on which the people have the role now, ended ones only when asked for: a client contact is told of none
    const people = (role, partyIds, ended) => {
        if (vis.isClient || !partyIds.length) return []
        const found = ec.entity
            .find(WORK + "WorkEffortAndParty")
            .condition({workEffortTypeEnumId: "WetTask", roleTypeId: role})
            .condition("partyId", "in", partyIds)
            .conditionDate("fromDate", "thruDate", null)
            .condition(cf.makeCondition("partyStatusId", "not-in", NOT_ON_IT, true))
        if (!ended) found.condition(open)
        if (p.rootWorkEffortId) found.condition("rootWorkEffortId", p.rootWorkEffortId)
        return ids(found.selectField("workEffortId").list())
    }
    const statusIds = split(p.statusId)
    const reported = (partyId, ended) => or([is("ownerPartyId", partyId), within("workEffortId", people("Reporter", [partyId], ended))])
    const followed = () =>
        ids(
            ec.entity
                .find("mantle.record.RecordFollower")
                .condition({recordEntityName: WORK + "WorkEffort", userId: ec.user.userId})
                .selectField("recordId")
                .list(),
            "recordId"
        )
    const nobody = within("workEffortId", [])
    // of each smart list: the statuses, which a status chosen in the find takes the place of, and the rest
    const lists = {
        open: () => [],
        all: () => [],
        done: () => [],
        mine: ended => [me ? within("workEffortId", people("Assignee", [me], ended)) : nobody],
        reported: ended => [me ? reported(me, ended) : nobody],
        watching: ended => [me ? within("workEffortId", Array.from(new Set([...people("Watcher", [me], ended), ...followed()]))) : nobody],
        unassigned: () => (vis.isClient ? [] : [isNull("assigneePartyId")]),
        week: () => [
            cf.makeCondition("estimatedCompletionDate", "greater-equals", dayStart()),
            cf.makeCondition("estimatedCompletionDate", "less-than", dayStart(7))
        ],
        overdue: () => [cf.makeCondition("estimatedCompletionDate", "less-than", dayStart())],
        recent: () => [cf.makeCondition("lastUpdatedStamp", "greater-equals", new Date(Number(String(ec.user.nowTimestamp)) - 7 * DAY))]
    }
    const statusOf = list => (list === "done" ? [within("statusId", DONE)] : ["all", "recent"].includes(list) ? [] : [open])
    const listOf = (list, ended) => [...lists[list](ended)]

    const find = [...(statusIds.length ? [within("statusId", statusIds)] : statusOf(p.list)), ...listOf(p.list, statusIds.length > 0)]
    let keyMatch = null
    const words = p.text ? String(p.text).trim() : ""
    if (words) {
        const key = words.toUpperCase()
        const exact = /^[A-Z0-9]{1,8}-\d+$/.test(key) ? ec.entity.find(VIEW).condition(and(base)).condition("workEffortId", key).selectField("workEffortId").one() : null
        keyMatch = exact ? key : null
        find.push(
            exact
                ? is("workEffortId", key)
                : or(["workEffortName", "workEffortId", "description"].map(field => cf.makeCondition(field, "like", `%${words}%`, false, true)))
        )
    }
    if (split(p.purposeEnumId).length) find.push(within("purposeEnumId", split(p.purposeEnumId)))
    const band = {high: [1, 3], normal: [4, 6], low: [7, 9]}[p.priorityBand]
    if (band) find.push(cf.makeCondition("priority", "greater-equals", band[0]), cf.makeCondition("priority", "less-equals", band[1]))
    if (split(p.assigneePartyId).length) find.push(within("workEffortId", people("Assignee", split(p.assigneePartyId), true)))
    if (p.reporterPartyId) find.push(reported(p.reporterPartyId, true))
    if (p.milestoneId) find.push(is("milestoneId", p.milestoneId))
    if (p.releaseId) find.push(is("releaseId", p.releaseId))
    const sprintIds = split(p.sprintId)
    if (sprintIds.length) {
        if (sprintIds.includes("current")) {
            const active = ec.entity.find(WORK + "WorkEffort").condition({workEffortTypeEnumId: "WetSprint", statusId: "WeInProgress"})
            if (p.rootWorkEffortId) active.condition("rootWorkEffortId", p.rootWorkEffortId)
            else if (!vis.allProjects) active.condition("rootWorkEffortId", "in", Array.from(vis.visibleProjectIds))
            sprintIds.push(...ids(active.selectField("workEffortId").list()))
        }
        find.push(within("sprintId", sprintIds.filter(id => id !== "current")))
    }
    if (split(p.labelId).length)
        find.push(
            within(
                "workEffortId",
                ids(ec.entity.find(WORK + "WorkEffortCategoryAppl").condition("workEffortCategoryId", "in", split(p.labelId)).selectField("workEffortId").list())
            )
        )
    if (p.parentWorkEffortId) find.push(is("parentWorkEffortId", p.parentWorkEffortId))
    else if (["Y", "true"].includes(String(p.topLevel))) find.push(isNull("parentWorkEffortId"))
    if (p.underWorkEffortId) {
        const under = new Set()
        for (let level = [p.underWorkEffortId]; level.length; ) {
            const found = []
            for (let i = 0; i < level.length; i += 500)
                found.push(...ids(ec.entity.find(WORK + "WorkEffort").condition("parentWorkEffortId", "in", level.slice(i, i + 500)).selectField("workEffortId").list()))
            level = found.filter(id => !under.has(id))
            level.forEach(id => under.add(id))
        }
        find.push(within("workEffortId", Array.from(under)))
    }
    if (p.visibilityEnumId) find.push(is("visibilityEnumId", p.visibilityEnumId))
    if (p.recurring === "Y")
        find.push(
            within("workEffortId", [
                ...ids(ec.entity.find(WORK + "WorkEffortRecurrence").selectField("workEffortId").list()),
                ...ids(ec.entity.find(WORK + "WorkEffortRecurrenceInstance").selectField("workEffortId").list())
            ])
        )
    if (p.dueFrom != null) find.push(cf.makeCondition("estimatedCompletionDate", "greater-equals", p.dueFrom))
    if (p.dueThru != null) find.push(cf.makeCondition("estimatedCompletionDate", "less-than", p.dueThru))
    // what the find names, by parameter, as options with their texts
    const chosen = () => {
        const planned = ["rootWorkEffortId", "milestoneId", "releaseId", "sprintId"].filter(field => p[field])
        const wanted = planned.flatMap(field => split(p[field]))
        const efforts = new Map()
        if (wanted.length) {
            const named = ec.entity.find(WORK + "WorkEffort").condition("workEffortId", "in", wanted)
            const seen = Array.from(vis.visibleProjectIds || [])
            if (!vis.allProjects) named.condition(or([within("workEffortId", seen), within("rootWorkEffortId", seen)]))
            for (const row of named.selectField("workEffortId").selectField("workEffortName").list()) efforts.set(row.workEffortId, row.workEffortName)
        }
        const texts = {current: ec.l10n.localize("Current sprint (in progress)")}
        const option = (key, text) => ({key, text: text || key})
        const out = Object.fromEntries(planned.map(field => [field, split(p[field]).map(id => option(id, efforts.get(id) || texts[id]))]))
        if (p.labelId) {
            const labels = ec.entity.find(WORK + "WorkEffortCategory").condition("workEffortCategoryId", "in", split(p.labelId))
            if (!vis.allProjects) labels.condition(or([isNull("ownerPartyId"), cf.makeCondition("ownerPartyId", "in", Array.from(vis.orgIds || []))]))
            const names = new Map(Array.from(labels.list(), row => [row.workEffortCategoryId, row.description]))
            out.labelId = split(p.labelId).map(id => option(id, names.get(id)))
        }
        return out
    }
    return {base, chosen, conditions: [...base, ...find], keyMatch, listConditions: list => [...base, ...statusOf(list), ...listOf(list, false)]}
}

const count = conditions => ec.entity.find(VIEW).condition(and(conditions)).selectField("workEffortId").count()
/* How many items each smart list has: open, done and all of one find by status, the rest a count each. */
function counts(search) {
    const out = Object.fromEntries(LISTS.map(list => [list, 0]))
    for (const row of ec.entity.find(TOTALS).condition(and(search.base)).selectField("statusId").selectField("itemCount").list()) {
        out.all += number(row.itemCount)
        if (DONE.includes(row.statusId)) out.done += number(row.itemCount)
        else if (row.statusId && row.statusId !== "WeCancelled") out.open += number(row.itemCount)
    }
    for (const list of LISTS) if (!["all", "done", "open"].includes(list)) out[list] = count(search.listConditions(list))
    return out
}
/* The number and the hours of the items of the conditions; the hours worked only of the projects whose hours the user may see
 * (hoursShared of ProjectAccess.js), null when there is none. */
function totals(conditions, hoursShared) {
    const sum = (more, ...fields) => {
        const found = ec.entity.find(TOTALS).condition(and([...conditions, ...more]))
        for (const field of fields) found.selectField(field)
        return found.list()[0] || {}
    }
    const all = sum([], "itemCount", "estimatedSum", "remainingSum", ...(hoursShared ? [] : ["actualSum"]))
    const actual = !hoursShared ? all : hoursShared.size ? sum([within("rootWorkEffortId", Array.from(hoursShared))], "actualSum") : null
    return {count: number(all.itemCount), estimated: number(all.estimatedSum), remaining: number(all.remainingSum), actual: actual ? number(actual.actualSum) : null}
}
/* The rows of the conditions in the order given. More than a set of 500 are read by their ids, taken first, a set at a time: a change
 * by someone else meanwhile neither repeats a row nor leaves one out. each(rows) takes a set. */
function read(conditions, orderBy, offset, limit, each) {
    const find = (more, fields) => {
        const found = ec.entity.find(VIEW).condition(and([...conditions, ...more]))
        for (const field of fields) found.selectField(field)
        return found
    }
    const ordered = found => orderBy.reduce((sorted, field) => sorted.orderBy(field), found).offset(offset).limit(limit)
    if (limit <= 500) return each(Array.from(ordered(find([], ROW_FIELDS)).list(), row => row.getMap()))
    const order = ids(ordered(find([], ["workEffortId"])).list())
    for (let i = 0; i < order.length; i += 500) {
        const set = order.slice(i, i + 500)
        const rows = new Map(Array.from(find([within("workEffortId", set)], ROW_FIELDS).list(), row => [row.workEffortId, row.getMap()]))
        each(set.map(id => rows.get(id)).filter(Boolean))
    }
}

;({LISTS, CARD_FIELDS, TREE_FIELDS, EXPORT_FIELDS, freely, of, counts, totals, count, read})
