/* The fields of a work item that its Edit form saves together (WorkItemServices.xml update#WorkItem): what a user may do with
 * each in an app, the text of each as the form has it, which of them a save changes, and which of those someone else changed
 * since the form was opened. A field is named as update#WorkItemField names it; assignees and labels are comma lists of party
 * and label ids, status is a status id. An item the user may not see is no id here but HIDDEN: what they may see is asked as
 * themselves (WorkItems.js openable), whatever screen saves. The caller checks the user's access to the work item. */
const {find, one, blank, toMillis, enumText, statusText} = ec.resource.script(
    "component://framework/service/org/moqui/ScriptLib.js"
)
const {openable, DONE, OTHER_WORK} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
// the labels of an item that its user may see, here as on the page: another's are neither named nor taken off by a save
const workLabels = () => ec.resource.script("component://mr-mantle/service/mantle/work/WorkLabels.js")
const WORK = "mantle.work.effort.WorkEffort"
const HIDDEN = "hidden"
// the statuses of one who is on a work item in name only
const AWAY = ["WeptDeclined", "WeptUnassigned"]
const L = text => ec.l10n.localize(text)
const homeTasks = ec.resource.script("component://mr-mantle/service/mantle/work/HouseholdTasks.js")
const isHome = () => !!ec.resource.script("component://mr-mantle/service/mantle/party/Households.js").mode()
// The fields by name: [label, kind, the entity field or what its name in the history is (WorkHistory.js)]; and what the item's status
// flow makes of them for the user.
const itemRules = ec.resource.script("component://mr-mantle/service/mantle/work/WorkFieldRules.js")
const {FIELDS} = itemRules
const customs = () => ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCustom.js")
const isField = name => Object.hasOwn(FIELDS, name)
// Commons offers these fields of a work item, Projects all of them.
const COMMONS = ["title", "type", "description", "priority", "due", "status", "resolution", "assignees"]
// Of those a home has no kinds of work, and no reason for how one ended.
const inCommons = field => COMMONS.includes(field) && !(isHome() && ["type", "resolution"].includes(field))
const REQUIRED = ["title", "type", "priority", "status", "visibility"]
// What an app (commons or projects) lets a user who may change a work item do with each of its fields: {shown, required, readOnly (why
// it is only read, or null)}. issue is Mantle's get#TaskIssue of the item, from a caller that has it.
function appRules(item, issue, app) {
    // an item that is not made yet is no issue
    const {issueNumber} =
        issue ||
        (item.workEffortId &&
            ec.service
                .sync()
                .name("mantle.smithy.SmithyIssueServices.get#TaskIssue")
                .parameters({workEffortId: item.workEffortId})
                .call()) ||
        {}
    const readOnly = {
        // mr-pass design-smithy §8.1
        description: issueNumber ? L("This item is an issue: its text is the first post, edited on the issue's page") : null
    }
    return Object.fromEntries(
        Object.keys(FIELDS).map(field => [
            field,
            {
                shown: app === "projects" || inCommons(field),
                required: REQUIRED.includes(field),
                readOnly: readOnly[field] ?? null
            }
        ])
    )
}
// The same for the page and the forms, with the rules of the item's flow (Mantle's WorkFieldRules.js) for its status and type: of a new
// item the ones it is made with.
function fieldRules(item, app, issue = null) {
    const {READ_ONLY, REQUIRED, readOnlyText, rulesAt} = itemRules
    const rules = appRules(item, issue, app)
    for (const [field, rule] of Object.entries(rulesAt(item))) {
        if (!rules[field]) continue
        if (rule === REQUIRED) rules[field].required = true
        if (rule === READ_ONLY && item.workEffortId) rules[field].readOnly ??= readOnlyText(field, item.statusId)
    }
    return rules
}
const TITLES = {start: "Start", assignees: "Assignees", labels: "Labels", estimate: "Estimate (h)", remaining: "Remaining (h)", budget: "Budget (h)"}
// The title of each field in a form of the item (a row, or what a new one has, with the status and type the form opens at), those that its
// flow requires there with a mark; names has those that the form words otherwise.
function titlesOf(item, names = {}) {
    const rules = itemRules.rulesAt(item)
    const words = {...TITLES, ...names}
    const titleOf = field => L(words[field] || FIELDS[field][0]) + (rules[field] === itemRules.REQUIRED ? " *" : "")
    return Object.fromEntries(Object.keys(FIELDS).map(field => [field, titleOf(field)]))
}
// Whether the app and the rules of the item's flow let the changes {field: value} of the item be saved; an error for each that they do
// not. now has the values as they are, and saved the names of all that a form gives back; custom has the custom fields (WorkItemCustom.js
// checked).
function allowed(item, changes, app, {now = {}, saved = [], custom = customs().NOTHING} = {}) {
    const rules = appRules(item, null, app)
    for (const [field, value] of Object.entries(changes)) {
        const {shown, required, readOnly} = rules[field]
        const label = L(FIELDS[field][0])
        if (!shown) ec.message.addError(ec.resource.expand("${label} is not changed in this app", "", {label}))
        else if (readOnly) ec.message.addError(readOnly)
        else if (required && blank(value)) ec.message.addError(ec.resource.expand("${label} is required", "", {label}))
    }
    const all = {...changes, ...custom.changes}
    if (!ec.message.hasError())
        for (const {text} of itemRules.problems(item, all, {now, saved: saved.concat(custom.saved)})) ec.message.addError(text)
    return !ec.message.hasError()
}
// The fields that the item lacks for a status it may go to, {field, label}, when they are all that keep it and the Edit form of the app, at
// its place for custom fields, has them; else none.
function neededFor(item, statusId, app, resolution, place) {
    const {workEffortId} = item
    const [flows, closing] = ["WorkRules.js", "WorkClosing.js"].map(file => ec.resource.script("component://mr-mantle/service/mantle/work/" + file))
    const found = itemRules.problems(item, {status: statusId, ...(resolution ? {resolution} : {})})
    if (!found.length || flows.refusalOf(workEffortId, {statusId}) || closing.refusal(workEffortId, statusId)) return []
    const rules = appRules(item, null, app)
    const isShown = field => (customs().isRuled(field) ? customs().isOnForm(field, item, place) : rules[field]?.shown && !rules[field].readOnly)
    const has = ({field, ruleEnumId}) => ruleEnumId === itemRules.REQUIRED && isShown(field)
    return found.every(has) ? found.map(({field}) => ({field, label: itemRules.labelOf(field)})) : []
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
const values = workEffortId => valuesOf([one(WORK, {workEffortId})]).get(workEffortId)
// Those of several items (rows of WorkEffort), a map by their ids, with these fields only.
function valuesOf(items, fields = Object.keys(FIELDS)) {
    const now = ec.user.nowTimestamp
    const has = wanted => fields.some(field => FIELDS[field][1] === wanted)
    const by = new Map(items.map(item => [item.workEffortId, {item, planned: {}, labels: [], parties: []}]))
    const ids = Array.from(by.keys())
    if (has("plan"))
        for (const row of find(WORK + "Assoc")
            .condition("toWorkEffortId", "in", ids)
            .condition("workEffortAssocTypeEnumId", "in", ["WeatMilestone", "WeatRelease", "WeatComponent", "WeatSprint"])
            .conditionDate("fromDate", "thruDate", now)
            .orderBy("fromDate")
            .list())
            by.get(row.toWorkEffortId).planned[row.workEffortAssocTypeEnumId] = row.workEffortId
    if (has("labels"))
        for (const [id, rows] of workLabels().onItems(items)) by.get(id).labels = rows.map(row => row.workEffortCategoryId)
    if (has("parties"))
        for (const row of find(WORK + "Party", {roleTypeId: "Assignee"})
            .condition("workEffortId", "in", ids)
            .conditionDate("fromDate", "thruDate", now)
            .list())
            if (!AWAY.includes(row.statusId)) by.get(row.workEffortId).parties.push(row.partyId)
    return new Map(Array.from(by, ([id, found]) => [id, valuesFrom(found, fields)]))
}
function valuesFrom({item, planned, labels, parties}, fields) {
    const out = {}
    for (const field of fields) {
        const [, kind, name] = FIELDS[field]
        let value
        if (kind === "plan") value = planned[name]
        else if (kind === "labels") value = labels
        else if (kind === "parties") value = parties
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
// A day as it is read: Dec 30, with its year when that is another one. For a time, or a day as yyyy-MM-dd.
function shortDay(value) {
    if (blank(value)) return ""
    const [date, now] = [value, ec.user.nowTimestamp].map(time => new Date(toMillis(time)))
    const [year, thisYear] = [date, now].map(time => ec.l10n.format(time, "yyyy"))
    return ec.l10n.format(date, year === thisYear ? "MMM d" : "MMM d, yyyy")
}
function partyName(partyId) {
    const here = homeTasks.nameHere(partyId)
    if (here) return here
    const party = ec.entity.find("mantle.party.PartyDetail").condition("partyId", partyId).one()
    if (!party || (party.privateOwnerUserId && party.privateOwnerUserId !== ec.user.userId)) return L("Someone")
    return party.organizationName || [party.firstName, party.lastName].filter(Boolean).join(" ") || (isHome() ? L("Someone") : partyId)
}
// The party when the user may put them on a work item, else null.
function choosable(partyId) {
    const party = ec.entity.find("mantle.party.PartyDetail").condition("partyId", partyId).one()
    const own = !party?.privateOwnerUserId || party.privateOwnerUserId === ec.user.userId
    return party && party.disabled !== "Y" && own ? party : null
}
// The party to assign a work item to; null, with an error, for one the user may not choose.
function assignable(partyId) {
    const party = choosable(partyId)
    if (party) return party
    if (isHome()) ec.message.addError(L("Choose somebody of the household"))
    else ec.message.addError(ec.resource.expand("${partyId} is not someone a work item can be assigned to", "", {partyId}))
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
// Who sees an item, as its options say it.
const VISIBILITY = {
    WevGeneral: "General (shared with the client)",
    WevWorkGroup: "Work group (internal)",
    WevRestricted: "Restricted (its people and the managers)"
}
// The fields that count hours.
const HOURS = ["estimate", "remaining", "budget"]
// A value as the page shows it: names for ids; the labels', of the item workEffortId.
function textOf(field, value, workEffortId = null) {
    const kind = FIELDS[field][1]
    if (blank(value)) return ""
    if (value === HIDDEN) return L("An item you may not see")
    if (kind === "enum") return L(VISIBILITY[value] || enumText(value))
    if (kind === "status") return L(statusText(value))
    if (field === "priority") return priorityText(value)
    if (kind === "number") return ec.l10n.format(toDecimal(value), "#,##0.##") + (HOURS.includes(field) ? " h" : "")
    if (kind === "day") return shortDay(value)
    if (kind === "work" || kind === "plan") {
        if (!mayName(value)) return L("An item you may not see")
        const name = one(WORK, {workEffortId: value})?.workEffortName
        if (kind === "work" && isHome()) return name || L("This task")
        return kind === "plan" ? name || value : value + (name ? " " + name : "")
    }
    if (kind === "labels")
        return listOf(value)
            .map(id => workLabels().usable(id, workEffortId)?.description || id)
            .join(", ")
    return kind === "parties" ? listOf(value).map(partyName).join(", ") : String(value)
}
// The purposes a work item may have, its types: those of a task but of the work of a run, a shipment or an asset.
const types = () =>
    Array.from(
        find("moqui.basic.Enumeration", {enumTypeId: "WorkEffortPurpose", parentEnumId: "WetTask"})
            .useCache(true)
            .orderBy("description")
            .list()
    )
        .filter(({enumId}) => !OTHER_WORK.includes(enumId))
        .map(({enumId, description}) => ({key: enumId, text: description}))
// What the project of the item is planned by.
const PLANS = {milestone: "WetMilestone", release: "WetRelease", component: "WetComponent"}
// The roles on a project of those who do not work on it.
const {OUTSIDE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkComponents.js")
// The statuses that a task is given in Projects alone.
const PROJECTS_ONLY = ["WeApproved", "WeClosed"]
// The status bar: the stages of the item's flow and the moves the user may make of it.
function statusBar(item, app, canUpdate) {
    const flow =
        ec.service.sync().name("mantle.work.TaskServices.get#TaskStatusFlow").parameters({workEffortId: item.workEffortId}).call() || {}
    // approving and closing are the Projects app's
    const here = id => app === "projects" || id === item.statusId || !PROJECTS_ONLY.includes(id)
    return {
        statusFlowId: flow.statusFlowId || "Default",
        stages: Array.from(flow.flowStatusIds || []).filter(id => here(id) && !["WeOnHold", "WeCancelled", "WeClosed"].includes(id)),
        allowed: canUpdate ? Array.from(flow.transitionList || [], move => move.toStatusId).filter(here) : []
    }
}

// The options of a field that has a list of them, {key, text}, for one who may change the item; the value it has is one of them. A
// status is one that the item may be moved to.
function optionsOf(field, item, app, value) {
    const {workEffortId, rootWorkEffortId} = item
    const optionList = (name, parameters) =>
        Array.from(ec.service.sync().name(name).parameters(parameters).call()?.optionList || [])
    const enums = enumTypeId =>
        Array.from(find("moqui.basic.Enumeration", {enumTypeId}).useCache(true).orderBy("description").list(), row => ({
            key: row.enumId,
            text: row.description
        }))
    const lists = {
        type: types,
        priority: () => {
            const words = {1: "highest", 2: "high", 5: "normal", 8: "low", 9: "lowest"}
            return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(key => ({
                key: String(key),
                text: key + (words[key] ? " (" + L(words[key]) + ")" : "")
            }))
        },
        resolution: () => enums("WorkEffortResolution"),
        visibility: () => Object.keys(VISIBILITY).map(key => ({key, text: L(VISIBILITY[key])})),
        status: () => statusBar(item, app, true).allowed.map(key => ({key, text: L(statusText(key))})),
        labels: () => optionList("ironstone.projects.WorkItemServices.get#LabelOptions", {rootWorkEffortId}),
        sprint: () => optionList("ironstone.projects.PlanningServices.get#SprintOptions", {rootWorkEffortId}),
        assignees: () => {
            const me = ec.user.userAccount?.partyId
            const team = rootWorkEffortId
                ? Array.from(
                      find(WORK + "Party", {workEffortId: rootWorkEffortId})
                          .condition("roleTypeId", "not-in", OUTSIDE)
                          .conditionDate("fromDate", "thruDate", null)
                          .list(),
                      row => row.partyId
                  )
                : []
            const ids = Array.from(new Set([me, ...team].filter(Boolean)))
            const people = ids
                .map(key => ({key, text: partyName(key) + (key === me ? " (" + L("you") + ")" : "")}))
                .sort((left, right) => (right.key === me) - (left.key === me) || left.text.localeCompare(right.text))
            const found = rootWorkEffortId
                ? []
                : optionList("ironstone.commons.TaskServices.search#Assignees", {workEffortId}).map(({value: key, label: text}) => ({
                      key,
                      text
                  }))
            return [...people, ...found.filter(({key}) => !ids.includes(key))]
        }
    }
    for (const [plan, workEffortTypeEnumId] of Object.entries(PLANS))
        lists[plan] = () =>
            rootWorkEffortId
                ? optionList("ironstone.projects.WorkItemServices.get#PlanItemOptions", {rootWorkEffortId, workEffortTypeEnumId})
                : []
    const options = lists[field]?.() || []
    return blank(value) || options.some(({key}) => key === value)
        ? options
        : [{key: value, text: textOf(field, value, workEffortId)}, ...options]
}
// The options of each field of the Edit form that has a list, with each of the several values that one may have.
function formOptions(item, app, now) {
    const rules = appRules(item, null, app)
    const lists = Object.keys(FIELDS).filter(
        field => rules[field].shown && ["enum", "status", "plan", "labels", "parties"].includes(FIELDS[field][1])
    )
    return Object.fromEntries(
        [...lists, "priority"].map(field => {
            const options = optionsOf(field, item, app, ["labels", "parties"].includes(FIELDS[field][1]) ? "" : now[field])
            const missing = listOf(now[field]).filter(id => !options.some(({key}) => key === id))
            return [field, [...missing.map(key => ({key, text: textOf(field, key, item.workEffortId)})), ...options]]
        })
    )
}
// A conflict of compare in words: the value the field has now and who set it.
const conflictText = ({valueText, changedByName: name, changedDate}) =>
    name
        ? ec.resource.expand("${name} set ${value} at ${time}", "", {name, value: valueText || "–", time: timeText(changedDate)})
        : ec.resource.expand("changed to ${value}", "", {value: valueText || "–"})
const notSavedText = conflicts =>
    ec.resource.expand("Not saved, as this changed meanwhile: ${changes}", "", {
        changes: Array.from(conflicts, row => row.label + " (" + row.text + ")").join(", ")
    })
// The conflicts with a status in the words of the app that shows them: word(statusId, own), ScreenMount.js's
const inWords = (conflicts, word) =>
    Array.from(conflicts, row => {
        if (row.field !== "status") return row
        const valueText = word(row.value, row.valueText)
        return {...row, valueText, text: conflictText({...row, valueText})}
    })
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
            const now = {
                valueText: textOf(field, current[field], workEffortId),
                changedByName: name,
                changedDate: save?.date ?? null
            }
            return {
                field,
                label: L(FIELDS[field][0]),
                value: current[field],
                ...now,
                text: conflictText(now),
                yourValue: changes[field],
                yourText: textOf(field, changes[field], workEffortId),
                changedByUserId: save?.authorUserId ?? null
            }
        })
    }
}

// The value of a field that is a column of the work item, as it is written: null for an empty one; undefined, with an error, for
// one that is not a value of it.
function parsed(field, value) {
    const [label, kind] = FIELDS[field]
    const text = value == null ? "" : String(value).trim()
    const refuse = (message, values) => {
        ec.message.addError(ec.resource.expand(message, "", {text, label: L(label), ...values}))
        return undefined
    }
    if (field !== "description" && text.includes("<"))
        return refuse("HTML not allowed including less-than (<), greater-than (>), etc symbols")
    if (!text) return null
    if (field === "type") return types().some(({key}) => key === text) ? text : refuse("${text} is not a work item type")
    if (field === "visibility")
        return VISIBILITY[text] || text === "WevConfidential" ? text : refuse("${text} is not a visibility")
    if (field === "priority") return /^[1-9]$/.test(text) ? Number(text) : refuse("${text} is not a priority from 1 to 9")
    if (kind === "number")
        return Number.isFinite(Number(text)) && Number(text) >= 0 ? Number(text) : refuse("${label} is a number of 0 or more")
    if (kind === "day")
        return (
            (/^\d{4}-\d{2}-\d{2}/.test(text) &&
                ec.l10n.parseTimestamp(text.slice(0, 10) + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS")) ||
            refuse("Not a date: ${text}; use yyyy-MM-dd")
        )
    return field === "description" ? String(value) : text
}
// Saves changes {field: value} of a work item, each through the service that saves it alone; now has the values as they are.
// save(field) saves one of them, false with an error when it is refused; the user's own assignment ends in last, since their right
// to change the item may end with it.
function saver(workEffortId, changes, now, app) {
    const call = (name, parameters) => {
        ec.service
            .sync()
            .name(name)
            .parameters({workEffortId, ...parameters})
            .call()
        return !ec.message.hasError()
    }
    const one = (field, value) => call("ironstone.projects.WorkItemServices.update#WorkItemField", {field, value, app})
    // the ids a save puts in a set and those it takes out
    const added = field => listOf(changes[field]).filter(id => !listOf(now[field]).includes(id))
    const removed = field => (field in changes ? listOf(now[field]).filter(id => !listOf(changes[field]).includes(id)) : [])
    const unassign = partyId => call("mantle.work.WorkEffortServices.remove#WorkEffortParty", {partyId, roleTypeId: "Assignee"})
    const own = ec.user.userAccount?.partyId
    const writers = {
        labels: () => removed("labels").every(id => one("unlabel", id)) && added("labels").every(id => one("label", id)),
        status: value =>
            call("ironstone.commons.TaskServices.set#TaskStatus", {
                toStatusId: value,
                resolutionEnumId: changes.resolution || null,
                app
            }),
        // with a status that closes it, the resolution went along
        resolution: value =>
            ("status" in changes && DONE.includes(changes.status)) || one("resolution", value || "WerUnresolved"),
        assignees: () =>
            added("assignees").every(id => assign(workEffortId, id, "Assignee")) &&
            removed("assignees")
                .filter(id => id !== own)
                .every(unassign)
    }
    return {
        save: field => (writers[field] ? writers[field](changes[field]) : one(field, changes[field])),
        last: () => !removed("assignees").includes(own) || unassign(own)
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
// Refuses what a save would drop: a resolution for an item that stays or becomes open, and when time was spent without how much;
// and a due date before the start, once either is changed. now has the values as they are.
function complete(workEffortId, changes, now, {hours, timeWorkTypeEnumId, timeComments}) {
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
    const {start, due} = {...now, ...changes}
    if (("start" in changes || "due" in changes) && [start, due].every(day => /^\d{4}-\d{2}-\d{2}$/.test(day)) && due < start)
        ec.message.addError(
            ec.resource.expand("It would be due ${due}, before it starts ${start}", "", {
                due: shortDay(due),
                start: shortDay(start)
            })
        )
    if (blank(hours) && (!blank(timeWorkTypeEnumId) || !blank(timeComments)))
        ec.message.addError(L("Enter the hours of the time to log"))
    return !ec.message.hasError()
}

;({
    FIELDS,
    isField,
    HIDDEN,
    DONE,
    fieldRules,
    allowed,
    neededFor,
    titlesOf,
    mayName,
    listOf,
    mapOf,
    values,
    valuesOf,
    assignable,
    choosable,
    roles,
    assign,
    types,
    optionsOf,
    formOptions,
    statusBar,
    PROJECTS_ONLY,
    shortDay,
    partyName,
    priorityText,
    textOf,
    inWords,
    notSavedText,
    compare,
    complete,
    parsed,
    saver
})
