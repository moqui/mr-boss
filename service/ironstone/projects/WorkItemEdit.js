/* The fields of a work item that its Edit form saves together (WorkItemServices.xml update#WorkItem): the text of each as the
 * form has it, which of them a save changes, and which of those someone else changed since the form was opened. A field is
 * named as update#WorkItemField names it; assignees and labels are comma lists of party and label ids, status is a status id.
 * An item the user may not see is no id here but HIDDEN: what they may see is asked as themselves (WorkItems.js openable),
 * whatever screen saves. The caller checks the user's access to the work item. */
const {find, one, blank, toMillis, enumText, statusText} = ec.resource.script(
    "component://framework/service/org/moqui/ScriptLib.js"
)
const {openable, DONE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const WORK = "mantle.work.effort.WorkEffort"
const HIDDEN = "hidden"
const L = text => ec.l10n.localize(text)
// each field: its label, its kind, the entity field when it is one, and its name in the history (WorkHistory.js)
const FIELDS = {
    title: ["Title", "text", "workEffortName"],
    type: ["Type", "enum", "purposeEnumId"],
    description: ["Description", "text", "description"],
    priority: ["Priority", "number", "priority"],
    start: ["Starts", "day", "estimatedStartDate"],
    due: ["Due", "day", "estimatedCompletionDate"],
    estimate: ["Estimate", "number", "estimatedWorkTime"],
    remaining: ["Remaining", "number", "remainingWorkTime"],
    points: ["Points", "number", "estimatedPoints"],
    budget: ["Hours budget", "number", "totalTimeAllowed"],
    parent: ["Under", "work", "parentWorkEffortId"],
    milestone: ["Milestone", "plan", "WeatMilestone"],
    release: ["Release", "plan", "WeatRelease"],
    component: ["Component", "plan", "WeatComponent"],
    sprint: ["Sprint", "plan", "WeatSprint"],
    labels: ["Label", "labels", "label"],
    status: ["Status", "status", "statusId"],
    resolution: ["Resolution", "enum", "resolutionEnumId"],
    visibility: ["Visibility", "enum", "visibilityEnumId"],
    assignees: ["Assignee", "parties", "party:Assignee"]
}
// Whether the user may open a work effort, so may be told of it.
const mayName = workEffortId => openable([workEffortId]).size > 0
const historyName = field => (FIELDS[field][1] === "plan" ? field : FIELDS[field][2])
const listOf = value =>
    Array.from(
        new Set(
            (Array.isArray(value) ? value : String(value ?? "").split(",")).map(id => String(id ?? "").trim()).filter(id => id)
        )
    ).sort()
// A value as it is compared: a number without its zeros, a text with plain line ends, a list in order.
function normal(field, value) {
    const kind = FIELDS[field][1]
    if (kind === "labels" || kind === "parties") return listOf(value).join(",")
    const text = value == null ? "" : String(value).replace(/\r\n?/g, "\n").trim()
    if (kind === "number" && text !== "" && Number.isFinite(Number(text))) return String(Number(text))
    return kind === "day" ? text.slice(0, 10) : text
}
// The values of the work item now, as the form is opened with them and posts them back in readValues.
function values(workEffortId) {
    const item = one(WORK, {workEffortId})
    const now = ec.user.nowTimestamp
    const planned = {}
    for (const row of find(WORK + "Assoc", {toWorkEffortId: workEffortId})
        .condition("workEffortAssocTypeEnumId", "in", ["WeatMilestone", "WeatRelease", "WeatComponent", "WeatSprint"])
        .conditionDate("fromDate", "thruDate", now)
        .orderBy("fromDate")
        .list())
        planned[row.workEffortAssocTypeEnumId] = row.workEffortId
    const out = {}
    for (const [field, [, kind, name]] of Object.entries(FIELDS)) {
        let value
        if (kind === "plan") value = planned[name]
        else if (kind === "labels")
            value = Array.from(find(WORK + "CategoryAppl", {workEffortId}).list(), row => row.workEffortCategoryId)
        else if (kind === "parties")
            value = Array.from(
                find(WORK + "Party", {workEffortId, roleTypeId: "Assignee"})
                    .conditionDate("fromDate", "thruDate", now)
                    .list()
            )
                .filter(row => !["WeptDeclined", "WeptUnassigned"].includes(row.statusId))
                .map(row => row.partyId)
        else if (kind === "day") value = item[name] == null ? "" : ec.l10n.format(new Date(toMillis(item[name])), "yyyy-MM-dd")
        else if (kind === "work") value = item[name] && !mayName(item[name]) ? HIDDEN : item[name]
        else value = item[name]
        out[field] = normal(field, value)
    }
    return out
}
function partyName(partyId) {
    const party = ec.entity.find("mantle.party.PartyDetail").condition("partyId", partyId).one()
    if (!party || (party.privateOwnerUserId && party.privateOwnerUserId !== ec.user.userId)) return L("Someone")
    return party.organizationName || [party.firstName, party.lastName].filter(Boolean).join(" ") || partyId
}
// The party to assign a work item to; null, with an error, for one the user may not choose.
function assignable(partyId) {
    const party = ec.entity.find("mantle.party.PartyDetail").condition("partyId", partyId).one()
    if (party && party.disabled !== "Y" && (!party.privateOwnerUserId || party.privateOwnerUserId === ec.user.userId))
        return party
    ec.message.addError(ec.resource.expand("${partyId} is not someone a work item can be assigned to", "", {partyId}))
    return null
}
// A value as the page shows it: names for ids.
function textOf(field, value) {
    const kind = FIELDS[field][1]
    if (blank(value)) return ""
    if (value === HIDDEN) return L("An item you may not see")
    if (kind === "enum") return L(enumText(value))
    if (kind === "status") return L(statusText(value))
    if (kind === "number") return ec.l10n.format(toDecimal(value), "#,##0.##")
    if (kind === "work" || kind === "plan") {
        if (!mayName(value)) return L("An item you may not see")
        const name = one(WORK, {workEffortId: value})?.workEffortName
        return kind === "plan" ? name || value : value + (name ? " " + name : "")
    }
    if (kind === "labels")
        return listOf(value)
            .map(id => one(WORK + "Category", {workEffortCategoryId: id})?.description || id)
            .join(", ")
    return kind === "parties" ? listOf(value).map(partyName).join(", ") : String(value)
}
// What a save does: changes {field: value} are the fields the user changed from what the form was opened with (read) and
// that differ from what they are now; conflicts are those of them that someone changed meanwhile to another value, each
// with its value now and who changed it last. A field with no read value is not checked. current has the values now.
function compare(workEffortId, posted, read) {
    const current = values(workEffortId)
    const changes = {}
    const conflicts = []
    for (const field of Object.keys(FIELDS)) {
        if (posted[field] === undefined) continue
        const wanted = normal(field, posted[field])
        const before = read[field] === undefined ? current[field] : normal(field, read[field])
        if (wanted === before && read[field] !== undefined) continue
        if (wanted === current[field]) continue
        changes[field] = wanted
        if (current[field] !== before) conflicts.push(field)
    }
    if (!conflicts.length) return {changes, current, conflicts: []}
    const history = ec.resource.script("component://mr-mantle/service/mantle/work/WorkHistory.js").entries(workEffortId, null, 50)
    return {
        changes,
        current,
        conflicts: conflicts.map(field => {
            const save = history.find(entry => entry.changeList.some(change => change.fieldName === historyName(field)))
            const user = save?.authorUserId ? one("moqui.security.UserAccount", {userId: save.authorUserId}) : null
            return {
                field,
                label: L(FIELDS[field][0]),
                value: current[field],
                valueText: textOf(field, current[field]),
                yourValue: changes[field],
                yourText: textOf(field, changes[field]),
                changedByUserId: save?.authorUserId ?? null,
                changedByName: !user ? null : user.partyId ? partyName(user.partyId) : user.userFullName || user.username,
                changedDate: save?.date ?? null
            }
        })
    }
}

// The fields a request posts, a map or its JSON text; null, with an error, for anything else.
function mapOf(name, value) {
    let map = value ?? {}
    if (typeof map === "string")
        try {
            map = map.trim() ? JSON.parse(map) : {}
        } catch (error) {
            map = null
        }
    if (map !== null && typeof map === "object" && !Array.isArray(map)) return map
    ec.message.addError(
        ec.resource.expand("${name} is not a map of the fields of a work item, nor the JSON text of one", "", {name})
    )
    return null
}
// Refuses what a save would drop: a resolution for an item that stays or becomes open, and when time was spent without how much.
function complete(workEffortId, changes, {hours, timeFromDate, timeComments}) {
    const statusId = changes.status || one(WORK, {workEffortId}).statusId
    const {resolution} = changes
    if (resolution && resolution !== "WerUnresolved" && !DONE.includes(statusId))
        ec.message.addError(
            ec.resource.expand(
                "An item that is ${status} has no resolution: complete or cancel it, or leave the resolution",
                "",
                {
                    status: L(statusText(statusId))
                }
            )
        )
    if (blank(hours) && (!blank(timeFromDate) || !blank(timeComments)))
        ec.message.addError(L("Enter the hours of the time to log"))
    return !ec.message.hasError()
}

;({FIELDS, HIDDEN, DONE, mayName, listOf, mapOf, values, assignable, textOf, compare, complete})
