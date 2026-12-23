/* The fields of a work item that its Edit form saves together (WorkItemServices.xml update#WorkItem): what a user may do with
 * each in an app, the text of each as the form has it, which of them a save changes, and which of those someone else changed
 * since the form was opened. A field is named as update#WorkItemField names it; assignees and labels are comma lists of party
 * and label ids, status is a status id. An item the user may not see is no id here but HIDDEN: what they may see is asked as
 * themselves (WorkItems.js openable), whatever screen saves. The caller checks the user's access to the work item. */
const {find, one, blank, toMillis, enumText, statusText} = ec.resource.script(
    "component://framework/service/org/moqui/ScriptLib.js"
)
const {openable, DONE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const WORK = "mantle.work.effort.WorkEffort"
const HIDDEN = "hidden"
// the statuses of one who is on a work item in name only
const AWAY = ["WeptDeclined", "WeptUnassigned"]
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
// Commons offers these fields of a work item, Projects all of them.
const COMMONS = ["title", "type", "description", "priority", "due", "status", "resolution", "assignees"]
const REQUIRED = ["title", "type", "priority", "status", "visibility"]
// What a user who may change a work item may do with each of its fields in an app (commons or projects), once the item is of the
// type: {shown, required, readOnly (why it is only read, or null)}. The page, the Edit form and every save ask it here.
function fieldRules(item, type, app) {
    const {issueNumber} =
        ec.service
            .sync()
            .name("mantle.smithy.SmithyIssueServices.get#TaskIssue")
            .parameters({workEffortId: item.workEffortId})
            .call() || {}
    const readOnly = {
        // mr-pass design-smithy §8.1
        description: issueNumber ? L("This item is an issue: its text is the first post, edited on the issue's page") : null
    }
    return Object.fromEntries(
        Object.keys(FIELDS).map(field => [
            field,
            {
                shown: app === "projects" || COMMONS.includes(field),
                required: REQUIRED.includes(field),
                readOnly: readOnly[field] ?? null
            }
        ])
    )
}
// Whether the rules let the changes {field: value} of the item be saved in the app; an error for each that they do not.
function allowed(item, changes, app) {
    const rules = fieldRules(item, changes.type ?? item.purposeEnumId, app)
    for (const [field, value] of Object.entries(changes)) {
        const {shown, required, readOnly} = rules[field]
        const label = L(FIELDS[field][0])
        if (!shown) ec.message.addError(ec.resource.expand("${label} is not changed in this app", "", {label}))
        else if (readOnly) ec.message.addError(readOnly)
        else if (required && blank(value)) ec.message.addError(ec.resource.expand("${label} is required", "", {label}))
    }
    return !ec.message.hasError()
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
                .filter(row => !AWAY.includes(row.statusId))
                .map(row => row.partyId)
        else if (kind === "day") value = item[name] == null ? "" : ec.l10n.format(new Date(toMillis(item[name])), "yyyy-MM-dd")
        else if (kind === "work") value = item[name] && !mayName(item[name]) ? HIDDEN : item[name]
        else value = item[name]
        out[field] = normal(field, value)
    }
    return out
}
// A time of today by its hour, another with its day.
function timeText(date) {
    const [now, text] = [ec.user.nowTimestamp, date].map(time => ec.l10n.format(new Date(toMillis(time)), "yyyy-MM-dd HH:mm"))
    return text.slice(0, 10) === now.slice(0, 10) ? text.slice(11) : text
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
// The roles a person is given on a work item in an app, {key, text}: Mantle's of a task, less the watcher, who follows it.
const roles = app =>
    Array.from(
        find("mantle.party.RoleGroupMember", {roleGroupEnumId: "RgpTask"}).useCache(true).orderBy("roleTypeId").list(),
        row => row.roleTypeId
    )
        .filter(key => (app === "projects" ? key !== "Watcher" : key === "Assignee"))
        .map(key => ({key, text: L(one("mantle.party.RoleType", {roleTypeId: key})?.description || key)}))
// Puts a person on a work item in a role; one who declined it, or was unassigned, is assigned again. False, with an error, when
// they may not be chosen or the user may not add them.
function assign(workEffortId, partyId, roleTypeId) {
    if (!assignable(partyId)) return false
    const call = (name, parameters) =>
        ec.service
            .sync()
            .name("mantle.work.WorkEffortServices." + name)
            .parameters({workEffortId, statusId: "WeptAssigned", ...parameters})
            .call()
    const {workEffortPartyId} = call("add#WorkEffortParty", {partyId, roleTypeId}) || {}
    if (ec.message.hasError()) return false
    if (AWAY.includes(one(WORK + "Party", {workEffortPartyId})?.statusId)) call("update#WorkEffortParty", {workEffortPartyId})
    return !ec.message.hasError()
}
// A priority of 1 to 9 as the lists show it.
const priorityText = priority => L(priority <= 3 ? "High" : priority <= 6 ? "Normal" : "Low") + " (" + priority + ")"
// A value as the page shows it: names for ids.
function textOf(field, value) {
    const kind = FIELDS[field][1]
    if (blank(value)) return ""
    if (value === HIDDEN) return L("An item you may not see")
    if (kind === "enum") return L(enumText(value))
    if (kind === "status") return L(statusText(value))
    if (field === "priority") return priorityText(value)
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
// with its value now and who changed it last, in words in text. A field with no read value is not checked. current has the
// values now.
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
            const name = !user ? null : user.partyId ? partyName(user.partyId) : user.userFullName || user.username
            const valueText = textOf(field, current[field])
            const value = valueText || "–"
            return {
                field,
                label: L(FIELDS[field][0]),
                value: current[field],
                valueText,
                text: name
                    ? ec.resource.expand("${name} set ${value} at ${time}", "", {name, value, time: timeText(save.date)})
                    : ec.resource.expand("changed to ${value}", "", {value}),
                yourValue: changes[field],
                yourText: textOf(field, changes[field]),
                changedByUserId: save?.authorUserId ?? null,
                changedByName: name,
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
function complete(workEffortId, changes, {hours, timeWorkTypeEnumId, timeComments}) {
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
    if (blank(hours) && (!blank(timeWorkTypeEnumId) || !blank(timeComments)))
        ec.message.addError(L("Enter the hours of the time to log"))
    return !ec.message.hasError()
}

;({
    FIELDS,
    HIDDEN,
    DONE,
    fieldRules,
    allowed,
    mayName,
    listOf,
    mapOf,
    values,
    assignable,
    roles,
    assign,
    partyName,
    priorityText,
    textOf,
    compare,
    complete
})
