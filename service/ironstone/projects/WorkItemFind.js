/* The finds of work items (WorkItemServices find#WorkItems): the smart lists, their counts, the filters, the groups and the sums, as
 * conditions of Mantle's WorkItemFindView, so that the database selects and adds and no list of every item is read. A search is
 * {conditions, form}: form has the filters that searchFormMap reads, by the names of the view's fields. HiddenItems.js seen gives
 * the items the user may see and is in every find. Its rule is the whole of what the entity filters of the staff and of a client
 * hold for work items, so these finds run without them (they would read the user's projects again for each). What they read of
 * people a client contact does not see: people(...) gives it none. CC0 plus patent grant. */
const VIEW = "mantle.work.effort.WorkItemFindView"
const TOTALS = "mantle.work.effort.WorkItemTotalsView"
const WORK = "mantle.work.effort."
const LISTS = ["open", "mine", "reported", "watching", "unassigned", "week", "overdue", "recent", "done", "all"]
// the custom fields are those of a work item in Projects
const PLACE = "Projects/WorkItems/WorkItemDetail"
const customFinds = () => ec.resource.script("component://mr-mantle/service/mantle/record/CustomFieldFind.js")
// the fields that the user is told of: none for a client contact
const told = () => ec.resource.script("component://mr-mantle/service/mantle/work/WorkCustomFields.js").told()
// Takes what the user is not told of out of the list's parameters, which may be those of another's saved find, and a grouping that is none.
function forget() {
    customFinds().forgetUntold(told())
    if (!isGroup(ec.context.get("groupBy"))) ec.context.put("groupBy", null)
}
const isGroup = groupBy => Object.hasOwn(GROUPS, String(groupBy))
const DONE = ["WeComplete", "WeClosed"]
const ENDED = [...DONE, "WeCancelled"]
const NOT_ON_IT = ["WeptDeclined", "WeptUnassigned"]
const DAY = 86400000
// what a row is shown from: every field the rows' decoration reads, never the text of the item
const ROW_FIELDS =
    "workEffortId,workEffortName,rootWorkEffortId,parentWorkEffortId,purposeEnumId,statusId,priority,ownerPartyId,visibilityEnumId,estimatedCompletionDate,estimatedWorkTime,remainingWorkTime,actualWorkTime,estimatedPoints,sequenceNum,lastUpdatedStamp,createdDate,estimatedStartDate,actualCompletionDate,resolutionEnumId,percentWorked".split(
        ","
    )
// what a card of the board and an entry of the calendar show, and a row of the tree that is fetched
const CARD_FIELDS =
    "workEffortName,statusId,priority,assigneePartyId,estimatedCompletionDate,dueAllDay,sprintId,milestoneId,releaseId,estimatedWorkTime,parentWorkEffortId"
const TREE_FIELDS =
    CARD_FIELDS +
    ",purposeEnumId,rootWorkEffortId,labelText,remainingWorkTime,actualWorkTime,childCount,totalEstimatedText,totalRemainingText,totalActualText,doneOfTotal,componentId,resolutionEnumId,reporterPartyId,estimatedStartDate,percentWorked,estimatedPoints,createdDate,lastUpdatedStamp,actualCompletionDate"
const EXPORT_FIELDS =
    "workEffortName,isDone,isRecurring,purposeLabel,statusLabel,priority,assigneeText,dueEditText,projectName,parentWorkEffortId,parentName,milestoneName,releaseName,sprintName,labelText,estimatedWorkTime,remainingWorkTime,actualWorkTime,componentId,componentName,resolutionEnumId,reporterPartyId,estimatedStartDate,percentWorked,estimatedPoints,createdDate,lastUpdatedStamp,actualCompletionDate"
const cf = ec.entity.conditionFactory
const is = (field, value) => cf.makeCondition(field, "equals", value)
const within = (field, values) => (values.length ? cf.makeCondition(field, "in", values) : cf.makeCondition("workEffortId", "equals", "_NONE_"))
const and = conditions => cf.makeCondition(conditions, "and")
const or = conditions => cf.makeCondition(conditions, "or")
const isNull = field => cf.makeCondition(field, "is-null", null)
const notNull = field => cf.makeCondition(field, "is-not-null", null)
const split = value =>
    (value == null ? [] : Array.isArray(value) ? value : String(value).split(",")).map(id => String(id).trim()).filter(Boolean)
const ids = (rows, field = "workEffortId") => Array.from(new Set(Array.from(rows, row => row[field])))
const number = value => Number(String(value ?? 0))

/* Runs reads that carry the user's own conditions, without the entity filters. */
let free = false
function freely(run) {
    const was = ec.artifactExecution.disableAuthz()
    free = !was
    try {
        return run()
    } finally {
        free = false
        if (!was) ec.artifactExecution.enableAuthz()
    }
}
/* Runs a read within freely that does not carry them: with the entity filters, when its caller has them. */
function filtered(run) {
    if (!free) return run()
    ec.artifactExecution.enableAuthz()
    try {
        return run()
    } finally {
        ec.artifactExecution.disableAuthz()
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

// The filters of the find by their parameters, which a saved find holds. A VALUES one takes several values and Not (_not Y): ids,
// _none for an item that has none, _any for one that has any, and the words of SPECIAL.
const NONE = "_none"
const ANY = "_any"
const PLANS = {milestoneId: "WetMilestone", releaseId: "WetRelease", sprintId: "WetSprint", componentId: "WetComponent"}
const VALUES = [
    ...["rootWorkEffortId", "purposeEnumId", "statusId", "resolutionEnumId", "visibilityEnumId", "priorityBand"],
    ...["assigneePartyId", "reporterPartyId", "labelId", "without", ...Object.keys(PLANS)]
]
const SPECIAL = {
    assigneePartyId: {me: "Me", [NONE]: "Nobody", [ANY]: "Anybody"},
    reporterPartyId: {me: "Me"},
    milestoneId: {[NONE]: "No milestone", [ANY]: "Any milestone"},
    releaseId: {next: "Next release", [NONE]: "No release", [ANY]: "Any release"},
    sprintId: {current: "Current sprint (in progress)", [NONE]: "No sprint", [ANY]: "Any sprint"},
    componentId: {[NONE]: "No component", [ANY]: "Any component"},
    labelId: {[NONE]: "No label", [ANY]: "Any label"},
    resolutionEnumId: {[NONE]: "No resolution", [ANY]: "Any resolution"}
}
const WORDS = ["workEffortName", "description"]
const PERIODS = {
    due: "estimatedCompletionDate",
    start: "estimatedStartDate",
    created: "createdDate",
    updated: "lastUpdatedStamp",
    closed: "actualCompletionDate"
}
const RANGES = {estimate: "estimatedWorkTime", percent: "percentWorked"}
const WITHOUT = {due: "estimatedCompletionDate", start: "estimatedStartDate", estimate: "estimatedWorkTime"}
const BANDS = {high: [1, 2, 3], normal: [4, 5, 6], low: [7, 8, 9]}
const isSet = value => value != null && value !== ""
const isYes = value => ["Y", "true"].includes(String(value))
/* The filters that a request has, by parameter, without those that select nothing: get gives the value of a parameter, and names are
 * those it has, for the ones of the custom fields. */
function given(get, names = []) {
    const out = {}
    const take = (name, ...suffixes) => {
        for (const suffix of suffixes) if (isSet(get(name + suffix))) out[name + suffix] = String(get(name + suffix)).trim()
    }
    for (const name of ["text", "underWorkEffortId", "topLevel", "recurring", "keys"]) take(name, "")
    for (const name of VALUES) {
        if (split(get(name)).length) out[name] = split(get(name)).join(",")
        if (out[name] && isYes(get(name + "_not"))) out[name + "_not"] = "Y"
    }
    for (const name of WORDS) {
        const op = get(name + "_op")
        if (isSet(get(name)) || op === "empty") take(name, "", "_op", "_ic")
        if ((out[name] || op === "empty") && isYes(get(name + "_not"))) out[name + "_not"] = "Y"
    }
    for (const name of Object.keys(PERIODS)) isSet(get(name + "_period")) ? take(name, "_period", "_poffset", "_pdate") : take(name, "_from", "_thru")
    for (const name of Object.keys(RANGES)) take(name, "_from", "_thru")
    for (const name of customFinds().asked(names, get)) out[name] = Array.isArray(get(name)) ? get(name).join(",") : String(get(name))
    return out
}
/* The find that the forms of the list post back (keep, JSON), as the parameters of the list: its filters, smart list, order, groups
 * and page, and nothing else of what was posted. A parameter that it has not is blank: left out, the answer's address would take the value
 * that the request has under that name, as the link of a row has the row's own status and release. */
function kept(json) {
    let find = null
    try {
        find = JSON.parse(json || "{}")
    } catch (error) {
        find = null
    }
    if (find === null || typeof find !== "object") find = {}
    find = {...find, ...customFinds().untold(Object.keys(find), name => find[name], told())}
    if (!isGroup(find.groupBy)) delete find.groupBy
    const plain = ["text", "underWorkEffortId", "topLevel", "recurring", "due_period", "due_poffset", "due_pdate", "due_from", "due_thru"]
    const place = ["list", "orderByField", "groupBy", "pageIndex"]
    const out = {...Object.fromEntries([...plain, ...VALUES, ...place].map(name => [name, ""])), ...given(name => find[name], Object.keys(find))}
    for (const name of place) if (isSet(find[name])) out[name] = String(find[name])
    return out
}
/* Where a dialog that a row of the list opened goes back to, as {url, parameters}: the list with the find it had, in Projects or as
 * the tab of the project. */
const backTo = (json, projectId) => ({
    url: projectId ? "//Projects/Projects/ProjectDetail/WorkItems" : "//Projects/WorkItems/List",
    parameters: {...kept(json), ...(projectId ? {workEffortId: projectId} : {})}
})
/* The find of the parameters of find#WorkItems for a user (vis, get#VisibleProjectInfo): find is its search, base that of every item
 * the user sees in its project, list(name) that of a smart list, keyMatch the item its text named by the key, chosen() what it
 * names, as options. Null for one who sees no project. */
function of(p, vis) {
    const not = field => isYes(p[field + "_not"])
    const projectIds = split(p.rootWorkEffortId)
    // the one project of the find, whose items the counts are of
    const projectId = projectIds.length === 1 && !not("rootWorkEffortId") ? projectIds[0] : null
    const hidden = ec.resource.script("component://mr-boss/service/ironstone/projects/HiddenItems.js")
    const base = hidden.seen(vis, projectId)
    if (!base) return null
    const me = vis.userPartyId || null
    const open = cf.makeCondition("statusId", "not-in", ENDED)
    const nobody = within("workEffortId", [])
    const ofProjects = found => {
        if (projectId) found.condition("rootWorkEffortId", projectId)
        else if (!vis.allProjects) found.condition(within("rootWorkEffortId", Array.from(vis.visibleProjectIds)))
        return found
    }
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
        if (projectId) found.condition("rootWorkEffortId", projectId)
        return ids(found.selectField("workEffortId").list())
    }
    const statusIds = split(p.statusId)
    const reported = (partyIds, ended) => or([within("ownerPartyId", partyIds), within("workEffortId", people("Reporter", partyIds, ended))])
    const followed = () =>
        ids(
            ec.entity
                .find("mantle.record.RecordFollower")
                .condition({recordEntityName: WORK + "WorkEffort", userId: ec.user.userId})
                .selectField("recordId")
                .list(),
            "recordId"
        )
    // of each smart list: the statuses, which a status chosen in the find takes the place of, and the rest
    const lists = {
        open: () => [],
        all: () => [],
        done: () => [],
        mine: ended => [me ? within("workEffortId", people("Assignee", [me], ended)) : nobody],
        reported: ended => [me ? reported([me], ended) : nobody],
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
    const ownStatus = statusIds.length > 0 && !not("statusId")
    // whether items that are done or cancelled are in the find
    const ended = ownStatus || ["all", "recent", "done"].includes(p.list)

    const find = [...(ownStatus ? [] : statusOf(p.list)), ...lists[p.list](ended)]
    let keyMatch = null
    const words = p.text ? String(p.text).trim() : ""
    if (words) {
        const key = words.toUpperCase()
        const exact = /^[A-Z0-9]{1,8}-\d+$/.test(key) ? ec.entity.find(VIEW).condition(and(base)).condition("workEffortId", key).selectField("workEffortId").one() : null
        keyMatch = exact ? key : null
        find.push(
            exact
                ? is("workEffortId", key)
                : or(["workEffortName", "workEffortId", "description"].map(field => cf.makeCondition(field, "contains", words, false, true)))
        )
    }
    // One of the values the filter has, or with Not none of them: isIn and isNot make the condition of its ids (null for every
    // item), on is the field that is null when an item has none.
    const filter = (field, on, isIn, isNot, idsOf = found => found) => {
        const values = split(p[field])
        if (!values.length) return
        const special = [NONE, ANY].filter(value => values.includes(value))
        const found = values.filter(value => !special.includes(value))
        const some = found.length ? idsOf(found) : null
        if (!not(field)) find.push(or([...(some ? [isIn(some)] : []), ...special.map(value => (value === NONE ? isNull(on) : notNull(on)))]))
        else find.push(...(some ? [isNot(some)].filter(Boolean) : []), ...special.map(value => (value === NONE ? notNull(on) : isNull(on))))
    }
    const byField = (field, idsOf, on = field) =>
        filter(
            field,
            on,
            found => within(on, found),
            found => (found.length ? cf.makeCondition(on, "not-in", found, true) : null),
            idsOf
        )
    const byItems = (field, on, idsOf) =>
        filter(
            field,
            on,
            found => within("workEffortId", found),
            found => (found.length ? cf.makeCondition("workEffortId", "not-in", found) : null),
            idsOf
        )
    if (split(p.keys).length) find.push(within("workEffortId", split(p.keys)))
    if (!projectId) byField("rootWorkEffortId")
    for (const field of ["purposeEnumId", "statusId", "resolutionEnumId", "visibilityEnumId", "milestoneId", "componentId"]) byField(field)
    byField("priorityBand", values => values.flatMap(value => BANDS[value] || [Number(value)]).filter(value => value > 0), "priority")
    // the sprints in progress, and the open release of each project that is due first
    byField("sprintId", values => {
        if (!values.includes("current")) return values
        const active = ofProjects(ec.entity.find(WORK + "WorkEffort").condition({workEffortTypeEnumId: "WetSprint", statusId: "WeInProgress"}))
        return [...values.filter(id => id !== "current"), ...ids(active.selectField("workEffortId").list())]
    })
    byField("releaseId", values => {
        if (!values.includes("next")) return values
        const next = new Map()
        const releases = ofProjects(ec.entity.find(WORK + "WorkEffort").condition("workEffortTypeEnumId", "WetRelease").condition("statusId", "not-in", ENDED))
        for (const row of releases.orderBy("estimatedCompletionDate,workEffortId").selectField("workEffortId,rootWorkEffortId").list())
            if (!next.has(row.rootWorkEffortId)) next.set(row.rootWorkEffortId, row.workEffortId)
        return [...values.filter(id => id !== "next"), ...next.values()]
    })
    const parties = values => values.map(id => (id === "me" ? me : id)).filter(Boolean)
    if (vis.isClient && split(p.assigneePartyId).length) find.push(nobody)
    else byItems("assigneePartyId", "assigneePartyId", values => people("Assignee", parties(values), ended))
    if (split(p.reporterPartyId).length) {
        const who = parties(split(p.reporterPartyId))
        if (vis.isClient) find.push(nobody)
        else if (!not("reporterPartyId")) find.push(who.length ? reported(who, ended) : nobody)
        else if (who.length) {
            find.push(cf.makeCondition("ownerPartyId", "not-in", who, true))
            const theirs = people("Reporter", who, ended)
            if (theirs.length) find.push(cf.makeCondition("workEffortId", "not-in", theirs))
        }
    }
    const labelIds = split(p.labelId)
    const workLabels = ec.resource.script("component://mr-mantle/service/mantle/work/WorkLabels.js")
    if (labelIds.length) {
        // the items with one of the labels, or with any: only a label that the user may see there counts (WorkLabels.js)
        const labelled = on => {
            const appls = ec.entity.find(WORK + "WorkEffortCategoryAppl")
            if (on) appls.condition("workEffortCategoryId", "in", on)
            const rows = Array.from(appls.selectField("workEffortId,workEffortCategoryId").list())
            if (!rows.length) return []
            const labelsOn = Array.from(new Set(rows.map(row => row.workEffortCategoryId)))
            const own = new Set(
                filtered(() => ids(workLabels.labels(false).condition("workEffortCategoryId", "in", labelsOn).list(), "workEffortCategoryId"))
            )
            const found = new Set(rows.filter(row => own.has(row.workEffortCategoryId)).map(row => row.workEffortId))
            const others = Array.from(new Set(rows.map(row => row.workEffortId))).filter(id => !found.has(id))
            if (others.length) {
                const items = ec.entity.find(VIEW).condition(and(base)).condition("workEffortId", "in", others)
                const rowsOf = Array.from(items.selectField("workEffortId,rootWorkEffortId").list())
                for (const [id, labels] of filtered(() => workLabels.onItems(rowsOf)))
                    if (labels.some(label => !on || on.includes(label.workEffortCategoryId))) found.add(id)
            }
            return Array.from(found)
        }
        const has = [NONE, ANY].some(value => labelIds.includes(value)) ? labelled(null) : []
        const named = labelIds.filter(id => ![NONE, ANY].includes(id))
        const some = [...(named.length ? labelled(named) : []), ...(labelIds.includes(ANY) ? has : [])]
        const lacks = labelIds.includes(NONE) && has.length ? cf.makeCondition("workEffortId", "not-in", has) : null
        if (!not("labelId")) {
            // every item when none has a label
            if (!labelIds.includes(NONE) || has.length) find.push(or([within("workEffortId", some), ...(lacks ? [lacks] : [])]))
        } else {
            if (some.length) find.push(cf.makeCondition("workEffortId", "not-in", some))
            if (labelIds.includes(NONE)) find.push(within("workEffortId", has))
        }
    }
    const lacking = split(p.without).filter(name => Object.hasOwn(WITHOUT, name))
    if (lacking.length) find.push(...(not("without") ? lacking.map(name => notNull(WITHOUT[name])) : [or(lacking.map(name => isNull(WITHOUT[name])))]))
    // an item under one the user does not see stands at the top level, and is not found by it
    const seenOf = found => ids(found.length ? ec.entity.find(VIEW).condition(and(base)).condition("workEffortId", "in", found).selectField("workEffortId").list() : [])
    const unseenParents = () => {
        if (vis.allProjects && !vis.hiddenItemIds?.length) return []
        const under = ec.entity.find(VIEW).condition(and(base)).condition(notNull("parentWorkEffortId"))
        const parents = ids(under.selectField("parentWorkEffortId").distinct(true).list(), "parentWorkEffortId")
        const seen = new Set(seenOf(parents))
        return parents.filter(id => !seen.has(id))
    }
    if (p.parentWorkEffortId) find.push(seenOf([p.parentWorkEffortId]).length ? is("parentWorkEffortId", p.parentWorkEffortId) : nobody)
    else if (isYes(p.topLevel)) {
        const unseen = unseenParents()
        find.push(unseen.length ? or([isNull("parentWorkEffortId"), within("parentWorkEffortId", unseen)]) : isNull("parentWorkEffortId"))
    }
    if (p.underWorkEffortId && !seenOf([p.underWorkEffortId]).length) find.push(nobody)
    else if (p.underWorkEffortId) {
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
    if (p.recurring === "Y")
        find.push(
            within("workEffortId", [
                ...ids(ec.entity.find(WORK + "WorkEffortRecurrence").selectField("workEffortId").list()),
                ...ids(ec.entity.find(WORK + "WorkEffortRecurrenceInstance").selectField("workEffortId").list())
            ])
        )
    if (p.dueFrom != null) find.push(cf.makeCondition("estimatedCompletionDate", "greater-equals", p.dueFrom))
    if (p.dueThru != null) find.push(cf.makeCondition("estimatedCompletionDate", "less-than", p.dueThru))
    const form = {}
    for (const [name, on] of [...WORDS.map(name => [name, name]), ...Object.entries({...PERIODS, ...RANGES})])
        for (const suffix of ["", "_op", "_not", "_ic", "_period", "_poffset", "_pdate", "_from", "_thru"])
            if (isSet(p[name + suffix])) form[on + suffix] = p[name + suffix]
    // those of the custom fields that the user sees, which a client contact does not
    const custom = vis.isClient ? null : customFinds().of(WORK + "WorkEffort", {place: PLACE, values: p})
    Object.assign(form, custom?.given)
    // Not of a text finds the items that have none too, as Not of any other filter does
    const NOT = {equals: "not-equals", contains: "not-contains", like: "not-like", begins: "not-like"}
    for (const name of WORDS) {
        const op = p[name + "_op"] || "equals"
        if (!not(name) || !isSet(p[name]) || !Object.hasOwn(NOT, op)) continue
        for (const suffix of ["", "_op", "_not", "_ic"]) delete form[name + suffix]
        const value = op === "begins" ? p[name].replace(/[\\%_]/g, character => "\\" + character) + "%" : p[name]
        find.push(cf.makeCondition(name, NOT[op], value, true, isYes(p[name + "_ic"])))
    }

    // What the find names, by parameter, as options with their texts. The ids are whatever the address has, so each is named only as
    // the kind of record its filter is of and when the user may see it: another is its own text.
    const chosen = () => {
        const planned = ["rootWorkEffortId", ...Object.keys(PLANS)]
        const wanted = planned.flatMap(field => split(p[field]))
        const texts = new Map()
        if (wanted.length) {
            const types = ["WetProject", ...Object.values(PLANS)]
            const named = hidden
                .without(ec.entity.find(WORK + "WorkEffort").condition("workEffortId", "in", wanted), vis)
                .condition("workEffortTypeEnumId", "in", types)
            const seen = Array.from(vis.visibleProjectIds || [])
            if (!vis.allProjects) named.condition(or([within("workEffortId", seen), within("rootWorkEffortId", seen)]))
            for (const row of named.selectField("workEffortId,workEffortName").list()) texts.set(row.workEffortId, row.workEffortName)
        }
        if (p.underWorkEffortId) {
            const row = ec.entity.find(VIEW).condition(and(base)).condition("workEffortId", p.underWorkEffortId).selectField("workEffortId,workEffortName").one()
            if (row) texts.set(row.workEffortId, row.workEffortId + " " + (row.workEffortName || ""))
        }
        if (labelIds.length) {
            const named = filtered(() => [
                ...Array.from(workLabels.labels(false).condition("workEffortCategoryId", "in", labelIds).list()),
                ...(projectId ? workLabels.ofManaged(projectId).filter(row => labelIds.includes(row.workEffortCategoryId)) : [])
            ])
            for (const row of named) texts.set(row.workEffortCategoryId, row.description)
        }
        const who = vis.isClient ? [] : [...split(p.assigneePartyId), ...split(p.reporterPartyId)].filter(id => !SPECIAL.assigneePartyId[id])
        for (const [id, name] of filtered(() => names(who))) texts.set(id, name)
        const option = (field, key) => ({key, text: (SPECIAL[field]?.[key] && ec.l10n.localize(SPECIAL[field][key])) || texts.get(key) || key})
        return Object.fromEntries(
            [...planned, "labelId", "assigneePartyId", "reporterPartyId", "underWorkEffortId"]
                .filter(field => split(p[field]).length)
                .map(field => [field, split(p[field]).map(key => option(field, key))])
        )
    }
    return {
        base: {conditions: base, form: {}},
        find: {conditions: [...base, ...find], form},
        list: name => ({conditions: [...base, ...statusOf(name), ...lists[name](false)], form: {}}),
        chosen,
        keyMatch,
        custom
    }
}
/* What a find (given) says of a new item and of the options to choose from: oneProjectId, the project it is of alone; optionProjects,
 * those whose plan items, labels and parents are offered (a comma list, empty for all: Not leaves out some of them); projectId, of
 * those the user may add to (addIds, in their order), its project, or the first that fits when it is of several; and the release,
 * milestone and sprint of that project that it is of, the release next and the sprint current as they are now. */
function place(filters, addIds) {
    const asked = split(filters.rootWorkEffortId)
    const turned = isYes(filters.rootWorkEffortId_not)
    const oneProjectId = asked.length === 1 && !turned ? asked[0] : null
    const fits = addIds.filter(id => (turned ? !asked.includes(id) : !asked.length || asked.includes(id)))
    const projectId = fits[0] || (oneProjectId ? null : addIds[0]) || null
    const planOf = field => {
        const values = isYes(filters[field + "_not"]) ? [] : split(filters[field])
        if (values.length !== 1 || !projectId) return null
        const [value] = values
        const found = ec.entity.find(WORK + "WorkEffort").condition({rootWorkEffortId: projectId, workEffortTypeEnumId: PLANS[field]})
        if (field === "releaseId" && value === "next") found.condition("statusId", "not-in", ENDED).orderBy("estimatedCompletionDate,workEffortId")
        else if (field === "sprintId" && value === "current") found.condition("statusId", "WeInProgress").orderBy("estimatedStartDate,workEffortId")
        else found.condition("workEffortId", value)
        return Array.from(found.limit(1).list())[0]?.workEffortId || null
    }
    const [release, milestone, sprint] = ["releaseId", "milestoneId", "sprintId"].map(planOf)
    return {oneProjectId, optionProjects: turned ? "" : asked.join(","), projectId, release, milestone, sprint}
}
/* The names of people, by party: that of someone's private contact is its id for everybody else. */
function names(partyIds) {
    const out = new Map()
    if (partyIds.length)
        for (const party of ec.entity.find("mantle.party.PartyDetail").condition("partyId", "in", partyIds).list())
            out.set(
                party.partyId,
                party.privateOwnerUserId && party.privateOwnerUserId !== ec.user.userId
                    ? party.partyId
                    : party.organizationName || [party.firstName, party.lastName].filter(Boolean).join(" ") || party.pseudoId || party.partyId
            )
    return out
}
const start = (view, search, more = []) => {
    const found = ec.entity.find(view).condition(and([...search.conditions, ...more]))
    return Object.keys(search.form).length ? found.searchFormMap(search.form, null, null, null, false) : found
}

const count = search => start(VIEW, search).selectField("workEffortId").count()
/* How many items each smart list has: open, done and all of one find by status, the rest a count each. */
function counts(search) {
    const out = Object.fromEntries(LISTS.map(list => [list, 0]))
    for (const row of start(TOTALS, search.base).selectField("statusId").selectField("itemCount").list()) {
        out.all += number(row.itemCount)
        if (DONE.includes(row.statusId)) out.done += number(row.itemCount)
        else if (row.statusId && row.statusId !== "WeCancelled") out.open += number(row.itemCount)
    }
    for (const list of LISTS) if (!["all", "done", "open"].includes(list)) out[list] = count(search.list(list))
    return out
}
/* The number and the hours of the items of a search, by the value of a field when by is given; the hours worked only of the projects
 * whose hours the user may see (hoursShared of ProjectAccess.js), null when there is none. */
function sums(search, hoursShared, by) {
    const sum = (more, ...fields) => {
        const found = start(TOTALS, search, more)
        for (const field of by ? [by, ...fields] : fields) found.selectField(field)
        return Array.from(found.list())
    }
    const all = sum([], "itemCount", "estimatedSum", "remainingSum", ...(hoursShared ? [] : ["actualSum"]))
    const shared = !hoursShared ? all : hoursShared.size ? sum([within("rootWorkEffortId", Array.from(hoursShared))], "actualSum") : null
    const actual = new Map((shared || []).map(row => [by ? row[by] : null, number(row.actualSum)]))
    return all.map(row => ({
        key: by ? (row[by] ?? null) : null,
        count: number(row.itemCount),
        estimated: number(row.estimatedSum),
        remaining: number(row.remainingSum),
        actual: shared ? actual.get(by ? row[by] : null) || 0 : null
    }))
}
const totals = (search, hoursShared) => sums(search, hoursShared)[0] || {count: 0, estimated: 0, remaining: 0, actual: null}

// What the list is grouped by: the field, the filter a group is chosen with, and the text of the items that have none.
const GROUPS = {
    rootWorkEffortId: ["rootWorkEffortId", "No project"],
    purposeEnumId: ["purposeEnumId", "No type"],
    statusId: ["statusId", "No status"],
    priority: ["priorityBand", "No priority"],
    assigneePartyId: ["assigneePartyId", "Nobody"],
    milestoneId: ["milestoneId", "No milestone"],
    releaseId: ["releaseId", "No release"],
    sprintId: ["sprintId", "No sprint"],
    componentId: ["componentId", "No component"]
}
/* The groups of a search by a field of GROUPS, in the order of the list: statuses as they follow each other, plan items by their due
 * day, the rest by name, and last the items that have none. An item with several assignees is in the group of one of them, so that
 * the groups add up to the whole. */
function groups(search, field, hoursShared, vis) {
    const found = sums(search, hoursShared, field)
    const keys = found.map(({key}) => key).filter(isSet)
    // the text of each, and what it is ordered by before that
    const known = new Map()
    if (field === "priority") for (const key of keys) known.set(key, [String(key), number(key)])
    else if (field === "assigneePartyId") for (const [key, name] of names(keys)) known.set(key, [name, 0])
    else if (field === "statusId" || field === "purposeEnumId") {
        const [entity, id] = field === "statusId" ? ["moqui.basic.StatusItem", "statusId"] : ["moqui.basic.Enumeration", "enumId"]
        for (const row of ec.entity.find(entity).condition(id, "in", keys).list())
            known.set(row[id], [ec.l10n.localize(row.description || row[id]), field === "statusId" ? number(row.sequenceNum) : 0])
    } else if (keys.length) {
        const named = ec.entity.find(WORK + "WorkEffort").condition("workEffortId", "in", keys)
        for (const row of ec.resource.script("component://mr-boss/service/ironstone/projects/HiddenItems.js").without(named, vis)
            .selectField("workEffortId,workEffortName,estimatedCompletionDate").list())
            known.set(row.workEffortId, [
                row.workEffortName || row.workEffortId,
                field === "rootWorkEffortId" ? 0 : isSet(row.estimatedCompletionDate) ? number(row.estimatedCompletionDate) : Infinity
            ])
    }
    const [param, none] = GROUPS[field]
    const order = ({key}) => (isSet(key) ? known.get(key)?.[1] ?? 0 : null)
    return found
        .map(group => ({...group, field, param, value: isSet(group.key) ? String(group.key) : NONE, text: isSet(group.key) ? known.get(group.key)?.[0] || String(group.key) : ec.l10n.localize(none)}))
        .sort((left, right) => {
            const [a, b] = [order(left), order(right)]
            if (a === null || b === null) return (a === null) - (b === null)
            return a === b ? left.text.localeCompare(right.text) : a < b ? -1 : 1
        })
}

const SORTS = [
    ...["workEffortId", "workEffortName", "statusId", "priority", "rootWorkEffortId", "purposeEnumId", "sequenceNum", "estimatedPoints", "percentWorked"],
    ...["estimatedWorkTime", "remainingWorkTime", ...Object.values(PERIODS)]
]
/* The order of the rows: up to three of the fields asked for (a comma list, - for descending), those of the custom fields of the find
 * (custom) among them; the order of the list with none. */
function order(orderByField, list, isTree, mayActual, custom = null) {
    const sortable = mayActual ? [...SORTS, "actualWorkTime"] : SORTS
    const asked = []
    for (const name of split(orderByField)) {
        const field = custom?.orderOf(name) || name.replace(/^[+^]|(?<=^-)\^/, "")
        const isOrder = !!custom?.orderOf(name) || sortable.includes(field.replace(/^-/, ""))
        if (isOrder && !asked.some(other => other.replace(/^-/, "") === field.replace(/^-/, ""))) asked.push(field)
    }
    const own = isTree
        ? ["sequenceNum"]
        : list === "recent"
          ? ["-lastUpdatedStamp"]
          : list === "done"
            ? ["-actualCompletionDate"]
            : ["priority", "estimatedCompletionDate"]
    return [...(asked.length ? asked.slice(0, 3) : own), "workEffortId"].filter((field, index, all) => all.findIndex(other => other.replace(/^-/, "") === field.replace(/^-/, "")) === index)
}
/* The rows of a search in the order given. More than a set of 500 are read by their ids, taken first, a set at a time: a change
 * by someone else meanwhile neither repeats a row nor leaves one out. each(rows) takes a set. */
function read(search, orderBy, offset, limit, each, conditions = []) {
    const find = (more, fields) => {
        const found = start(VIEW, search, [...conditions, ...more])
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
/* As read, the rows of one group after those of another: only the groups that the rows are of are read. */
function readGroups(search, groupList, orderBy, offset, limit, each) {
    let [skip, left] = [offset, limit]
    for (const {field, key, count: size} of groupList) {
        if (left <= 0) return
        if (skip >= size) {
            skip -= size
            continue
        }
        const take = Math.min(left, size - skip)
        read(search, orderBy, skip, take, each, [isSet(key) ? is(field, key) : isNull(field)])
        left -= take
        skip = 0
    }
}

;({PLACE, LISTS, CARD_FIELDS, TREE_FIELDS, EXPORT_FIELDS, PLANS, SPECIAL, GROUPS, forget, given, kept, backTo, names, place, freely, of, counts, totals, groups, order, count, read, readGroups})
